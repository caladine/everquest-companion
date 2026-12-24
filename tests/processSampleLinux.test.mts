// processSampleLinux.test.mts — the perf panel's /proc reading on Linux (src/main/processSampleLinux.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpuMsFromStat, procProcessReader, rssBytesFromStatus } from '../src/main/processSampleLinux'

test('CPU is user + kernel ticks, counted from the last bracket', () => {
  // A real line's shape: pid (comm) state ppid ... utime(14) stime(15) ...
  const stat = '4242 (engined) S 4200 4242 4200 0 -1 4194560 2915 0 0 0 150 25 0 0 20 0 9 0 123 456 789'
  assert.equal(cpuMsFromStat(stat), 1750)
  // A program name with spaces and a ")" does not shift the fields.
  const odd = '7 (my (odd) prog) R 1 7 7 0 -1 0 0 0 0 0 3 2 0 0 20 0 1 0 5 6 7'
  assert.equal(cpuMsFromStat(odd), 50)
  assert.equal(cpuMsFromStat('garbage'), null)
  assert.equal(cpuMsFromStat('1 (x) S'), null)
})

test('memory is VmRSS in bytes', () => {
  assert.equal(rssBytesFromStatus('Name:\tengined\nVmRSS:\t   20480 kB\nThreads:\t9\n'), 20480 * 1024)
  assert.equal(rssBytesFromStatus('Name:\tkthreadd\n'), null)
})

test('the reader answers null for a pid that is not there', () => {
  assert.equal(procProcessReader(0), null)
  assert.equal(procProcessReader(-1), null)
  if (process.platform === 'linux') {
    const self = procProcessReader(process.pid)
    assert.ok(self !== null && self.cpuMs >= 0 && (self.workingSetBytes ?? 0) > 0)
  }
})
