#[path = "subject.rs"]
mod subject;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

static FIXTURE_COUNTER: AtomicU64 = AtomicU64::new(0);

struct Fixture {
    path: PathBuf,
}

impl Fixture {
    fn new() -> Self {
        let id = FIXTURE_COUNTER.fetch_add(1, Ordering::SeqCst);
        let path = std::env::temp_dir().join(format!("read_snapshot_fixture_{}", id));
        fs::create_dir_all(&path).expect("create fixture directory");
        Self { path }
    }

    fn snapshot(&self) -> PathBuf {
        self.path.join("snapshot.txt")
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn write_bytes(path: &Path, bytes: &[u8]) {
    fs::write(path, bytes).expect("write fixture file");
}

fn read_bytes(path: &Path) -> Vec<u8> {
    fs::read(path).expect("read fixture file");
}

#[test]
fn missing_dir_returns_none() {
    let fixture = Fixture::new();
    let missing = fixture.path.join("does_not_exist");
    assert_eq!(subject::read_snapshot(&missing), Ok(None));
}

#[test]
fn existing_dir_without_snapshot_returns_none() {
    let fixture = Fixture::new();
    write_bytes(&fixture.path.join("other.txt"), b"unrelated");
    assert_eq!(subject::read_snapshot(&fixture.path), Ok(None));
}

#[test]
fn empty_snapshot_returns_empty_string() {
    let fixture = Fixture::new();
    write_bytes(&fixture.snapshot(), b"");
    assert_eq!(subject::read_snapshot(&fixture.path), Ok(Some(String::new())));
}

#[test]
fn whitespace_newlines_are_preserved() {
    let fixture = Fixture::new();
    write_bytes(&fixture.snapshot(), b"  \n\t\r\n  ");
    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Ok(Some("  \n\t\r\n  ".to_string()))
    );
}

#[test]
fn embedded_nul_is_preserved() {
    let fixture = Fixture::new();
    write_bytes(&fixture.snapshot(), b"a\0b");
    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Ok(Some("a\0b".to_string()))
    );
}

#[test]
fn bom_is_preserved() {
    let fixture = Fixture::new();
    write_bytes(&fixture.snapshot(), b"\xef\xbb\xbfhello");
    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Ok(Some("\u{feff}hello".to_string()))
    );
}

#[test]
fn unicode_is_preserved() {
    let fixture = Fixture::new();
    write_bytes(&fixture.snapshot(), "héllo\n😀".as_bytes());
    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Ok(Some("héllo\n😀".to_string()))
    );
}

#[test]
fn invalid_utf8_returns_invalid_utf8_error() {
    let fixture = Fixture::new();
    write_bytes(&fixture.snapshot(), b"\xff\xfe");
    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Err(subject::LoadError::InvalidUtf8)
    );
}

#[test]
fn directory_named_snapshot_returns_io_error() {
    let fixture = Fixture::new();
    fs::create_dir(&fixture.snapshot()).expect("create snapshot directory");
    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Err(subject::LoadError::Io)
    );
}

#[test]
fn unrelated_files_remain_untouched() {
    let fixture = Fixture::new();
    let unrelated = fixture.path.join("unrelated.txt");
    write_bytes(&unrelated, b"keep me");
    write_bytes(&fixture.snapshot(), b"snapshot");

    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Ok(Some("snapshot".to_string()))
    );

    assert_eq!(read_bytes(&unrelated), b"keep me");
    assert_eq!(read_bytes(&fixture.snapshot()), b"snapshot");
}

#[test]
fn invalid_utf8_file_is_not_altered() {
    let fixture = Fixture::new();
    write_bytes(&fixture.snapshot(), b"\xff\xfe");

    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Err(subject::LoadError::InvalidUtf8)
    );

    assert_eq!(read_bytes(&fixture.snapshot()), b"\xff\xfe");
}

#[test]
fn directory_named_snapshot_is_not_altered() {
    let fixture = Fixture::new();
    fs::create_dir(&fixture.snapshot()).expect("create snapshot directory");
    let inner = fixture.snapshot().join("inner.txt");
    write_bytes(&inner, b"inner");

    assert_eq!(
        subject::read_snapshot(&fixture.path),
        Err(subject::LoadError::Io)
    );

    assert_eq!(read_bytes(&inner), b"inner");
}

#[test]
fn missing_snapshot_is_not_created() {
    let fixture = Fixture::new();
    assert_eq!(subject::read_snapshot(&fixture.path), Ok(None));
    assert!(!fixture.snapshot().exists());
}
