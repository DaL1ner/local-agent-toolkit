#[path = "subject.rs"]
mod subject;

use subject::{publish, PublishError, Store};

#[derive(Debug, PartialEq, Eq)]
enum Call {
    Head(String),
    Append(String, u32, String),
}

struct FakeStore {
    head_result: Result<Option<u32>, PublishError>,
    append_result: Result<(), PublishError>,
    calls: Vec<Call>,
}

impl Store for FakeStore {
    fn head(&mut self, key: &str) -> Result<Option<u32>, PublishError> {
        self.calls.push(Call::Head(key.to_string()));
        self.head_result.clone()
    }

    fn append(
        &mut self,
        key: &str,
        revision: u32,
        payload: &str,
    ) -> Result<(), PublishError> {
        self.calls.push(Call::Append(
            key.to_string(),
            revision,
            payload.to_string(),
        ));
        self.append_result.clone()
    }
}

#[test]
fn head_error_returns_exact_error_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Err(PublishError::Store("head failed".to_string())),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(0), "payload");

    assert_eq!(
        result,
        Err(PublishError::Store("head failed".to_string()))
    );
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn head_error_conflict_returns_exact_error_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Err(PublishError::Conflict),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn head_error_exhausted_returns_exact_error_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Err(PublishError::Exhausted),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(1), "payload");

    assert_eq!(result, Err(PublishError::Exhausted));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn mismatch_none_vs_some_zero_returns_conflict_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Ok(Some(0)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn mismatch_some_zero_vs_none_returns_conflict_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Ok(None),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(0), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn mismatch_some_five_vs_some_three_returns_conflict_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Ok(Some(5)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(3), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn mismatch_some_five_vs_none_returns_conflict_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Ok(Some(5)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn mismatch_none_vs_some_one_returns_conflict_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Ok(None),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(1), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn mismatch_some_zero_vs_some_one_returns_conflict_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Ok(Some(0)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(1), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn mismatch_has_priority_over_exhausted() {
    let mut store = FakeStore {
        head_result: Ok(Some(u32::MAX)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(u32::MAX - 1), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn none_expected_success_uses_revision_one() {
    let mut store = FakeStore {
        head_result: Ok(None),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "payload");

    assert_eq!(result, Ok(1));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 1, "payload".to_string())
        ]
    );
}

#[test]
fn some_zero_expected_success_uses_revision_one() {
    let mut store = FakeStore {
        head_result: Ok(Some(0)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(0), "payload");

    assert_eq!(result, Ok(1));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 1, "payload".to_string())
        ]
    );
}

#[test]
fn some_n_expected_success_uses_revision_n_plus_one() {
    let mut store = FakeStore {
        head_result: Ok(Some(42)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(42), "payload");

    assert_eq!(result, Ok(43));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 43, "payload".to_string())
        ]
    );
}

#[test]
fn current_u32_max_returns_exhausted_and_does_not_append() {
    let mut store = FakeStore {
        head_result: Ok(Some(u32::MAX)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(u32::MAX), "payload");

    assert_eq!(result, Err(PublishError::Exhausted));
    assert_eq!(
        store.calls,
        vec![Call::Head("key".to_string())]
    );
}

#[test]
fn append_error_returns_exact_error_and_does_not_retry() {
    let mut store = FakeStore {
        head_result: Ok(Some(7)),
        append_result: Err(PublishError::Store("append failed".to_string())),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(7), "payload");

    assert_eq!(
        result,
        Err(PublishError::Store("append failed".to_string()))
    );
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 8, "payload".to_string())
        ]
    );
}

#[test]
fn append_error_conflict_returns_exact_error_and_does_not_retry() {
    let mut store = FakeStore {
        head_result: Ok(Some(7)),
        append_result: Err(PublishError::Conflict),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(7), "payload");

    assert_eq!(result, Err(PublishError::Conflict));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 8, "payload".to_string())
        ]
    );
}

#[test]
fn append_error_exhausted_returns_exact_error_and_does_not_retry() {
    let mut store = FakeStore {
        head_result: Ok(Some(7)),
        append_result: Err(PublishError::Exhausted),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", Some(7), "payload");

    assert_eq!(result, Err(PublishError::Exhausted));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 8, "payload".to_string())
        ]
    );
}

#[test]
fn empty_payload_is_appended_exactly() {
    let mut store = FakeStore {
        head_result: Ok(None),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "key", None, "");

    assert_eq!(result, Ok(1));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 1, "".to_string())
        ]
    );
}

#[test]
fn unicode_payload_is_appended_exactly() {
    let mut store = FakeStore {
        head_result: Ok(Some(3)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let payload = "héllo wörld 🚀";
    let result = publish(&mut store, "key", Some(3), payload);

    assert_eq!(result, Ok(4));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("key".to_string()),
            Call::Append("key".to_string(), 4, payload.to_string())
        ]
    );
}

#[test]
fn original_key_is_used_for_head_and_append() {
    let mut store = FakeStore {
        head_result: Ok(Some(10)),
        append_result: Ok(()),
        calls: Vec::new(),
    };

    let result = publish(&mut store, "original-key", Some(10), "payload");

    assert_eq!(result, Ok(11));
    assert_eq!(
        store.calls,
        vec![
            Call::Head("original-key".to_string()),
            Call::Append("original-key".to_string(), 11, "payload".to_string())
        ]
    );
}
