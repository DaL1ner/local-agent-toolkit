#[path = "subject.rs"] mod subject;
use subject::next_revision;
#[test] fn new_artifact() { assert_eq!(next_revision(None,None), Ok(1)); }
