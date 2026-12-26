import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectRevision, type Revision } from './subject.mts';

function snapshot(items: readonly Revision[]): readonly Revision[] {
  return items.map((item) => ({
    id: item.id,
    number: item.number,
    archived: item.archived,
  }));
}

test('selectRevision returns the first non-archived exact id match for a string request', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: true },
    { id: 'a', number: 2, archived: false },
    { id: 'a', number: 3, archived: false },
  ];

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[1]);
});

test('selectRevision supports empty string id matching', () => {
  const items: readonly Revision[] = [
    { id: '', number: 0, archived: false },
    { id: 'a', number: 1, archived: false },
  ];

  const result = selectRevision(items, '');

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[0]);
});

test('selectRevision is case-sensitive for string requests', () => {
  const items: readonly Revision[] = [
    { id: 'A', number: 1, archived: false },
  ];

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'missing');
});

test('selectRevision skips archived revisions for string requests', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: true },
    { id: 'a', number: 2, archived: true },
    { id: 'a', number: 3, archived: false },
  ];

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[2]);
});

test('selectRevision returns missing when no non-archived revision matches', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: true },
    { id: 'b', number: 2, archived: false },
  ];

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'missing');
});

test('selectRevision returns missing for an unknown string request', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: false },
  ];

  const result = selectRevision(items, 'b');

  assert.equal(result.kind, 'missing');
});

test('selectRevision chooses the largest non-archived number when requested is null', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: -5, archived: false },
    { id: 'b', number: 0, archived: false },
    { id: 'c', number: -1, archived: false },
    { id: 'd', number: 10, archived: true },
  ];

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[1]);
});

test('selectRevision chooses the largest negative number when all non-archived numbers are negative', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: -10, archived: false },
    { id: 'b', number: -1, archived: false },
    { id: 'c', number: -5, archived: false },
  ];

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[1]);
});

test('selectRevision chooses zero over negative numbers when requested is null', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: -1, archived: false },
    { id: 'b', number: 0, archived: false },
    { id: 'c', number: -2, archived: false },
  ];

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[1]);
});

test('selectRevision chooses the earliest revision on number ties', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 5, archived: false },
    { id: 'b', number: 5, archived: false },
    { id: 'c', number: 5, archived: false },
  ];

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[0]);
});

test('selectRevision ignores archived revisions when choosing the largest number', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 100, archived: true },
    { id: 'b', number: 10, archived: false },
    { id: 'c', number: 20, archived: true },
    { id: 'd', number: 5, archived: false },
  ];

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[1]);
});

test('selectRevision returns missing for empty input', () => {
  const items: readonly Revision[] = [];

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'missing');
});

test('selectRevision returns missing when all revisions are archived', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: true },
    { id: 'b', number: 2, archived: true },
  ];

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'missing');
});

test('selectRevision returns missing for string request when all matching revisions are archived', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: true },
    { id: 'a', number: 2, archived: true },
  ];

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'missing');
});

test('selectRevision does not mutate the input array or revision objects', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: false },
    { id: 'b', number: 2, archived: true },
    { id: 'c', number: 3, archived: false },
  ];
  const before = snapshot(items);

  selectRevision(items, 'a');
  selectRevision(items, null);

  assert.deepEqual(items, before);
});

test('selectRevision returns the original revision object, not a clone', () => {
  const items: readonly Revision[] = [
    { id: 'a', number: 1, archived: false },
  ];

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, items[0]);
});
