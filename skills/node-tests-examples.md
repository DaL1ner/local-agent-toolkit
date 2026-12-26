# Node.js test runner and assertions

- Use `import { test } from 'node:test'` and `import assert from 'node:assert/strict'` for Node ESM if the task does not specify another compatible convention. Import the subject from the supplied exact path. Do not add packages.
- Use `assert.equal` for exact primitive or identity comparisons and `assert.deepEqual` for structured values.
- For an async rejection, use `await assert.rejects(() => subject(...), /message/)` when the contract specifies a message, or `await assert.rejects(() => subject(...), actual => actual === expectedError)` when the original error must propagate. Create the expected Error once and have the mock throw that object. Never use `assert.match(/regex/)` as an argument to `assert.rejects`; `assert.match` requires a string and a regex.
- If exact argument lists matter, use mock `(...args)` and record `args` in one ordered call log, not a fixed-arity wrapper that discards extra arguments.
- Return complete runnable tests, no Markdown fences if raw code is requested. Check imports, awaits and assertion signatures before returning.

## Patterns (adapt to the supplied subject; never test these helpers themselves)

Record all arguments, including extras, in one ordered log:

```js
function recordingMock(name, fn, log) {
  return async (...args) => {
    log.push([name, ...args]);
    return fn(...args);
  };
}
const log = [];
const op = recordingMock('op', async () => 42, log);
// Pass op to the subject as the appropriate dependency, then run the subject.
assert.deepEqual(log, [['op', 'id']]); // adapt the expected calls to the contract
```

Propagate the very same error object, when required by the contract:

```js
const expectedError = new Error('failure');
const failingMock = async () => { throw expectedError; };
// Inject failingMock into the actual subject.
await assert.rejects(() => subject(/* dependencies */),
  actual => actual === expectedError);
```
