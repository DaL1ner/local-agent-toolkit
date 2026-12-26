#[path = "subject.rs"]
mod subject;

use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

static COUNTER: AtomicU64 = AtomicU64::new(0);

fn unique_dir() -> PathBuf {
    let n = COUNTER.fetch_add(1, Ordering::SeqCst);
    let dir = std::env::temp_dir().join(format!(
        "read_snapshot_test_{}_{}",
        std::process::id(),
        n
    ));
    std::fs::create_dir(&dir).expect("create fixture directory");
    dir
}

fn unique_path() -> PathBuf {
    let n = COUNTER.fetch_add(1, Ordering::SeqCst);
    std::env::temp_dir().join(format!(
        "read_snapshot_test_{}_{}",
        std::process::id(),
        n
    ))
}

struct Fixture {
    dir: PathBuf,
}

impl Fixture {
    fn new() -> Self {
        Self {
            dir: unique_dir(),
        }
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

#[test]
fn missing_dir_returns_none() {
    let dir = unique_path();
    assert_eq!(subject::read_snapshot(&dir), Ok(None));
}

#[test]
fn missing_snapshot_file_returns_none() {
    let fixture = Fixture::new();
    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(None));
}

#[test]
fn empty_snapshot_returns_empty_string() {
    let fixture = Fixture::new();
    std::fs::write(fixture.dir.join("snapshot.txt"), "").expect("write empty snapshot");

    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(Some(String::new())));
}

#[test]
fn preserves_whitespace_newline_and_unicode() {
    let fixture = Fixture::new();
    let content = "  \n\t\u{00e9}\u{00fc}\u{00df}\u{1f600}\n";
    std::fs::write(fixture.dir.join("snapshot.txt"), content).expect("write snapshot");

    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(Some(content.to_string())));
}

#[test]
fn preserves_bom() {
    let fixture = Fixture::new();
    let content = "\u{feff}hello";
    std::fs::write(fixture.dir.join("snapshot.txt"), content).expect("write snapshot");

    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(Some(content.to_string())));
}

#[test]
fn preserves_embedded_nul() {
    let fixture = Fixture::new();
    let content = "a\0b";
    std::fs::write(fixture.dir.join("snapshot.txt"), content).expect("write snapshot");

    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(Some(content.to_string())));
}

#[test]
fn invalid_utf8_returns_invalid_utf8() {
    let fixture = Fixture::new();
    std::fs::write(fixture.dir.join("snapshot.txt"), &[0xff, 0xfe, 0x00]).expect("write invalid utf-8");

    assert_eq!(subject::read_snapshot(&fixture.dir), Err(subject::LoadError::InvalidUtf8));
}

#[test]
fn directory_named_snapshot_returns_io() {
    let fixture = Fixture::new();
    std::fs::create_dir(fixture.dir.join("snapshot.txt")).expect("create snapshot directory");

    assert_eq!(subject::read_snapshot(&fixture.dir), Err(subject::LoadError::Io));
}

#[test]
fn unrelated_files_remain_untouched() {
    let fixture = Fixture::new();
    let unrelated = fixture.dir.join("unrelated.txt");
    std::fs::write(&unrelated, "keep me").expect("write unrelated file");
    std::fs::write(fixture.dir.join("snapshot.txt"), "snapshot").expect("write snapshot");

    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(Some("snapshot".to_string())));
    assert_eq!(std::fs::read_to_string(&unrelated).expect("read unrelated file"), "keep me");
}

#[test]
fn snapshot_file_is_not_deleted_after_reading() {
    let fixture = Fixture::new();
    let snapshot = fixture.dir.join("snapshot.txt");
    let content = "persisted";
    std::fs::write(&snapshot, content).expect("write snapshot");

    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(Some(content.to_string())));

    assert!(snapshot.exists(), "snapshot.txt must still exist after reading");
    assert_eq!(
        std::fs::read_to_string(&snapshot).expect("read snapshot after reading"),
        content
    );
}

#[test]
fn fixture_directory_is_not_deleted_after_reading() {
    let fixture = Fixture::new();
    let snapshot = fixture.dir.join("snapshot.txt");
    std::fs::write(&snapshot, "persisted").expect("write snapshot");

    assert_eq!(subject::read_snapshot(&fixture.dir), Ok(Some("persisted".to_string())));

    assert!(fixture.dir.exists(), "fixture directory must still exist after reading");
    assert!(snapshot.exists(), "snapshot.txt must still exist after reading");
}
