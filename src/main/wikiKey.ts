// wikiKey.ts — the player's own eqlwiki API key on this computer (owner, 2026-12-23;
// requirements/wiki-traffic.md; shared/wikiKey.ts has its states and words). Electron-free: ipc/wikiKey.ts
// hands `initWikiKey` the file and safeStorage at startup; until then there is no key.
//
// THE KEY STAYS IN MAIN. It is kept only as safeStorage ciphertext, in its own file (`wiki-key.json` in
// userData), apart from the Bot password (dropObs/state.ts). It is decrypted for one request at a time
// and handed to wikiClient.ts alone: never to a renderer, a log line, the wiki ledger or a URL.
//
// NO USABLE KEY, NO REQUEST. wikiClient.ts asks `wikiKeyForRequest` before each read. A key the wiki
// refused stays refused, across restarts too, until the player saves one again.

import { existsSync, readFileSync, rmSync } from 'fs'
import { WIKI_KEY_SAID, wikiKeyUsable, type WikiKeyReply, type WikiKeyState, type WikiKeyStatus, type WikiReadMiss } from '../shared/wikiKey'
import { strayTemps, writeWhole } from './dropObs/state'

export interface WikiKeyDeps {
  file: string
  /** safeStorage, with its ciphertext as base64. */
  crypt: {
    available(): Promise<boolean>
    encrypt(text: string): Promise<string>
    /** `renew`: the OS rotated its key, so the text should be encrypted again. */
    decrypt(enc: string): Promise<{ text: string; renew: boolean }>
  }
  /** The state changed: a save, a delete, or the wiki's answer. */
  onChange?: () => void
  /** A line for the app's log. Never given the key. */
  warn?: (message: string) => void
}

/** The saved key. A new object for every save, so an answer about an older key is told apart. */
interface SavedKey {
  keyEnc: string
  state: Exclude<WikiKeyState, 'none'>
}

/** The key for one request, and which save it came from (`noteWikiKey`). */
export interface WikiKeyUse {
  readonly key: string
  readonly from: object
}

const MIN_LENGTH = 8
const MAX_LENGTH = 512

let deps: WikiKeyDeps | null = null
let saved: SavedKey | null = null
/** Bumped by each save and delete: a save still encrypting when another came is dropped. */
let actions = 0

/** Read the saved key's file; null forgets everything in memory (tests). */
export function initWikiKey(d: WikiKeyDeps | null): void {
  deps = d
  saved = d === null ? null : load(d.file)
  actions += 1
}

function load(file: string): SavedKey | null {
  try {
    const j = JSON.parse(readFileSync(file, 'utf8')) as { v?: unknown; keyEnc?: unknown; state?: unknown } | null
    if (j?.v !== 1 || typeof j.keyEnc !== 'string' || j.keyEnc === '') return null
    return { keyEnc: j.keyEnc, state: j.state === 'accepted' || j.state === 'rejected' ? j.state : 'saved' }
  } catch {
    return null // missing or torn: no key
  }
}

const write = (d: WikiKeyDeps, k: SavedKey): void => writeWhole(d.file, JSON.stringify({ v: 1, ...k }))

/** A write the player did not ask for (the wiki's answer, a renewed encryption): kept in memory if it fails. */
function writeQuietly(d: WikiKeyDeps, k: SavedKey): void {
  try {
    write(d, k)
  } catch {
    d.warn?.('[wiki key] could not update wiki-key.json')
  }
}

/** The key to send with one request, or null: none saved, refused, or not readable on this computer. */
export async function wikiKeyForRequest(): Promise<WikiKeyUse | null> {
  const d = deps
  const k = saved
  if (d === null || k === null || !wikiKeyUsable(k.state)) return null
  try {
    if (!(await d.crypt.available())) return null
    const { text, renew } = await d.crypt.decrypt(k.keyEnc)
    const again = renew ? await d.crypt.encrypt(text).catch(() => null) : null
    // Deleted, replaced or refused while it was decrypting.
    if (saved !== k || !wikiKeyUsable(k.state)) return null
    if (again !== null) {
      k.keyEnc = again
      writeQuietly(d, k)
    }
    return { key: text, from: k }
  } catch {
    return null
  }
}

/** How many saves and deletes there were: a read that began under another count says nothing of today's key. */
export const wikiKeyActions = (): number => actions

/** The wiki's answer about the key a request carried. Ignored when that key is no longer the saved one. */
export function noteWikiKey(use: WikiKeyUse, verdict: 'accepted' | 'rejected'): void {
  if (deps === null || saved === null || saved !== use.from || saved.state === verdict) return
  saved.state = verdict
  writeQuietly(deps, saved)
  deps.onChange?.()
}

