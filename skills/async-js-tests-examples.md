# Asynchronous JavaScript / TypeScript behavior

- Test the promised result AND the required ordering of async operations. A call log alone does not establish that an operation was awaited.
- For a required await, keep a pending promise under the test's control. Start the subject without awaiting it; observe whether its returned promise settles while the mock operation is pending. Allow existing microtasks to run (in Node use `setImmediate` from `node:timers/promises` rather than arbitrary sleeps). Assert the operation has started, the subject is still pending, release the gate in `finally`, then await and assert its final result.
- If ordering requires a completed read before a write, record read completion as well as invocation. Test forbidden writes after a rejected read or existing value.
- For rejected promises, assert the stated rejection behavior, including the same Error instance if the contract requires propagation. Attach rejection handlers promptly; do not create unhandled rejections or unresolved gates.
- Use independent mocks per test. Do not change production code, use live services or introduce arbitrary timing thresholds.

## Patterns (adapt to the supplied subject and its actual dependencies)

```js
import { setImmediate } from 'node:timers/promises';
function gate() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
```

To prove the subject waits for a required dependency, inject a mock returning pending.promise:

```js
const pending = gate();
const operation = subject(/* inject mock returning pending.promise */);
let settled = false;
operation.then(() => { settled = true; }, () => { settled = true; });
try {
  await setImmediate();
  // Also assert the exact dependency call(s) occurred by this point.
  assert.equal(settled, false);
} finally {
  pending.resolve(undefined); // resolve with the contract's expected value
}
assert.equal(await operation, expectedValue);
```

The pending assertion MUST occur before releasing the gate. Use the actual required result in the final assertion. Do not rely on a single microtask tick or the order of call invocation alone.

For a deliberately delayed rejection, attach the assertion immediately, before yielding or rejecting:

```js
const expectedError = new Error('failure');
const pending = gate();
const operation = subject(/* inject mock returning pending.promise */);
const check = assert.rejects(operation, actual => actual === expectedError);
check.catch(() => {}); // avoid an unhandled rejection while the test yields
pending.reject(expectedError);
await check; // must await the original assertion; a mismatch fails the test
```
