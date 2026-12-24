// WikiKeyLine — telling the player what their own wiki key gives a Copy (owner, 2026-12-23: "somehow we
// need to let users know about this"). In a Copy dialog the wiki was not asked for: one line saying why,
// with the button that opens the key's section of Preferences. On the tab, while no key is saved: one line
// that can be put away for good.

import { useEffect, type JSX } from 'react'
import { Button, IconButton, Link, Stack, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { KEY_MISS_WORDS, type KeyMiss } from '@shared/gapShipped'
import { WIKI_KEY_SECTION } from '@shared/wikiKey'
import { usePrefsLink } from '../../lib/prefsLink'
import { Tooltip } from '../../lib/Tooltip'
import { refreshWikiKeyState, useWikiKeyState } from '../../lib/wikiKeyState'
import { useBoolPref } from '../combat/useCombatPrefs'

/** A dialog's line: why the wiki was not read, and the way to change that. */
export function WikiKeyLine({ miss }: { miss: KeyMiss }): JSX.Element {
  const open = usePrefsLink()
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap data-testid="wiki-key-line" data-miss={miss}>
      <Typography variant="body2">{KEY_MISS_WORDS[miss].line}</Typography>
      {open !== null && (
        <Button size="small" onClick={() => open(WIKI_KEY_SECTION)} data-testid="wiki-key-open">
          {KEY_MISS_WORDS[miss].button}
        </Button>
      )}
    </Stack>
  )
}

/** The tab's line while no key is saved; its X puts it away on this PC. */
export function WikiKeyHint(): JSX.Element | null {
  const open = usePrefsLink()
  const state = useWikiKeyState()
  const [shown, setShown] = useBoolPref('eq.gaps.wikiKeyHint', true)
  useEffect(() => void refreshWikiKeyState(), [])
  if (state !== 'none' || !shown) return null
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} data-testid="gaps-wiki-key-hint">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        No wiki key saved: Copy does not read the wiki, and gives only what a page lacked when this version was built.{' '}
        {open === null ? (
          'Add your wiki key in Preferences'
        ) : (
          <Link component="button" variant="caption" onClick={() => open(WIKI_KEY_SECTION)} sx={{ verticalAlign: 'baseline' }} data-testid="gaps-wiki-key-open">
            Add your wiki key
          </Link>
        )}{' '}
        (free, from the wiki) to copy whole pages, read live.
      </Typography>
      <Tooltip title="Hide this line">
        <IconButton size="small" aria-label="Hide this line" onClick={() => setShown(false)} sx={{ p: 0.25 }} data-testid="gaps-wiki-key-dismiss">
          <CloseIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Tooltip>
    </Stack>
  )
}
