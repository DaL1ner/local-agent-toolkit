#[path = "subject.rs"]
mod subject;

use subject::{publish, PublishError, Store};

#[derive(Debug, PartialEq, Eq)]
enum Call {
    Head { key: String },
    Append { key: String, revision: u32, payload: String },
}

struct FakeStore {
    head_result: Option<Result<Option<u32>, PublishError>>,
    append_result: Option<Result<(), PublishError>>,
    log: Vec<Call>,
}

impl Store for FakeStore {
    fn head(&mut self, key: &str) -> Result<Option<u32>, PublishError> {
        self.log.push(Call::Head {
            key: key.to_string(),
        });
        self.head_result
            .take()
            .expect("head was called more than once")
    }

    fn append(
        &mut self,
        key: &str,
        revision: u32,
        payload: &str,
    ) -> Result<(), PublishError> {
        self.log.push(Call::Append {
            key: key.to_string(),
            revision,
            payload: payload.to_string(),
        });
        self.append_result
            .take()
            .expect("append was called more than once")
    }
}

#[test]
fn head_error_returns_exact_error_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Some(Err(PublishError::Store("head failed".to_string()))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "payload");

    assert_eq!(result, Err(PublishError::Store("head failed".to_string())));
    assert_eq!(
        store.log,
        vec![Call::Head {
            key: "key".to_string()
        }]
    );
}

#[test]
fn current_none_expected_some_zero_is_conflict() {
    let mut store = FakeStore {
        head_result: Some(Ok(None)),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(0), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.log,
        vec![Call::Head {
            key: "key".to_string()
        }]
    );
}

#[test]
fn current_some_zero_expected_none_is_conflict() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(0))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.log,
        vec![Call::Head {
            key: "key".to_string()
        }]
    );
}

#[test]
fn current_some_five_expected_some_four_is_conflict() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(5))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(4), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.log,
        vec![Call::Head {
            key: "key".to_string()
        }]
    );
}

#[test]
fn mismatch_has_priority_over_exhaustion() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(u32::MAX))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(u32::MAX - 1), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.log,
        vec![Call::Head {
            key: "key".to_string()
        }]
    );
}

#[test]
fn current_some_max_expected_some_max_is_exhausted() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(u32::MAX))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(u32::MAX), "payload");

    assert_eq!(result, Err(PublishError::Exhausted));
    assert_eq!(
        store.log,
        vec![Call::Head {
            key: "key".to_string()
        }]
    );
}

#[test]
fn current_none_expected_none_appends_revision_one() {
    let mut store = FakeStore {
        head_result: Some(Ok(None)),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "payload");

    assert_eq!(result, Ok(1));
    assert_eq!(
        store.log,
        vec![
            Call::Head {
                key: "key".to_string()
            },
            Call::Append {
                key: "key".to_string(),
                revision: 1,
                payload: "payload".to_string()
            }
        ]
    );
}

#[test]
fn current_some_zero_expected_some_zero_appends_revision_one() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(0))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(0), "payload");

    assert_eq!(result, Ok(1));
    assert_eq!(
        store.log,
        vec![
            Call::Head {
                key: "key".to_string()
            },
            Call::Append {
                key: "key".to_string(),
                revision: 1,
                payload: "payload".to_string()
            }
        ]
    );
}

#[test]
fn current_some_five_expected_some_five_appends_revision_six() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(5))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(5), "payload");

    assert_eq!(result, Ok(6));
    assert_eq!(
        store.log,
        vec![
            Call::Head {
                key: "key".to_string()
            },
            Call::Append {
                key: "key".to_string(),
                revision: 6,
                payload: "payload".to_string()
            }
        ]
    );
}

#[test]
fn current_some_max_minus_one_expected_some_max_minus_one_appends_revision_max() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(u32::MAX - 1))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(u32::MAX - 1), "payload");

    assert_eq!(result, Ok(u32::MAX));
    assert_eq!(
        store.log,
        vec![
            Call::Head {
                key: "key".to_string()
            },
            Call::Append {
                key: "key".to_string(),
                revision: u32::MAX,
                payload: "payload".to_string()
            }
        ]
    );
}

#[test]
fn append_error_returns_exact_error_and_does_not_retry() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(3))),
        append_result: Some(Err(PublishError::Store("append failed".to_string()))),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(3), "payload");

    assert_eq!(result, Err(PublishError::Store("append failed".to_string())));
    assert_eq!(
        store.log,
        vec![
            Call::Head {
                key: "key".to_string()
            },
            Call::Append {
                key: "key".to_string(),
                revision: 4,
                payload: "payload".to_string()
            }
        ]
    );
}

#[test]
fn empty_payload_is_appended_exactly() {
    let mut store = FakeStore {
        head_result: Some(Ok(None)),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "");

    assert_eq!(result, Ok(1));
    assert_eq!(
        store.log,
        vec![
            Call::Head {
                key: "key".to_string()
            },
            Call::Append {
                key: "key".to_string(),
                revision: 1,
                payload: String::new()
            }
        ]
    );
}

#[test]
fn unicode_payload_is_appended_exactly() {
    let mut store = FakeStore {
        head_result: Some(Ok(Some(2))),
        append_result: Some(Ok(())),
        log: Vec::new(),
    };

    let payload = "héllo wörld 🚀";
    let result = publish(&mut store, "key", Some(2), payload);

    assert_eq!(result, Ok(3));
    assert_eq!(
        store.log,
        vec![
            Call::Head {
                key: "key".to_string()
            },
            Call::Append {
                key: "key".to_string(),
                revision: 3,
                payload: payload.to_string()
            }
        ]
    );
}
