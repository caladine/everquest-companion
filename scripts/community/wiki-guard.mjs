// wiki-guard.mjs — a Claude Code PreToolUse hook (.claude/settings.json): stops an agent from reading
// eqlwiki around the shared client, so every development call carries the key and is in the ledger
// (owner, 2026-12-23: "make it so all dev api calls go through that via a script or something so we can
// track calls automatically"). On 2026-12-22 agents sent 209 web fetches that no ledger line held.
//
// Reads the tool call as JSON on stdin. Exit 2 blocks it and hands stderr to the agent; exit 0 lets it
// go. A guard rail, not a wall: it sees what is typed, not what a script file does inside
// (tests/wikiGuard.test.mts watches ours), and somebody set on getting round it can.

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const WIKI = /(?:^|[^a-z0-9-])eqlwiki\.com(?![a-z0-9-])/i
/** One simple command: up to a separator outside quotes. */
const COMMAND = /(?:"(?:\\.|[^"\\])*"|'[^']*'|[^\n;|&])+/g
/** Words that may stand before the tool: a keyword, a wrapper with its flags and numbers, an assignment. */
const BEFORE = String.raw`(?:(?:if|then|do|else|while|until|time|exec|xargs|sudo|env|command|nohup|timeout|start-process|!|-\S+|\d\S*|[a-z_]\w*=\S*)[ \t]+)*`
const TOOL = String.raw`["']?(?:[^\s"';|&]*[\\/])?(?:(?:curl|wget|invoke-webrequest|invoke-restmethod|iwr|irm|start-bitstransfer)(?:\.exe)?|gh(?:\.exe)?[ \t]+api)["']?(?=\s|$)`
/** A download tool where a command starts, or inside `$(`, a block or an assignment. */
const DOWNLOADER = new RegExp(String.raw`(?:^|[({\x60=])[ \t]*${BEFORE}${TOOL}`, 'i')
/** Code given on the command line or by heredoc, and a network call in it. */
const INLINE = /\b(?:node|tsx|python3?|py|deno|bun)(?:\.exe)?\b[^\n]*(?:\s-(?:e|p|c|-eval|-print)\b|\s-(?=\s|$)|<<)/i
const NETWORK = /\bfetch\s*\(|\bhttps?\b['")]*\.(?:get|request)\s*\(|\bundici\b|\burlopen\s*\(|\burlretrieve\s*\(|\brequests\.(?:get|post)\s*\(/i
const DOTNET = /net\.webclient|net\.http\.httpclient|net\.webrequest/i

export const REASON = [
  'Blocked: this reads eqlwiki.com directly, so the call would miss the API key and the ledger.',
  'Look in the cache first: scripts/sources/cache/ and src/main/data/*.json.',
  'If the cache cannot answer: npx tsx scripts/wiki-call.mts --reason "<why>" action=parse page="<title>" prop=wikitext'
].join('\n')

/** A download tool given the wiki's address, or an address it takes from elsewhere (a variable, xargs) beside the wiki's name. */
const downloads = (part) => DOWNLOADER.test(part) && (WIKI.test(part) || /\$[a-z_{]|\bxargs\b/i.test(part))

/** Would this tool call read eqlwiki around the shared client? */
export function readsWikiDirectly(tool, input) {
  if (tool === 'WebFetch') {
    try {
      return /(?:^|\.)eqlwiki\.com\.?$/i.test(new URL(String(input?.url ?? '')).hostname)
    } catch {
      return false
    }
  }
  const command = String(input?.command ?? '')
  if (!WIKI.test(command)) return false
  if ((command.match(COMMAND) ?? []).some((part) => downloads(part.trim()))) return true
  return DOTNET.test(command) || (INLINE.test(command) && NETWORK.test(command))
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
