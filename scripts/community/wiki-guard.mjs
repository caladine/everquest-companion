// wiki-guard.mjs — a Claude Code PreToolUse hook (.claude/settings.json): stops an agent from reading
// eqlwiki around the shared client, so every development call carries the key and is in the ledger
// (owner, 2026-12-23: "make it so all dev api calls go through that via a script or something so we can
// track calls automatically"). On 2026-12-22 agents sent 209 web fetches that no ledger line held.
//
// Reads the tool call as JSON on stdin. Exit 2 blocks it and hands stderr to the agent; exit 0 lets it
// go. It sees what is typed, not what a script file does inside: tests/wikiGuard.test.mts watches ours.

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const WIKI = /(?:^|[^a-z0-9-])eqlwiki\.com(?![a-z0-9-])/i
/** A download tool where a command starts: line start, after a separator, a pipe, `$(` or an assignment. */
const DOWNLOADER =
  /(?:^|[\n;|&({`=]|\b(?:then|do|else|time|exec|xargs|sudo)\s)\s*["']?(?:[^\s"';|&]*[\\/])?(?:curl|wget|invoke-webrequest|invoke-restmethod|iwr|irm|start-bitstransfer)(?:\.exe)?["']?(?=\s)/i
/** Code given on the command line or by heredoc, and a network call in it. */
const INLINE = /\b(?:node|tsx|python3?|py|deno|bun)(?:\.exe)?\b[^\n]*(?:\s-(?:e|p|c|-eval|-print)\b|\s-(?=\s|$)|<<)/i
const NETWORK = /\bfetch\s*\(|\bhttps?\.(?:get|request)\s*\(|\burlopen\s*\(|\brequests\.(?:get|post)\s*\(/i
const DOTNET = /net\.webclient|net\.http\.httpclient/i

export const REASON = [
  'Blocked: this reads eqlwiki.com directly, so the call would miss the API key and the ledger.',
  'Look in the cache first: scripts/sources/cache/ and src/main/data/*.json.',
  'If the cache cannot answer: npx tsx scripts/wiki-call.mts --reason "<why>" action=parse page="<title>" prop=wikitext'
].join('\n')

/** Would this tool call read eqlwiki around the shared client? */
export function readsWikiDirectly(tool, input) {
  if (tool === 'WebFetch') {
    try {
      return /(?:^|\.)eqlwiki\.com$/i.test(new URL(String(input?.url ?? '')).hostname)
    } catch {
      return false
    }
  }
  const command = String(input?.command ?? '')
  if (!WIKI.test(command)) return false
  return DOWNLOADER.test(command) || DOTNET.test(command) || (INLINE.test(command) && NETWORK.test(command))
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let call = {}
  try {
    call = JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    // Not a tool call: nothing to judge.
  }
  if (readsWikiDirectly(call.tool_name, call.tool_input)) {
    console.error(REASON)
    process.exitCode = 2
  }
}
