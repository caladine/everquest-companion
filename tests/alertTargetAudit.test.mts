// The `{target}` token's closed table is closed over the WHOLE event union (AGENTS.md, JOS-353).
// Every kind in src/shared/logEvents.ts whose interface carries an entity-shaped field
// (`target`, `mob`, `subject`) is ruled on: read by `TARGET_FIELD_BY_KIND` or refused by name in
// `TARGET_FIELD_EXCLUDED_KINDS` (src/shared/alertTargets.ts), never both and never neither, so a new
// kind cannot join either silently. The engine answers the token from its own copy of the table
// (`target_field_of`, engine/crates/fold/src/modules/alerts_captures.rs); the editor's
// `autoTokenNamesFor` reads the TS one, so the two must name the same kinds and fields.
// The behaviour on fired alerts is `the_target_token_rides_only_when_the_phrase_writes_it`
// (alerts_rules.rs) and tests/e2e/targetTokenSteps.mts.
//
// Run: `npm test`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AUTO_TOKEN_NAMES, TARGET_FIELD_BY_KIND, TARGET_FIELD_EXCLUDED_KINDS } from '../src/shared/alertTargets.ts'

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')

/** Every `kind -> entity fields` the event union declares, read off the source. */
function entityFieldsByKind(): Map<string, string[]> {
  const src = read('../src/shared/logEvents.ts')
  const out = new Map<string, string[]>()
  for (const m of src.matchAll(/export interface (\w+) extends LogEventBase \{([\s\S]*?)\n\}/g)) {
    const kind = /kind: '([^']+)'/.exec(m[2])?.[1]
    if (!kind) continue
    const fields = [...m[2].matchAll(/^ {2}(target|mob|subject)\??:/gm)].map((x) => x[1])
    if (fields.length > 0) out.set(kind, fields)
  }
  return out
}

/** The engine's table, `kind -> field`, read off `target_field_of`'s match arms. */
function engineTable(): Map<string, string> {
  const src = read('../engine/crates/fold/src/modules/alerts_captures.rs')
  const body = /fn target_field_of\([\s\S]*?\n\}/.exec(src)?.[0]
  assert.ok(body, 'target_field_of is where the engine keeps the table')
  const out = new Map<string, string>()
  for (const arm of body.matchAll(/((?:"\w+"\s*\|?\s*)+)=>\s*Some\(\("(\w+)"/g)) {
    for (const kind of arm[1].matchAll(/"(\w+)"/g)) out.set(kind[1], arm[2])
  }
  return out
}

test('every entity-naming kind is ruled on: in the table or refused by name', () => {
  const declared = entityFieldsByKind()
  assert.ok(declared.size >= 18, `the reader must still find the interfaces (found ${String(declared.size)})`)
  for (const [kind, fields] of declared) {
    const spec = TARGET_FIELD_BY_KIND[kind as keyof typeof TARGET_FIELD_BY_KIND]
    const refusal = TARGET_FIELD_EXCLUDED_KINDS[kind as keyof typeof TARGET_FIELD_EXCLUDED_KINDS]
    assert.ok(
      (spec === undefined) !== (refusal === undefined),
      `${kind} carries ${fields.join('/')}: rule it in TARGET_FIELD_BY_KIND or refuse it with a reason`
    )
    if (spec) assert.ok(fields.includes(spec.field), `${kind}: the table reads .${spec.field}, the interface has ${fields.join('/')}`)
  }
})

test('the table and the refusals name no kind the union does not have', () => {
  const declared = entityFieldsByKind()
  for (const kind of [...Object.keys(TARGET_FIELD_BY_KIND), ...Object.keys(TARGET_FIELD_EXCLUDED_KINDS)]) {
    assert.ok(declared.has(kind), `${kind} declares no entity field any more`)
  }
})

test('the engine reads the same kinds and fields, and none it refuses', () => {
  const engine = engineTable()
  const ts = new Map(Object.entries(TARGET_FIELD_BY_KIND).map(([kind, spec]) => [kind, spec?.field ?? '']))
  assert.deepEqual([...engine.entries()].sort(), [...ts.entries()].sort())
  for (const kind of Object.keys(TARGET_FIELD_EXCLUDED_KINDS)) assert.ok(!engine.has(kind), kind)
})

test('the auto token is one name, not a namespace', () => {
  assert.deepEqual([...AUTO_TOKEN_NAMES], ['target'])
})
