# deps-refresh: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-08 | owner | Apply the dependency updates that are small or security related, in a branch of their own. | built, shipped in test.21 |
| 2026-10-09 | owner | Apply the updates that have little to no impact, such as simple version bumps, as long as they cause no issues. | built |
| 2026-10-09 | owner | (same ask) What was left out, and why. | answered; most of them were taken later (rows below). What is still held back, and why: agent/areas/app-build.md |
| 2026-10-29 | owner | Bump the dependencies left out on 2026-10-09 too: "bump any dependencies to keep our tool up-to-date and out of security vulnerability realm". One branch per major bump, full gate each; an `electron`/`electron-builder`/`electron-vite` bump also gets a real `npm run dist` (RULES.md rule 11). | built. Held back, reasons in agent/areas/app-build.md: TypeScript 7 |
| 2026-11-27 | owner (the dependency and size audit of that day; the ask's own words are not in the repo) | Security and patch updates, the majors left out before where they are safe, and the follow-ups. | built 2026-11-27, MUI 9 and onnxruntime-node 1.31.1 included; what was taken, left out and why is `audits/2026-11-27-deployment-size.md` |
