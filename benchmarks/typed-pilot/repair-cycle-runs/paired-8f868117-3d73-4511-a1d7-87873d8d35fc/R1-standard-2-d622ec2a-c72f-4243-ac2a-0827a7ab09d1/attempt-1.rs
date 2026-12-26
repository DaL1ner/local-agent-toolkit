#[path = "subject.rs"]
mod subject;

use subject::{next_revision, RevisionError};

#[test]
fn new_artifact_with_no_expected_revision_returns_one() {
    assert_eq!(next_revision(None, None), Ok(1));
}

#[test]
fn existing_zero_revision_with_matching_expected_returns_one() {
    assert_eq!(next_revision(Some(0), Some(0)), Ok(1));
}

#[test]
fn existing_revision_is_incremented_exactly_once() {
    assert_eq!(next_revision(Some(1), Some(1)), Ok(2));
    assert_eq!(next_revision(Some(42), Some(42)), Ok(43));
}

#[test]
fn matching_revision_just_below_max_returns_max() {
    assert_eq!(
        next_revision(Some(u32::MAX - 1), Some(u32::MAX - 1)),
        Ok(u32::MAX)
    );
}

#[test]
fn matching_max_revision_returns_exhausted() {
    assert_eq!(
        next_revision(Some(u32::MAX), Some(u32::MAX)),
        Err(RevisionError::Exhausted)
    );
}

#[test]
fn none_current_with_some_expected_is_conflict() {
    assert_eq!(next_revision(None, Some(0)), Err(RevisionError::Conflict));
    assert_eq!(next_revision(None, Some(1)), Err(RevisionError::Conflict));
    assert_eq!(
        next_revision(None, Some(u32::MAX)),
        Err(RevisionError::Conflict)
    );
}

#[test]
fn some_current_with_none_expected_is_conflict() {
    assert_eq!(next_revision(Some(0), None), Err(RevisionError::Conflict));
    assert_eq!(next_revision(Some(1), None), Err(RevisionError::Conflict));
    assert_eq!(
        next_revision(Some(u32::MAX), None),
        Err(RevisionError::Conflict)
    );
}

#[test]
fn mismatched_some_revisions_are_conflict() {
    assert_eq!(next_revision(Some(0), Some(1)), Err(RevisionError::Conflict));
    assert_eq!(next_revision(Some(1), Some(0)), Err(RevisionError::Conflict));
    assert_eq!(
        next_revision(Some(u32::MAX - 1), Some(u32::MAX)),
        Err(RevisionError::Conflict)
    );
    assert_eq!(
        next_revision(Some(u32::MAX), Some(u32::MAX - 1)),
        Err(RevisionError::Conflict)
    );
}

#[test]
fn revision_errors_are_comparable() {
    assert_eq!(RevisionError::Conflict, RevisionError::Conflict);
    assert_eq!(RevisionError::Exhausted, RevisionError::Exhausted);
    assert_ne!(RevisionError::Conflict, RevisionError::Exhausted);
}
