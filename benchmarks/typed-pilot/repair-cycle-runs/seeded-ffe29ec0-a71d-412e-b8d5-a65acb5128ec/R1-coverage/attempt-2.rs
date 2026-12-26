#[path = "subject.rs"]
mod subject;

use subject::{next_revision, RevisionError};

#[test]
fn new_artifact() {
    assert_eq!(next_revision(None, None), Ok(1));
}

#[test]
fn expected_revision_must_match_current() {
    assert_eq!(next_revision(Some(0), None), Err(RevisionError::Conflict));
    assert_eq!(next_revision(None, Some(0)), Err(RevisionError::Conflict));
    assert_eq!(next_revision(Some(1), Some(2)), Err(RevisionError::Conflict));
    assert_eq!(next_revision(Some(u32::MAX), Some(u32::MAX - 1)), Err(RevisionError::Conflict));
}

#[test]
fn revision_is_incremented_exactly_once() {
    assert_eq!(next_revision(Some(0), Some(0)), Ok(1));
    assert_eq!(next_revision(Some(1), Some(1)), Ok(2));
    assert_eq!(next_revision(Some(5), Some(5)), Ok(6));
    assert_eq!(next_revision(Some(u32::MAX - 1), Some(u32::MAX - 1)), Ok(u32::MAX));
}

#[test]
fn overflow_returns_exhausted() {
    assert_eq!(next_revision(Some(u32::MAX), Some(u32::MAX)), Err(RevisionError::Exhausted));
}
