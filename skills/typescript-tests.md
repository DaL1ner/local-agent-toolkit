# Strict TypeScript tests with Node.js

- Use the exact ESM import paths, including extensions, and the given Node.js test runner. Use import type for type-only imports. Do not invent exported types, dependencies or API.
- Preserve strict checking: no any, ts-ignore, ts-nocheck, non-null assertions or unsafe casts to silence the compiler. Fixtures must obey the declared types unless the contract explicitly specifies invalid runtime inputs.
- For discriminated unions, check the tag then narrow before accessing variant-specific fields. Use assert.equal for primitives and identity, assert.deepEqual for structure. Example:

```ts
const result = operation(input);
assert.equal(result.kind, 'ok');
if (result.kind !== 'ok') assert.fail('expected success');
assert.equal(result.value, expectedObject);
```

- When testing no mutation, save a structural snapshot before invoking the subject, and check the input after the invocation. Test identity independently from deep equality. Include empty, zero, duplicates and equal-priority cases if the contract permits them.
- Return complete runnable TypeScript only. No file, network or process operations, no sleeps. Check type imports, union narrowing and exact assertion signatures before returning.
