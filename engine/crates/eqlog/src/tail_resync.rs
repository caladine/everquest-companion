//! Where a shrunken log resumes (`tail.rs`, truncation rule 2): the bytes a tail last emitted,
//! looked for in the file that replaced them. A log trimmed to its newest lines still holds them,
//! and the tail resumes right after; a new or emptied log does not, and the tail restarts at zero.

use std::fs::File;
use std::io;
use std::path::Path;

use crate::tail::{read_filled, ReadAt, RESYNC_BYTES, TAIL_READ_SLICE_BYTES};

/// The up to [`RESYNC_BYTES`] bytes of `path` just before `offset`.
pub(crate) fn read_before(path: &Path, offset: u64) -> io::Result<Vec<u8>> {
    let from = offset.saturating_sub(RESYNC_BYTES as u64);
    let mut buf = vec![0u8; (offset - from) as usize];
    let got = read_filled(&File::open(path)?, from, &mut buf)?;
    buf.truncate(got);
    Ok(buf)
}

/// Where the LAST copy of `needle` ends in the first `size` bytes of `path`, read in slices (a
/// shrink is rare, the file may be large). `None` for an empty needle, a missing file or no copy.
pub(crate) fn find_last(path: &Path, size: u64, needle: &[u8]) -> Option<u64> {
    if needle.is_empty() || (size as usize) < needle.len() {
        return None;
    }
    let file = File::open(path).ok()?;
    find_last_in(&file, size, needle, TAIL_READ_SLICE_BYTES)
}

fn find_last_in<S: ReadAt + ?Sized>(
    src: &S,
    size: u64,
    needle: &[u8],
    slice: usize,
) -> Option<u64> {
    let keep = needle.len() - 1;
    let mut window: Vec<u8> = Vec::new();
    let mut window_at = 0u64;
    let mut found = None;
    let mut buf = vec![0u8; slice.max(needle.len())];
    while window_at + (window.len() as u64) < size {
        let at = window_at + window.len() as u64;
        let want = buf.len().min((size - at) as usize);
        let got = read_filled(src, at, &mut buf[..want]).ok()?;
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
    found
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
                find_last_in(&Bytes(hay.to_vec()), hay.len() as u64, needle, slice),
                Some(27),
                "slice {slice}"
            );
        }
        assert_eq!(
            find_last_in(&Bytes(hay.to_vec()), hay.len() as u64, b"three", 8),
            None
        );
    }
}
