// WikiDropsSetting — Preferences > Loot to the wiki > "Show the wiki's drop numbers on mob pages"
// (requirements/drop-db-submit.md, 2026-11-29). A network read, so it ships OFF (RULES.md rule 15):
// on, a mob page asks the wiki's drop database about that one mob, at most once a day, and shows
// "wiki 12%" (a share of reported drops) beside your own per-kill figures. Nothing is sent but the mob's
// name; no sign-in is needed, but the wiki answers only with the player's own wiki key (the Wiki key section,
// 2026-12-23). On without one, mob pages show the numbers that came with the app, and this says so.
//
// ONE BORDER: PreferencesView wraps each item in an outlined Paper, so this renders a bare Stack.

import { type JSX, useEffect, useState } from 'react'
import { FormControlLabel, Stack, Switch, Typography } from '@mui/material'
import type { WikiKeyStatus } from '@shared/wikiKey'
import { useWikiKeyStatus } from '../../lib/useWikiKeyStatus'

/** What the switch does as things stand: off, on but held by the key, or on. */
function dropsWords(on: boolean, key: WikiKeyStatus | null): string {
  if (!on) return 'Off. Mob pages show the wiki numbers that came with the app and ask the wiki nothing. For live numbers the wiki asks for a key, free from the wiki (Wiki key, the next section).'
  if (key?.state === 'none') return 'On, but no wiki key is saved, so the wiki is not asked. Mob pages show the numbers that came with the app until you add a key (free, from the wiki) under Wiki key, the next section.'
  if (key?.state === 'rejected') return 'On, but the wiki refused your key, so it is not asked. Mob pages show the numbers that came with the app until you paste a new key under Wiki key, the next section.'
  return "On. A mob page asks the wiki's drop database about that mob, once a day at most, and shows its share of reported loot beside your own per-kill rate."
}

export function WikiDropsSetting(): JSX.Element {
  const [on, setOn] = useState<boolean | null>(null)
  const key = useWikiKeyStatus()
  useEffect(() => {
    let alive = true
    void window.eq
      .wikiDropsOn()
      .then((v) => {
        if (alive) setOn(v)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  const change = (next: boolean): void => {
    setOn(next)
    void window.eq.setWikiDropsOn(next).then(setOn).catch(() => undefined)
  }
  return (
    <Stack spacing={0.5} data-testid="pref-wiki-drops">
      <FormControlLabel
        control={
          <Switch
            size="small"
            data-testid="pref-wiki-drops-switch"
            checked={on === true}
            disabled={on === null}
            onChange={(e) => change(e.target.checked)}
          />
        }
        label={<Typography variant="body2">Show the wiki&apos;s drop numbers on mob pages</Typography>}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {dropsWords(on === true, key)}
      </Typography>
    </Stack>
  )
}
