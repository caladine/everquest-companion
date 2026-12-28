# The fork as its own project

Owner, 2026-11-19: "we need to update our rules and readme etc, we broke away from the original fork but our readme still acts like
we are trying to stay in-sync with it", and: name the builds Community Edition, because "test makes it sound like it's not a real
version".

The pages, the rename (0.1.55 was the first Community Edition release) and the removal of the feedback and analytics code are done. What is left are the
owner's decisions below. How a release works is in [RELEASING.md](../../RELEASING.md).

## Left for the owner to decide

1. **`.github/SECURITY.md` still sends vulnerability reports to the creator's inbox** and names the original app's folders. It needs a private channel first.
   Suggested: turn on private vulnerability reporting for this repo (one GitHub setting), then rewrite the file for this build.
2. **What the fork left on the original repo:** 13 pull requests (BRANCHES.md) and issue #74, which still says the changes wait there for the creator. Leave
   them, or close them (a write on their repo, so only on the owner's word).
3. **`site/`,** the landing page. Its links point at this repo, but nothing publishes it. Leave it, publish it, or delete it.
4. **What's new** shows two lists, ours and the original's, and a link to the original's releases. Keep both, drop the link, or make one list.
5. **"Diffs: surgical"** (agent/WORKFLOW.md) dates from when every change had to merge back. Keep it as house style, or relax it.
6. Small wording: the release body says "the official app" three times (`publish-release.sh`); decision D12 below says "the original app".

## Decisions in force

| | Decision |
| --- | --- |
| D1 | The original repo is a frozen reference. `main` and the `upstream` remote stay; nothing is synced; something is taken only when the owner asks and after a full read |
| D2 | Players report here. Nothing is filed on the original unless the owner asks |
| D5 | One README, at the root. GitHub shows `.github/README.md` in preference to it, so never add one there |
| D10 | The ledgers are records. The original's tracker is swept only when the owner asks |
| D11 | The creator is "no longer active on it", on every page |
| D12 | Their app is "the original app", never "the official app" |

- The README says only what is true of this build. A new tab, a new write into the game folder or a new network call gets its line there in the
  same change. Its pictures are in `docs/screenshots/`; retake one when its screen changes a lot.
- The publisher Windows shows is Kaltinril (owner: "it needs to say Kaltinril on ours and not his name"). The copyright line keeps Josh Moyers: the licence
  requires it. So does the credit on the Thanks page.

## Part 2: the rename from TEST to Community Edition

Players see EQ Legends Companion CE. The ids kept "test", because every install in players' hands is matched on them. RELEASING.md lists them,
`tests/communityIdentity.test.mts` pins them and `check-release-identity.mts` stops a release that breaks one.

### What breaks if an id changes

- **`appId`** makes the GUID the installer finds the old install by (UUIDv5, no `nsis.guid` set). Change it and there are two Apps entries, the old shortcuts stay, and the
  new files land on top of the old ones.
- **`executableName`.** With a new exe name the old uninstaller deletes the shortcuts. Fresh ones are made, including a desktop shortcut the player
  had deleted, and pins break.
- **The package name** is the folder of a fresh install, the updater's cache folder and `app.getName()`.
- **`channel: test`.** Every install since test.20 asks for `test.yml`. Each install uses the feed and channel it was built with, so
  every release must carry `test.yml` for as long as such installs exist.
- **`PROD_DIR_NAME`** is the settings folder. Under a new name the first launch copies the original app's settings, or starts empty.
- **The version** is offered only when it sorts higher. `0.1.0-ce.N` sorts below `0.1.0-test.N`, because the words compare as text; plain `0.1.N` sorts above both. The old numbering
  can never come back.
- The installer's file name may change, but must have no spaces: `test.yml` carries it as it is, and it must equal the name on GitHub.
- `build/installer.nsh` names the old exe files and folders on purpose: they describe what is on players' disks.
- Installs from before test.20 have no working feed and never update.

### Names and depths not chosen

- Plain "EQ Legends Companion" is not possible: the original's shortcuts have that exact file name and would be overwritten. The long name is cut off
  in the Start menu. "EverQuest Legends Companion CE" spells out Daybreak's trademark, the likeliest reason for a store to refuse it.
- **Renaming the exe and the install folder** costs players their pins and shortcuts, for a name only Task Manager's Details tab shows.
- **Moving the settings folder** is the only step that moves player data, and it is one way. If it is ever done: one rename on the first launch, stay on the old folder
  that session if the rename fails, never start on an empty folder, never copy as a fallback; first search a long-used settings folder for its own full path.

### The install rehearsal (2026-11-23)

49 of 49 checks passed with the repo's real installer scripts under throwaway names and a stand-in app, old name to new name: by the quit path (`--updated /S`), by the running path
(`--updated /S --force-run`) and by a double-click, then uninstall. One Apps entry, one folder, the Start shortcut renamed, a deleted desktop shortcut still gone, settings kept.
Never tried there: taskbar and Start pins, a downgrade, and a PC with PowerShell blocked, where the installer's check for a running app sees only the main exe and misses
`engined.exe`. There is no second account, VM or Windows Sandbox on the owner's PC.

The original app's installer can close this app: its check for a running app is a path prefix, and its folder name begins ours.
