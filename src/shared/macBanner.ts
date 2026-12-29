// macBanner.ts: which Mac builds carry the "Experimental" banner (MacExperimentalBanner.tsx). By version, never by date.
// Owner, 2026-12-29: "Make sure in the version after this first release we remove the banner."
//
// The banner and this rule are to be DELETED once a release without it is out: docs/community/plans/2026-12-22-linux-mac.md.

import { isStaleVersion } from './update'

/** The last version with the banner. It must be the number of the release of 2026-12-29 (RELEASING.md, "The experimental Mac build"). */
export const LAST_VERSION_WITH_MAC_BANNER = '0.1.91'

/** `mac`: is this a Mac? An unknown version ('' until main has said it) shows nothing. */
export function showsMacBanner(mac: boolean, version: string): boolean {
  return mac && isStaleVersion(version, LAST_VERSION_WITH_MAC_BANNER)
}
