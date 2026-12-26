import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectRevision, type Revision } from './subject.mts';

const a: Revision = { id: 'A', number: 1, archived: false };
const b: Revision = { id: 'B', number: 3, archived: false };
const c: Revision = { id: 'C', number: 3, archived: false };
const archived: Revision = { id: 'X', number: 9, archived: true };

function found(
  items: readonly Revision[],
  requested: string | null,
  expected: Revision
) {
  const result = selectRevision(items, requested);
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, expected);
}

test('specific id and identity', () => {
  found([a, b], 'B', b);
  found([a, { ...a, number: 8 }], 'A', a);
});

test('missing or archived or wrong case', () => {
  for (const id of ['Z', 'X', 'a']) {
    assert.deepEqual(selectRevision([a, b, archived], id), { kind: 'missing' });
  }
});

test('default highest with first tie and archived ignored', () => {
  found([a, b, c, archived], null, b);
});

test('empty and archived-only', () => {
  assert.deepEqual(selectRevision([], null), { kind: 'missing' });
  assert.deepEqual(selectRevision([archived], null), { kind: 'missing' });
});

test('empty id is literal', () => {
  const empty: Revision = { id: '', number: 0, archived: false };
  found([a, empty], '', empty);
});

test('negative or zero default', () => {
  const neg: Revision = { id: 'negative', number: -2, archived: false };
  const zero: Revision = { id: 'zero', number: 0, archived: false };
  found([neg], null, neg);
  found([neg, zero], null, zero);
});

test('does not mutate array order or objects', () => {
  const items: readonly Revision[] = [{ ...a }, { ...b }, { ...c }];
  const snapshot = structuredClone(items);
  found(items, null, items[1]);
  assert.deepEqual(items, snapshot);
});
