# Rust focused tests

- Follow the existing crate's test and import conventions. Use the actual public API or supplied module scope; do not invent constructors, feature flags, traits or external dependencies.
- Give each test an explicit expected value or Result variant. Use `assert_eq!`, `matches!` and explicit checks of relevant error fields; avoid an unconditional `is_ok()` if the contract specifies content.
- Exercise required boundary and failure cases, ownership and mutation invariants. Isolate temporary fixtures and avoid global state, real services and sleep-based assertions.
- For async Rust, use the existing crate's runtime and test conventions only if provided; otherwise state what is missing rather than inventing a dependency.
- Return only the test code requested. Do not modify the implementation or suppress warnings to pass tests.
