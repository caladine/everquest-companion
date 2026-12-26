//! Where a shrunken log resumes (`tail.rs`, truncation rule 2): the bytes a tail last emitted,
//! looked for in the file that replaced them. A log trimmed to its newest lines still holds them,
//! and the tail resumes right after; a new or emptied log does not, and the tail restarts at zero.

use std::fs::File;
use std::io;
use std::path::Path;
use std::time::{Duration, Instant};

use crate::tail::{read_filled, PollStats, ReadAt, TailCore, RESYNC_BYTES, TAIL_READ_SLICE_BYTES};
use crate::timestamp::Clock;
use crate::tz::Tz;

/// How long a shrunken file's size must stay the same before a search that found nothing means a
/// new log (truncation rule 2). A program rewriting a file writes without pausing, so a second is
/// far past any gap a slow disk or a virus scan puts between two of its writes; and it is the most a
/// new log's first lines wait, which nobody watching a log just replaced will notice.
pub const SHRINK_SETTLE: Duration = Duration::from_secs(1);

/// The longest a new log that keeps growing is held. The game writing one mid-fight may not leave a
/// second's gap for minutes, and its lines must not wait for one. A file that opens with lines older
/// than the last one read is no new log but the old one being rewritten, however long that takes: it
/// is searched again each time this has passed, until [`SHRINK_SETTLE`] or [`REWRITE_LIMIT`] ends the
/// wait.
pub const SHRINK_LIMIT: Duration = Duration::from_secs(10);

/// The longest any shrunken file is held, whatever its first line says. An older copy put back in the
/// log's place opens with old lines and never holds the last bytes read, so with the game writing on
/// into it nothing else would end the wait. No rewrite of a log takes this long.
pub const REWRITE_LIMIT: Duration = Duration::from_secs(60);

/// A shrink not yet explained: the file may still be being rewritten.
#[derive(Debug, Default, Clone, Copy)]
pub(crate) struct Shrink {
    /// `None` until its first look.
    held: Option<Held>,
}

#[derive(Debug, Clone, Copy)]
struct Held {
    /// When the shrink was first seen. Never moved: [`REWRITE_LIMIT`] counts from here.
    began: Instant,
    /// When the shrink was first seen, or [`SHRINK_LIMIT`] last ran out on a rewrite.
    waiting: Instant,
    /// The size at the last poll, and since when it has been that.
    size: u64,
    since: Instant,
    /// The file has been searched at this size, so it is not searched again until it settles.
    searched: bool,
}

impl Held {
    /// Note the size this poll saw: `true` when it is what the last one saw.
    fn still_at(&mut self, now: Instant, size: u64) -> bool {
        let still = self.size == size;
        if !still {
            self.size = size;
            self.since = now;
            self.searched = false;
        }
        still
    }

    /// One of the two limits has run out.
    fn overdue(&self, now: Instant) -> bool {
        self.given_up(now) || now.duration_since(self.waiting) >= SHRINK_LIMIT
    }

    fn given_up(&self, now: Instant) -> bool {
        now.duration_since(self.began) >= REWRITE_LIMIT
    }

    /// Overdue with nothing found: a new log, or one held as long as any may be.
    fn is_new_log(&self, now: Instant, path: &Path, seen: &[u8]) -> io::Result<bool> {
        Ok(self.given_up(now) || !opens_older(path, seen)?)
    }
}

/// One poll's look at a shrunken file, `size` bytes long now: `true` once `core` is placed in it and
/// the shrink is over, `false` while where to go on is not known. An error leaves `core` as it was,
/// and the next poll looks again.
pub(crate) fn place(
    shrink: &mut Option<Shrink>,
    path: &Path,
    now: Instant,
    size: u64,
    core: &mut TailCore,
    stats: &mut PollStats,
) -> io::Result<bool> {
    let held = &mut shrink.get_or_insert_default().held;
    let first = held.is_none();
    let held = held.get_or_insert(Held {
        began: now,
        waiting: now,
        size,
        since: now,
        searched: false,
    });
    let still = held.still_at(now, size);
    let settled = now.duration_since(held.since) >= SHRINK_SETTLE;
    let overdue = held.overdue(now);
    // The search reads the whole file, so not at every poll while it grows: when the shrink is seen,
    // when the size first holds between two polls, when the limit runs out, and before the tail gives
    // up on it.
    if !(first || settled || overdue || still && !held.searched) {
        stats.unsettled = true;
        return Ok(false);
    }
    match find_last(path, size, core.seen())? {
        Some(end) => {
            core.resync(end);
            stats.resynced = true;
        }
        None if settled || overdue && held.is_new_log(now, path, core.seen())? => {
            core.reset();
            stats.restarted = true;
        }
        None => {
            held.searched = true;
            if overdue {
                held.waiting = now;
            }
            stats.unsettled = true;
            return Ok(false);
        }
    }
    *shrink = None;
    Ok(true)
}

