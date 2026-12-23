// wiki-key-check.mts — wiki-delta.sh's first step: is there an eqlwiki API key to run with? No request.
// Exit 1 when the run could only be refused (past the deadline with no key, or a value that is no key);
// a warning and exit 0 before the deadline. The rules are sources/wikiKeyEnv.ts's.
import { wikiKeyPreflight } from '../sources/wikiKeyEnv'

const { stop, warn } = wikiKeyPreflight(new Date())
if (warn !== undefined) console.warn(`WARNING: ${warn}`)
if (stop !== undefined) {
  console.error(stop)
  process.exit(1)
}
