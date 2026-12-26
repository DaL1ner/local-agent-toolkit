# Node.js test runner and assertions

- Use `import { test } from 'node:test'` and `import assert from 'node:assert/strict'` for Node ESM if the task does not specify another compatible convention. Import the subject from the supplied exact path. Do not add packages.
- Use `assert.equal` for exact primitive or identity comparisons and `assert.deepEqual` for structured values.
- For an async rejection, use `await assert.rejects(() => subject(...), /message/)` when the contract specifies a message, or `await assert.rejects(() => subject(...), actual => actual === expectedError)` when the original error must propagate. Create the expected Error once and have the mock throw that object. Never use `assert.match(/regex/)` as an argument to `assert.rejects`; `assert.match` requires a string and a regex.
- If exact argument lists matter, use mock `(...args)` and record `args` in one ordered call log, not a fixed-arity wrapper that discards extra arguments.
- Return complete runnable tests, no Markdown fences if raw code is requested. Check imports, awaits and assertion signatures before returning.
