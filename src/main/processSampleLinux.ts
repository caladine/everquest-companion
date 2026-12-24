// processSampleLinux.ts — the perf panel's process reading on Linux (Linux and Mac plan, phase 1):
// `/proc/<pid>/stat` for the CPU total and `/proc/<pid>/status` for the resident memory. Plain file
// reads, no native code and no child process, at the panel's cadence. processSample.ts picks it on
// Linux; Windows keeps its koffi reader.

import { readFileSync } from 'node:fs'
import type { ProcessReader, ProcessReading } from './processSample'

/**
 * Clock ticks per second in `/proc/<pid>/stat` (USER_HZ). The kernel has reported in 100 Hz ticks
 * to user space on every mainstream architecture for decades, whatever its internal HZ; Node offers
 * no sysconf to ask, so it is a constant.
 */
export const USER_HZ = 100

/**
 * Total CPU (user + kernel) in milliseconds from a `/proc/<pid>/stat` line, or null when it does
 * not parse. The program name (field 2) is in brackets and may hold spaces or `)`, so the fields
 * are counted from the LAST `)`: utime and stime are fields 14 and 15.
 */
export function cpuMsFromStat(stat: string, hz = USER_HZ): number | null {
  const close = stat.lastIndexOf(')')
  if (close === -1) return null
  // After ")": field 3 (state) is index 0, so field N is index N - 3.
  const fields = stat.slice(close + 1).trim().split(/\s+/)
  const utime = Number(fields[14 - 3])
  const stime = Number(fields[15 - 3])
  if (!Number.isFinite(utime) || !Number.isFinite(stime)) return null
  return ((utime + stime) * 1000) / hz
}

/** Resident memory in bytes from `/proc/<pid>/status` (`VmRSS:  1234 kB`), or null. */
export function rssBytesFromStatus(status: string): number | null {
  const match = /^VmRSS:\s+(\d+)\s+kB/m.exec(status)
  return match ? Number(match[1]) * 1024 : null
}

/** One reading of one process from `/proc`; null when the process is gone or unreadable. */
export const procProcessReader: ProcessReader = (pid: number): ProcessReading | null => {
  if (!Number.isInteger(pid) || pid <= 0) return null
  try {
    const cpuMs = cpuMsFromStat(readFileSync(`/proc/${pid}/stat`, 'utf8'))
    if (cpuMs === null) return null
    let workingSetBytes: number | null = null
    try {
      workingSetBytes = rssBytesFromStatus(readFileSync(`/proc/${pid}/status`, 'utf8'))
    } catch {
      // The CPU half still stands, as on Windows when only the narrow handle opens.
    }
    return { cpuMs, workingSetBytes }
  } catch {
    return null
  }
}
