#[path = "subject.rs"]
mod subject;

use subject::{next_revision, RevisionError};

#[test]
fn new_artifact_returns_one() {
    assert_eq!(next_revision(None, None), Ok(1));
}

#[test]
fn none_current_with_some_zero_expected_conflicts() {
    assert_eq!(next_revision(None, Some(0)), Err(RevisionError::Conflict));
}

#[test]
fn none_current_with_some_one_expected_conflicts() {
    assert_eq!(next_revision(None, Some(1)), Err(RevisionError::Conflict));
}

#[test]
fn none_current_with_some_max_expected_conflicts() {
    assert_eq!(next_revision(None, Some(u32::MAX)), Err(RevisionError::Conflict));
}

#[test]
fn some_zero_current_with_none_expected_conflicts() {
    assert_eq!(next_revision(Some(0), None), Err(RevisionError::Conflict));
}

#[test]
fn some_one_current_with_none_expected_conflicts() {
    assert_eq!(next_revision(Some(1), None), Err(RevisionError::Conflict));
}

#[test]
fn some_max_current_with_none_expected_conflicts() {
    assert_eq!(next_revision(Some(u32::MAX), None), Err(RevisionError::Conflict));
}

#[test]
fn some_zero_expected_zero_returns_one() {
    assert_eq!(next_revision(Some(0), Some(0)), Ok(1));
}

#[test]
fn some_one_expected_one_returns_two() {
    assert_eq!(next_revision(Some(1), Some(1)), Ok(2));
}

#[test]
fn some_two_expected_two_returns_three() {
    assert_eq!(next_revision(Some(2), Some(2)), Ok(3));
}

#[test]
fn some_42_expected_42_returns_43() {
    assert_eq!(next_revision(Some(42), Some(42)), Ok(43));
}

#[test]
fn some_zero_expected_one_conflicts() {
    assert_eq!(next_revision(Some(0), Some(1)), Err(RevisionError::Conflict));
}

#[test]
fn some_one_expected_zero_conflicts() {
    assert_eq!(next_revision(Some(1), Some(0)), Err(RevisionError::Conflict));
}

#[test]
fn some_one_expected_two_conflicts() {
    assert_eq!(next_revision(Some(1), Some(2)), Err(RevisionError::Conflict));
}

#[test]
fn some_max_minus_one_expected_max_conflicts() {
    assert_eq!(
        next_revision(Some(u32::MAX - 1), Some(u32::MAX)),
        Err(RevisionError::Conflict)
    );
}

#[test]
fn some_max_expected_max_minus_one_conflicts() {
    assert_eq!(
        next_revision(Some(u32::MAX), Some(u32::MAX - 1)),
        Err(RevisionError::Conflict)
    );
}

#[test]
fn some_max_expected_max_returns_exhausted() {
    assert_eq!(
        next_revision(Some(u32::MAX), Some(u32::MAX)),
        Err(RevisionError::Exhausted)
    );
}

#[test]
fn some_max_minus_one_expected_max_minus_one_returns_max() {
    assert_eq!(
        next_revision(Some(u32::MAX - 1), Some(u32::MAX - 1)),
        Ok(u32::MAX)
    );
}
