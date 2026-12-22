// "COPY THIS VIEW AS TEXT" — the quiet icon every combat panel header carries.
//
// Extracted VERBATIM from combatShared.tsx when the proc-rate tag pushed that file past the
// 400-code-line ceiling with an EMPTY ratchet (the repo's rule: extract, never widen the
// ratchet). It is the cleanest cut available — this control shares nothing with the bars, the
// colors or the card chrome beside it; it needs no import from its old home, so the split is
// acyclic by construction and combatShared re-exports it so no caller's import path moved.

import { useState } from 'react'
import { IconButton, Menu, MenuItem } from '@mui/material'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import CheckIcon from '@mui/icons-material/Check'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import { Tooltip } from '../../lib/Tooltip'
import { useFlash } from '../../lib/useFlash'

/**
 * A panel header's copy affordance: it puts the CURRENT view — at whatever drill level it
 * happens to be — on the clipboard as plain text (see copyText.ts).
 *
 * `getText` is a thunk, not a string: serializing a view walks its whole row list, and a panel
 * header re-renders on every snapshot tick — so the text is built when the user actually asks
 * for it and never on the render path.
 *
 * Feedback is the icon itself flashing to a checkmark for ~1.5s. No toast: this app doesn't nag,
 * and a copy is not an event worth a banner. A clipboard that isn't there (or refuses) logs and
 * changes nothing on screen — a failed copy must never look like a successful one.
 *
 * THE COPY GOES THROUGH MAIN (`window.eq.writeClipboard` → `clipboard:write`), not through
 * `navigator.clipboard.writeText`. The web Clipboard API is permission-gated in Chromium
 * ('clipboard-sanitized-write') and this app denies EVERY web permission wholesale
 * (`hardenSession`, src/main/windows.ts), so writeText rejected with `NotAllowedError: Write
 * permission denied.` on every click — measured in the real app, which is exactly why this
 * button did nothing. Electron's main-process clipboard consults no permission, so the fix is a
 * validated IPC hop, never a hole in the permission policy.
 */
/** One more way to copy the same view, offered in the small menu beside the icon. */
export interface CopyFormat {
  label: string
  getText: () => string
  testId?: string
}

export function CopyButton({
  getText,
  title = 'Copy this view as text',
  more
}: {
  getText: () => string
  title?: string
  /** Other formats of the same view (the fight card's game chat line and Discord table, plan W10):
   *  a small arrow beside the icon opens them. The icon's own click is unchanged. */
  more?: readonly CopyFormat[]
}): React.JSX.Element {
  const [done, setDone] = useFlash()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const copy = (text: () => string = getText): void => {
    // Main answers false for a payload it refused to write (empty / oversized), so the
    // checkmark tracks what actually reached the clipboard rather than that a call was made.
    window.eq.writeClipboard(text()).then(
      (ok) => {
        if (ok) {
          setDone(true)
          return
        }
        // Deliberate console (like lib/ErrorBoundary): main's console-message forwarder is what
        // puts a renderer failure into errors.log, and a failed copy must leave a trace there
        // rather than silently looking like a successful one.
        // eslint-disable-next-line no-console
        console.error('[everquest-companion:error] copy failed: nothing was written')
      },
      // eslint-disable-next-line no-console
      (err: unknown) => console.error('[everquest-companion:error] copy failed', err)
    )
  }
  const icon = (
    <Tooltip title={done ? 'Copied' : title}>
      <IconButton
        size="small"
        data-testid="copy-view"
        onClick={() => copy()}
        sx={{
          p: 0.25,
          alignSelf: 'center',
          flexShrink: 0,
          color: done ? 'success.main' : 'text.disabled',
          '&:hover': { color: 'text.primary' }
        }}
      >
        {done ? <CheckIcon sx={{ fontSize: 15 }} /> : <ContentCopyIcon sx={{ fontSize: 15 }} />}
      </IconButton>
    </Tooltip>
  )
  if (!more || more.length === 0) return icon
  return (
    <>
      {icon}
      <Tooltip title="More ways to copy">
        <IconButton
          size="small"
          data-testid="copy-view-more"
          aria-label="More ways to copy"
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ p: 0, ml: -0.5, alignSelf: 'center', flexShrink: 0, color: 'text.disabled', '&:hover': { color: 'text.primary' } }}
        >
          <ArrowDropDownIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        {more.map((f) => (
          <MenuItem
            key={f.label}
            dense
            data-testid={f.testId}
            onClick={() => {
              setAnchor(null)
              copy(f.getText)
            }}
          >
            {f.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
