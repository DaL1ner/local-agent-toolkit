#[path = "subject.rs"]
mod subject;

use subject::{next_revision, RevisionError};

#[test]
fn new_artifact() {
    assert_eq!(next_revision(None, None), Ok(1));
}

#[test]
fn increments() {
    assert_eq!(next_revision(Some(4), Some(4)), Ok(5));
}

#[test]
fn zero_is_revision() {
    assert_eq!(next_revision(Some(0), Some(0)), Ok(1));
}

#[test]
fn conflicts() {
    for (a, b) in [
        (Some(2), Some(1)),
        (None, Some(0)),
        (Some(0), None),
        (Some(u32::MAX), Some(1)),
    ] {
        assert_eq!(next_revision(a, b), Err(RevisionError::Conflict));
    }
}

#[test]
fn bounds() {
    assert_eq!(
        next_revision(Some(u32::MAX), Some(u32::MAX)),
        Err(RevisionError::Exhausted)
    );
    assert_eq!(
        next_revision(Some(u32::MAX - 1), Some(u32::MAX - 1)),
        Ok(u32::MAX)
    );
}
