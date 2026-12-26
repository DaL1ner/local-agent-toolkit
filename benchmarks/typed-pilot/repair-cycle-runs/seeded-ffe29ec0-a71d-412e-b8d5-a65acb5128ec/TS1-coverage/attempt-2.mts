import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectRevision, type Revision } from './subject.mts';

test('empty input returns missing', () => {
  const result = selectRevision([], null);
  assert.equal(result.kind, 'missing');
});

test('entirely archived input returns missing for null request', () => {
  const archived: Revision = { id: 'a', number: 1, archived: true };
  const result = selectRevision([archived], null);
  assert.equal(result.kind, 'missing');
});

test('entirely archived input returns missing for requested id', () => {
  const archived: Revision = { id: 'a', number: 1, archived: true };
  const result = selectRevision([archived], 'a');
  assert.equal(result.kind, 'missing');
});

test('requested string selects first non-archived exact case-sensitive match', () => {
  const first: Revision = { id: 'a', number: 1, archived: false };
  const second: Revision = { id: 'a', number: 2, archived: false };
  const result = selectRevision([first, second], 'a');
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, first);
});

test('requested string ignores archived matching revisions', () => {
  const archived: Revision = { id: 'a', number: 1, archived: true };
  const active: Revision = { id: 'a', number: 2, archived: false };
  const result = selectRevision([archived, active], 'a');
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, active);
});

test('requested string does not fall back when no match exists', () => {
  const active: Revision = { id: 'b', number: 1, archived: false };
  const result = selectRevision([active], 'a');
  assert.equal(result.kind, 'missing');
});

test('requested string is case-sensitive', () => {
  const active: Revision = { id: 'a', number: 1, archived: false };
  const result = selectRevision([active], 'A');
  assert.equal(result.kind, 'missing');
});

test('requested empty string selects matching non-archived revision', () => {
  const active: Revision = { id: '', number: 1, archived: false };
  const result = selectRevision([active], '');
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, active);
});

test('requested empty string returns missing when no match exists', () => {
  const active: Revision = { id: 'a', number: 1, archived: false };
  const result = selectRevision([active], '');
  assert.equal(result.kind, 'missing');
});

test('null request selects largest non-archived number', () => {
  const low: Revision = { id: 'a', number: 1, archived: false };
  const high: Revision = { id: 'b', number: 2, archived: false };
  const result = selectRevision([low, high], null);
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, high);
});

test('null request selects zero over negative numbers', () => {
  const negative: Revision = { id: 'a', number: -1, archived: false };
  const zero: Revision = { id: 'b', number: 0, archived: false };
  const result = selectRevision([negative, zero], null);
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, zero);
});

test('null request selects negative number when all non-archived numbers are negative', () => {
  const lower: Revision = { id: 'a', number: -5, archived: false };
  const higher: Revision = { id: 'b', number: -1, archived: false };
  const result = selectRevision([lower, higher], null);
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, higher);
});

test('null request chooses earliest revision on number ties', () => {
  const first: Revision = { id: 'a', number: 1, archived: false };
  const second: Revision = { id: 'b', number: 1, archived: false };
  const result = selectRevision([first, second], null);
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, first);
});

test('null request ignores archived revisions', () => {
  const archived: Revision = { id: 'a', number: 10, archived: true };
  const active: Revision = { id: 'b', number: 1, archived: false };
  const result = selectRevision([archived, active], null);
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, active);
});

test('found result contains the exact original revision object', () => {
  const revision: Revision = { id: 'a', number: 1, archived: false };
  const result = selectRevision([revision], 'a');
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') assert.fail('expected found');
  assert.equal(result.revision, revision);
});

test('input array and revision objects are not mutated', () => {
  const revision: Revision = { id: 'a', number: 1, archived: false };
  const input: readonly Revision[] = [revision];
  const before = JSON.stringify(input);
  selectRevision(input, 'a');
  selectRevision(input, null);
  assert.equal(JSON.stringify(input), before);
  assert.equal(revision.id, 'a');
  assert.equal(revision.number, 1);
  assert.equal(revision.archived, false);
});
