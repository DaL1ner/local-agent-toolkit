import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectRevision, type Revision } from './subject.mts';

function snapshot(items: readonly Revision[]): readonly Revision[] {
  return items.map((revision) => ({
    id: revision.id,
    number: revision.number,
    archived: revision.archived,
  }));
}

function assertUnchanged(
  items: readonly Revision[],
  originals: readonly Revision[],
  before: readonly Revision[],
): void {
  assert.equal(items.length, originals.length);
  assert.deepEqual(items, before);

  for (let i = 0; i < items.length; i += 1) {
    assert.equal(items[i], originals[i]);
    assert.deepEqual(items[i], before[i]);
  }
}

test('selects the first non-archived revision with an exact id', () => {
  const archived = { id: 'a', number: 1, archived: true };
  const firstMatch = { id: 'a', number: 2, archived: false };
  const secondMatch = { id: 'a', number: 3, archived: false };
  const items = [archived, firstMatch, secondMatch];
  const originals = [archived, firstMatch, secondMatch];
  const before = snapshot(items);

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, firstMatch);
  assert.deepEqual(result.revision, { id: 'a', number: 2, archived: false });
  assertUnchanged(items, originals, before);
});

test('does not fall back when requested is a string and no non-archived match exists', () => {
  const only = { id: 'b', number: 1, archived: false };
  const items = [only];
  const originals = [only];
  const before = snapshot(items);

  const result = selectRevision(items, 'a');

  assert.equal(result.kind, 'missing');
  assert.deepEqual(result, { kind: 'missing' });
  assertUnchanged(items, originals, before);
});

test('matches ids case-sensitively', () => {
  const upper = { id: 'A', number: 1, archived: false };
  const lower = { id: 'a', number: 2, archived: false };
  const items = [upper, lower];
  const originals = [upper, lower];
  const before = snapshot(items);

  const upperResult = selectRevision(items, 'A');
  assert.equal(upperResult.kind, 'found');
  if (upperResult.kind !== 'found') assert.fail('expected found');
  assert.equal(upperResult.revision, upper);

  const lowerResult = selectRevision(items, 'a');
  assert.equal(lowerResult.kind, 'found');
  if (lowerResult.kind !== 'found') assert.fail('expected found');
  assert.equal(lowerResult.revision, lower);

  const missingResult = selectRevision(items, 'b');
  assert.equal(missingResult.kind, 'missing');
  assert.deepEqual(missingResult, { kind: 'missing' });

  assertUnchanged(items, originals, before);
});

test('supports empty string ids', () => {
  const empty = { id: '', number: 0, archived: false };
  const other = { id: 'x', number: 1, archived: false };
  const items = [other, empty];
  const originals = [other, empty];
  const before = snapshot(items);

  const result = selectRevision(items, '');

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, empty);
  assert.deepEqual(result.revision, { id: '', number: 0, archived: false });
  assertUnchanged(items, originals, before);
});

test('returns missing when no empty string id exists', () => {
  const other = { id: 'x', number: 1, archived: false };
  const items = [other];
  const originals = [other];
  const before = snapshot(items);

  const result = selectRevision(items, '');

  assert.equal(result.kind, 'missing');
  assert.deepEqual(result, { kind: 'missing' });
  assertUnchanged(items, originals, before);
});

test('selects the non-archived revision with the largest number when requested is null', () => {
  const one = { id: 'a', number: 1, archived: false };
  const three = { id: 'b', number: 3, archived: false };
  const two = { id: 'c', number: 2, archived: false };
  const archivedThree = { id: 'd', number: 3, archived: true };
  const items = [one, three, two, archivedThree];
  const originals = [one, three, two, archivedThree];
  const before = snapshot(items);

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, three);
  assert.deepEqual(result.revision, { id: 'b', number: 3, archived: false });
  assertUnchanged(items, originals, before);
});

test('selects zero as the largest number when all numbers are zero or negative', () => {
  const zero = { id: 'a', number: 0, archived: false };
  const negativeOne = { id: 'b', number: -1, archived: false };
  const negativeTwo = { id: 'c', number: -2, archived: false };
  const items = [negativeOne, zero, negativeTwo];
  const originals = [negativeOne, zero, negativeTwo];
  const before = snapshot(items);

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, zero);
  assert.deepEqual(result.revision, { id: 'a', number: 0, archived: false });
  assertUnchanged(items, originals, before);
});

test('selects the largest negative number when all numbers are negative', () => {
  const negativeFive = { id: 'a', number: -5, archived: false };
  const negativeOne = { id: 'b', number: -1, archived: false };
  const negativeTen = { id: 'c', number: -10, archived: false };
  const items = [negativeFive, negativeOne, negativeTen];
  const originals = [negativeFive, negativeOne, negativeTen];
  const before = snapshot(items);

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, negativeOne);
  assert.deepEqual(result.revision, { id: 'b', number: -1, archived: false });
  assertUnchanged(items, originals, before);
});

test('chooses the earliest non-archived revision on number ties', () => {
  const first = { id: 'a', number: 5, archived: false };
  const second = { id: 'b', number: 5, archived: false };
  const third = { id: 'c', number: 5, archived: false };
  const archivedFirst = { id: 'd', number: 5, archived: true };
  const items = [archivedFirst, first, second, third];
  const originals = [archivedFirst, first, second, third];
  const before = snapshot(items);

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, first);
  assert.deepEqual(result.revision, { id: 'a', number: 5, archived: false });
  assertUnchanged(items, originals, before);
});

test('returns missing for empty input', () => {
  const items: readonly Revision[] = [];
  const originals: readonly Revision[] = [];
  const before = snapshot(items);

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'missing');
  assert.deepEqual(result, { kind: 'missing' });
  assertUnchanged(items, originals, before);
});

test('returns missing when all revisions are archived', () => {
  const one = { id: 'a', number: 1, archived: true };
  const two = { id: 'b', number: 2, archived: true };
  const items = [one, two];
  const originals = [one, two];
  const before = snapshot(items);

  const result = selectRevision(items, null);

  assert.equal(result.kind, 'missing');
  assert.deepEqual(result, { kind: 'missing' });
  assertUnchanged(items, originals, before);
});
