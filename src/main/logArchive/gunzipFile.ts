// main/logArchive/gunzipFile.ts — READ A COMPRESSED ARCHIVE SO THAT A FAILED READ ENDS THE WAIT.
//
// `createReadStream(path).pipe(createGunzip())` does not pass the file's error on: a file that cannot
// be opened (a virus scanner holds it) left the gunzip waiting for ever, the archive busy until a
// restart, and at launch no log attached. `pipeline` ends both streams on either one's error.

import { createReadStream } from 'node:fs'
import { pipeline, type Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'

/** The unpacked bytes of `path`. Iterating it rejects when the file cannot be read or is damaged;
 *  leaving the loop early closes the file. */
export function gunzipFile(path: string): Readable {
  const out = createGunzip()
  // The error reaches the reader through `out`, which `pipeline` destroys with it.
  pipeline(createReadStream(path), out, () => undefined)
  return out
}