/// The up to [`RESYNC_BYTES`] bytes of `path` just before `offset`.
pub(crate) fn read_before(path: &Path, offset: u64) -> io::Result<Vec<u8>> {
    let from = offset.saturating_sub(RESYNC_BYTES as u64);
    let mut buf = vec![0u8; (offset - from) as usize];
    let got = read_filled(&File::open(path)?, from, &mut buf)?;
    buf.truncate(got);
    Ok(buf)
}

/// Whether the file at `path` opens with a line older than the last one in `seen`: the log already
/// read, being written back, where a new log opens no earlier than the old one stopped. `false` when
/// `seen` has no stamp to compare with; a file with no whole stamped line yet cannot be called new,
/// so it counts as older.
fn opens_older(path: &Path, seen: &[u8]) -> io::Result<bool> {
    let Some(last) = seen.split(|b| *b == b'\n').rev().find_map(stamp_of) else {
        return Ok(false);
    };
    let mut head = vec![0u8; RESYNC_BYTES];
    let got = read_filled(&File::open(path)?, 0, &mut head)?;
    let first = head[..got].split(|b| *b == b'\n').find_map(stamp_of);
    Ok(first.is_none_or(|first| first < last))
}

/// The time a raw log line is stamped with. Only for comparing two lines of one log, so the zone
/// does not matter and UTC will do.
fn stamp_of(line: &[u8]) -> Option<i64> {
    let line = line.strip_prefix(b"[")?;
    let end = line.iter().position(|b| *b == b']')?;
    let stamp = std::str::from_utf8(&line[..end]).ok()?;
    match Clock::new(Tz::UTC).parse_eq_timestamp(stamp) {
        0 => None,
        ms => Some(ms),
    }
}

/// Where the LAST copy of `needle` ends in the first `size` bytes of `path`, read in slices (a
/// shrink is rare, the file may be large). `None` for an empty needle or no copy; a file that could
/// not be opened or read is an error, never "no copy".
fn find_last(path: &Path, size: u64, needle: &[u8]) -> io::Result<Option<u64>> {
    if needle.is_empty() || (size as usize) < needle.len() {
        return Ok(None);
    }
    find_last_in(&File::open(path)?, size, needle, TAIL_READ_SLICE_BYTES)
}

fn find_last_in<S: ReadAt + ?Sized>(
    src: &S,
    size: u64,
    needle: &[u8],
    slice: usize,
) -> io::Result<Option<u64>> {
    let keep = needle.len() - 1;
    let mut window: Vec<u8> = Vec::new();
    let mut window_at = 0u64;
    let mut found = None;
    let mut buf = vec![0u8; slice.max(needle.len())];
    while window_at + (window.len() as u64) < size {
        let at = window_at + window.len() as u64;
        let want = buf.len().min((size - at) as usize);
        let got = read_filled(src, at, &mut buf[..want])?;
        if got == 0 {
            break;
        }
        window.extend_from_slice(&buf[..got]);
        if let Some(i) = window.windows(needle.len()).rposition(|w| w == needle) {
            found = Some(window_at + (i + needle.len()) as u64);
        }
        let drop = window.len().saturating_sub(keep);
        window.drain(..drop);
        window_at += drop as u64;
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::find_last_in;
    use crate::tail::ReadAt;

    struct Bytes(Vec<u8>);

    impl ReadAt for Bytes {
        fn read_at(&self, offset: u64, out: &mut [u8]) -> std::io::Result<usize> {
            let rest = self.0.get(offset as usize..).unwrap_or_default();
            let n = rest.len().min(out.len());
            out[..n].copy_from_slice(&rest[..n]);
            Ok(n)
        }
    }

    #[test]
    fn the_last_copy_is_found_across_slice_boundaries_and_none_when_absent() {
        let hay: &[u8] = b"[a] one\n[b] two\n[c] one\n[d] two\n";
        let needle: &[u8] = b"one\n[d]";
        for slice in 1..hay.len() + 2 {
            assert_eq!(
                find_last_in(&Bytes(hay.to_vec()), hay.len() as u64, needle, slice).unwrap(),
                Some(27),
                "slice {slice}"
            );
        }
        assert_eq!(
            find_last_in(&Bytes(hay.to_vec()), hay.len() as u64, b"three", 8).unwrap(),
            None
        );
    }
}
