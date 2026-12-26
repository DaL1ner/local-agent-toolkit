# Rust tests with concrete examples

- Use the exact module path and signatures from the task. For rustc --test, write #[test] functions and use the standard library only. No Cargo dependencies or new API.
- Assert exact Result variants and values, including error precedence, checked arithmetic and boundary conditions. Do not use only is_ok/is_err if the contract specifies a value or variant.
- Compare borrowed values where appropriate; do not require Clone, Copy or Debug unless the API exposes it. No unsafe, filesystem, process, network or sleep in these tests.
- Return the complete test source only. Before answering verify imports, bound types, ownership and syntax mentally.

Examples (adapt to the supplied API, not test these examples):

```rust
assert_eq!(parse_port("80"), Ok(80));
assert!(matches!(parse_port("bad"), Err(ParseError::Invalid)));
assert_eq!(parse_port("65536"), Err(ParseError::OutOfRange));
```

A value expectation must be derived from the contract, not calculated by reproducing the subject algorithm.
