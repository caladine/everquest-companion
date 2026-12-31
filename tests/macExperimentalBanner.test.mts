// The Mac build's "Experimental" banner (owner, 2026-12-29): there on a Mac with its words and its link, and never on
// Windows or Linux. The band in the real window: tests/e2e/mac-banner.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MacBannerBand } from '../src/renderer/src/components/MacExperimentalBanner'
import { allowedExternalUrl } from '../src/main/security'
import { withReactGlobal } from './reactGlobal.mts'

const drawn = (platform: 'mac' | 'windows' | 'linux', version = '0.1.91'): string => renderToStaticMarkup(createElement(MacBannerBand, { platform, version }))

test('Windows and Linux draw nothing at all, in any version', (t) => {
  withReactGlobal(t)
  for (const version of ['0.1.90', '0.1.91', '0.1.92', '0.2.0', '1.0.0']) {
    assert.equal(drawn('windows', version), '', version)
    assert.equal(drawn('linux', version), '', version)
  }
})

// Owner, 2026-12-29: "tonight's release will have the banner. But tomorrow nights release will not".
test('on a Mac it is there up to 0.1.91 and gone from 0.1.92 on', (t) => {
  withReactGlobal(t)
  for (const version of ['0.1.90', '0.1.91']) assert.notEqual(drawn('mac', version), '', version)
  // 0.1.100 and 0.1.9: the parts are numbers, not text.
  for (const version of ['0.1.92', '0.1.100', '0.2.0', '1.0.0', '']) assert.equal(drawn('mac', version), '', version)
  assert.notEqual(drawn('mac', '0.1.9'), '')
})

test('a Mac says it is experimental and links the issues page', (t) => {
  withReactGlobal(t)
  const html = drawn('mac')
  const words = html.replace(/<style[^>]*>.*?<\/style>/g, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'")
  assert.equal(words, "Experimental: please report Mac issues. kaltinril doesn't have a Mac to test with.")
  const link = /<a [^>]*href="([^"]+)"[^>]*>(?:<[^>]+>)*report Mac issues</.exec(html)
  assert.equal(link?.[1], 'https://github.com/kaltinril/everquest-companion/issues')
  assert.match(link?.[0] ?? '', /target="_blank"/)
  assert.equal(allowedExternalUrl(link?.[1]), link?.[1], 'the app lets that link open the browser')
  assert.equal(/<button/.test(html), false, 'nothing closes it')
})

test('it sits above the page on every tab, and the app passes it no platform of its own', () => {
  const column = readFileSync(new URL('../src/renderer/src/components/MainColumn.tsx', import.meta.url), 'utf8')
  const at = column.indexOf('<MacExperimentalBanner />')
  assert.ok(at > 0 && at < column.indexOf('data-testid="app-content"'), 'outside the scroller')
})
