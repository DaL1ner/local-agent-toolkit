# Deterministic strict TypeScript asynchronous tests
- Use typed deferred promises: create {promise, resolve, reject} using a Promise<T> constructor. Use separate ordered argument records and explicitly resolve each pending operation; do not rely on sleeps or wall-clock timing.
- Observe call order, exact argument lists, last-operation settlement, and cleanup. Resolve all deferreds in finally if an assertion fails, and attach handlers to promises likely to reject before intentionally rejecting them.
- Compare the original rejection by identity with assert.rejects(promise, actual => actual === expected). Capture all arguments with a typed rest parameter (e.g. unknown[]) if exact arity is specified.
- For generic APIs test primitive and object identity, and boundary values from the actual contract; no any, unsafe casts or suppression. Return only complete test source.
