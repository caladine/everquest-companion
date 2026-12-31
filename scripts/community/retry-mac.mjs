// retry-mac.mjs: GitHub had no Mac free, so ask again (the `retry` job of .github/workflows/community-mac-chip.yml;
// RELEASING.md, "The experimental Mac build"). Plain Node, no npm: this job holds a token that can start workflows.
//
// GitHub holds a job in its queue for about 15 minutes, then drops it: conclusion `cancelled`, no machine, no steps. ONLY
// that is asked again. A job a person cancelled in the queue looks the same but for its annotation, so the annotation
// decides, and one this file does not know is never retried.
//
// Asking again is a NEW run of community-mac.yml for this chip alone, started with workflow_dispatch: the one event GitHub
// documents as always starting a run when GITHUB_TOKEN sends it. A rerun of this run would have to wait for the other chip.
// There is no pause between asks, because the 15 minutes in the queue are the pause: waiting outside it only loses a turn.
import { pathToFileURL } from 'node:url'

/** The end of it, whichever comes first. 24 asks of 15 minutes are 6 hours; the hours hold if GitHub queues for longer. */
export const MAX_ASKS = 24
export const MAX_HOURS = 6

const NO_MACHINE = /^The job was not acquired by Runner of type hosted/
const BY_A_PERSON = /cancell?ed by/i

/** Was this job dropped because no machine took it? `job` and `annotations` as GitHub's API gives them. */
export function neverGotMachine(job, annotations) {
  const untouched = !job.runner_id && !job.runner_name && (job.steps ?? []).length === 0
  if (job.status !== 'completed' || job.conclusion === 'success' || !untouched) return false
  const said = annotations.map((a) => a.message ?? '')
  return said.some((m) => NO_MACHINE.test(m)) && !said.some((m) => BY_A_PERSON.test(m))
}

/** Ask number `ask` failed; may there be another? `since`: when the first was made (seconds). */
export function mayAskAgain(ask, since, now) {
  return ask >= 1 && ask < MAX_ASKS && now - since < MAX_HOURS * 3600
}

const CHIPS = { arm64: 'apple-silicon', x64: 'intel' }

/** This run's build job for `chip` with what GitHub said about it, or null when there is no such job. */
async function buildJob(api, env, chip, wait) {
  const { jobs } = await api('GET', `/actions/runs/${env.GITHUB_RUN_ID}/attempts/${env.GITHUB_RUN_ATTEMPT}/jobs?per_page=100`)
  const job = jobs.find((j) => j.name === `${chip} / Build and start`)
  if (!job) return null
  // The annotation can come a moment after the job has ended.
  let annotations = []
  for (let i = 0; i < 6; i += 1) {
    annotations = await api('GET', `/check-runs/${job.id}/annotations`)
    if (job.runner_id || annotations.some((a) => a.annotation_level === 'failure')) break
    await wait(10_000)
  }
  return { job, annotations }
}

async function alreadyThere(api, tag, chip) {
  const release = await api('GET', `/releases/tags/${tag}`)
  const app = `everquest-companion-ce-${tag.slice('community-'.length)}-mac-${chip}`
  const there = new Set(release.assets.filter((a) => a.state === 'uploaded').map((a) => a.name))
  return ['dmg', 'zip'].every((e) => there.has(`${app}.${e}`))
}

/** What to do about this run's build job: `inputs` for the next run, or null and why not. */
export async function decide(api, env, now, wait) {
  const { TAG: tag, CHIP: chip } = env
  const no = (why, gaveUp = false) => ({ inputs: null, why, gaveUp })
  if (!/^community-\d+\.\d+\.\d+$/.test(tag) || !(chip in CHIPS)) return no(`not a release build: '${tag}', '${chip}'`)
  const found = await buildJob(api, env, chip, wait)
  if (!found) return no(`this run has no build job for ${chip}`)
  const { job, annotations } = found
  if (!neverGotMachine(job, annotations)) {
    return no(`the job is '${job.conclusion}' and not for want of a machine: ${annotations.map((a) => a.message).join(' / ') || 'no annotation'}`)
  }
  // Empty on the first ask. Anything that is no number stops it here too: no comparison with NaN is true.
  const ask = Number(env.ASK || 1)
  const since = Number(env.SINCE || Math.floor(Date.parse(job.created_at) / 1000))
  if (!mayAskAgain(ask, since, now)) return no(`no machine for ${chip} after ${ask} asks; the limit is ${MAX_ASKS} asks or ${MAX_HOURS} hours`, true)
  if (await alreadyThere(api, tag, chip)) return no(`${tag} already has the ${chip} files`)
  return {
    inputs: { tag, chip: CHIPS[chip], publish: 'true', commit: env.COMMIT, ask: String(ask + 1), since: String(since) },
    why: `no machine for ${chip}; asking again (${ask + 1} of at most ${MAX_ASKS})`
  }
}

function github(env) {
  const base = `https://api.github.com/repos/${env.GITHUB_REPOSITORY}`
  const headers = { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json' }
  return async (method, path, body) => {
    for (let left = 4; ; left -= 1) {
      const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) }).catch((err) => ({ ok: false, status: 599, text: async () => String(err) }))
      const text = await res.text()
      if (res.ok) return text ? JSON.parse(text) : null
      // GitHub's own trouble only. A start that did go through and is sent twice costs a build, no more: files are never replaced.
      if (res.status < 500 || left === 0) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`)
      await sleep(10_000)
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function main(env, api, now, wait) {
  const { inputs, why, gaveUp } = await decide(api, env, now, wait)
  console.log(why)
  if (inputs) await api('POST', '/actions/workflows/community-mac.yml/dispatches', { ref: env.GITHUB_REF_NAME, inputs })
  if (gaveUp) console.log(`::warning::${why}. Start it by hand: RELEASING.md, "The experimental Mac build".`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.env, github(process.env), Math.floor(Date.now() / 1000), sleep)
}