/** Why a live wiki read cannot be tried now, or null when it can. Asks the wiki nothing. */
export async function wikiReadMiss(): Promise<WikiReadMiss | null> {
  if ((await wikiKeyForRequest()) !== null) return null
  return saved?.state === 'rejected' ? 'keyRejected' : 'noKey'
}

export async function wikiKeyStatus(): Promise<WikiKeyStatus> {
  const encryptionAvailable = deps !== null && (await deps.crypt.available().catch(() => false))
  const readable = (await wikiKeyForRequest()) !== null
  if (saved === null) return { state: 'none', encryptionAvailable }
  if (saved.state === 'rejected' || readable) return { state: saved.state, encryptionAvailable }
  return { state: 'none', encryptionAvailable, unreadable: true }
}

async function reply(ok: boolean, message: string): Promise<WikiKeyReply> {
  return { ok, message, status: await wikiKeyStatus() }
}

/** What is wrong with a pasted key, or null. The wiki documents no format, so none is checked. */
export function wikiKeyProblem(key: string): string | null {
  if (key === '') return 'Paste your wiki key first.'
  if (!/^[\x21-\x7e]+$/.test(key)) return 'That is not a wiki key: it has a space or an unusual character in it. Copy only the key.'
  if (key.length < MIN_LENGTH) return 'That is too short to be a wiki key. Copy the whole key.'
  if (key.length > MAX_LENGTH) return 'That is too long to be a wiki key. Copy only the key.'
  return null
}

/** Save the player's key, encrypted, in place of any before it. `raw` comes from a renderer. */
export async function saveWikiKey(raw: unknown): Promise<WikiKeyReply> {
  const key = typeof raw === 'string' ? raw.trim() : ''
  const problem = wikiKeyProblem(key)
  if (problem !== null) return reply(false, problem)
  const d = deps
  if (d === null || !(await d.crypt.available().catch(() => false))) return reply(false, WIKI_KEY_SAID.noEncryption)
  actions += 1
  const mine = actions
  try {
    const next: SavedKey = { keyEnc: await d.crypt.encrypt(key), state: 'saved' }
    if (mine !== actions) return await reply(false, 'The saved key changed meanwhile, so this one was not saved.')
    write(d, next)
    saved = next
  } catch {
    // The error is not repeated: what an encryption error quotes is not ours to promise.
    d.warn?.('[wiki key] could not save the key')
    return reply(false, 'The key could not be saved on this computer. Try again.')
  }
  d.onChange?.()
  return reply(true, 'Saved. Press Test to check it with the wiki.')
}

/** Delete the key from memory and disk. */
export async function deleteWikiKey(): Promise<WikiKeyReply> {
  actions += 1
  saved = null
  const file = deps?.file
  if (file !== undefined) {
    for (const f of [file, ...strayTemps(file)]) {
      try {
        rmSync(f, { force: true })
      } catch {
        // Checked next.
      }
    }
    if (existsSync(file) || strayTemps(file).length > 0) {
      deps?.warn?.('[wiki key] could not delete wiki-key.json')
      deps?.onChange?.()
      return reply(false, "The app no longer uses the key, but its file could not be deleted. Close the app and delete wiki-key.json from the app's data folder.")
    }
  }
  deps?.onChange?.()
  return reply(true, 'Deleted. No wiki key is kept on this computer.')
}

/** `read` with an acceptance from before set aside, so only this read's own answer can say "accepted". */
async function readAfresh(read: () => Promise<boolean>): Promise<boolean> {
  const tested = saved
  if (tested?.state !== 'accepted') return read()
  tested.state = 'saved'
  const answered = await read()
  // Replaced meanwhile, or the wiki spoke of the key: nothing to put right.
  if (tested !== saved || (tested.state as WikiKeyState) !== 'saved') return answered
  if (!answered) {
    tested.state = 'accepted' // no answer, no news
  } else if (deps !== null) {
    writeQuietly(deps, tested)
    deps.onChange?.()
  }
  return answered
}

/** The Test button: `read` is one small wiki read (wikiClient.ts `readForKeyTest`), true when the wiki answered. */
export async function testWikiKey(read: () => Promise<boolean>): Promise<WikiKeyReply> {
  const miss = await wikiReadMiss()
  if (miss !== null) return reply(false, miss === 'keyRejected' ? WIKI_KEY_SAID.rejected : 'Save a wiki key first.')
  const answered = await readAfresh(read)
  const { state } = await wikiKeyStatus()
  if (state === 'rejected') return reply(false, WIKI_KEY_SAID.rejected)
  if (!answered) return reply(false, 'The wiki could not be reached, or asked the app to wait. Try again in a minute.')
  if (state === 'accepted') return reply(true, 'The wiki accepted your key.')
  return reply(false, 'The wiki answered but did not accept this key. Copy the whole key again and save it.')
}
