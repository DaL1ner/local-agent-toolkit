# Asynchronous JavaScript / TypeScript behavior

- Test the promised result AND the required ordering of async operations. A call log alone does not establish that an operation was awaited.
- For a required await, keep a pending promise under the test's control. Start the subject without awaiting it; observe whether its returned promise settles while the mock operation is pending. Allow existing microtasks to run (in Node use `setImmediate` from `node:timers/promises` rather than arbitrary sleeps). Assert the operation has started, the subject is still pending, release the gate in `finally`, then await and assert its final result.
- If ordering requires a completed read before a write, record read completion as well as invocation. Test forbidden writes after a rejected read or existing value.
- For rejected promises, assert the stated rejection behavior, including the same Error instance if the contract requires propagation. Attach rejection handlers promptly; do not create unhandled rejections or unresolved gates.
- Use independent mocks per test. Do not change production code, use live services or introduce arbitrary timing thresholds.
