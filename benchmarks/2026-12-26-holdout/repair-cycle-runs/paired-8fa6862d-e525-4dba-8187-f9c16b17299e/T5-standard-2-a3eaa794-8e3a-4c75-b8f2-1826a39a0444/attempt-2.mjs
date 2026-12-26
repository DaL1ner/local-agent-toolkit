import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

const MAX_SAFE_INTEGER = Number.MAX_SAFE_INTEGER;

function makeState(status, revision = 0, id = 'id-1') {
  return { id, status, revision };
}

function assertUnchanged(state, original) {
  assert.deepEqual(state, original);
}

test('draft + submit -> submitted', () => {
  const state = makeState('draft', 0);
  const original = { ...state };

  const result = applyCommand(state, 'submit');

  assert.notStrictEqual(result, state, 'result must be a fresh object');
  assert.deepEqual(result, { id: 'id-1', status: 'submitted', revision: 1 });
  assert.equal(Object.keys(result).length, 3);
  assertUnchanged(state, original);
});

test('submitted + approve -> approved', () => {
  const state = makeState('submitted', 7);
  const original = { ...state };

  const result = applyCommand(state, 'approve');

  assert.notStrictEqual(result, state, 'result must be a fresh object');
  assert.deepEqual(result, { id: 'id-1', status: 'approved', revision: 8 });
  assert.equal(Object.keys(result).length, 3);
  assertUnchanged(state, original);
});

test('submitted + reject -> rejected', () => {
  const state = makeState('submitted', 12);
  const original = { ...state };

  const result = applyCommand(state, 'reject');

  assert.notStrictEqual(result, state, 'result must be a fresh object');
  assert.deepEqual(result, { id: 'id-1', status: 'rejected', revision: 13 });
  assert.equal(Object.keys(result).length, 3);
  assertUnchanged(state, original);
});

test('rejected + reopen -> draft', () => {
  const state = makeState('rejected', 3);
  const original = { ...state };

  const result = applyCommand(state, 'reopen');

  assert.notStrictEqual(result, state, 'result must be a fresh object');
  assert.deepEqual(result, { id: 'id-1', status: 'draft', revision: 4 });
  assert.equal(Object.keys(result).length, 3);
  assertUnchanged(state, original);
});

test('invalid command combinations return null', () => {
  const cases = [
    ['draft', 'approve'],
    ['draft', 'reject'],
    ['draft', 'reopen'],
    ['submitted', 'submit'],
    ['submitted', 'reopen'],
    ['approved', 'submit'],
    ['approved', 'approve'],
    ['approved', 'reject'],
    ['approved', 'reopen'],
    ['rejected', 'submit'],
    ['rejected', 'approve'],
    ['rejected', 'reject'],
  ];

  for (const [status, command] of cases) {
    const state = makeState(status, 5);
    const original = { ...state };

    const result = applyCommand(state, command);

    assert.equal(result, null, `${status} + ${command} should return null`);
    assertUnchanged(state, original);
  }
});

test('unknown commands return null', () => {
  const statuses = ['draft', 'submitted', 'approved', 'rejected'];
  const unknownCommands = ['unknown', '', 'SUBMIT', 'Submit', 'approve ', 'reject ', 'reopen ', 'submit '];

  for (const status of statuses) {
    for (const command of unknownCommands) {
      const state = makeState(status, 2);
      const original = { ...state };

      const result = applyCommand(state, command);

      assert.equal(result, null, `${status} + ${command} should return null`);
      assertUnchanged(state, original);
    }
  }
});

test('revision boundary 0 increments to 1', () => {
  const state = makeState('draft', 0);
  const original = { ...state };

  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, { id: 'id-1', status: 'submitted', revision: 1 });
  assertUnchanged(state, original);
});

test('revision boundary MAX_SAFE_INTEGER - 1 increments to MAX_SAFE_INTEGER', () => {
  const state = makeState('submitted', MAX_SAFE_INTEGER - 1);
  const original = { ...state };

  const result = applyCommand(state, 'approve');

  assert.deepEqual(result, { id: 'id-1', status: 'approved', revision: MAX_SAFE_INTEGER });
  assertUnchanged(state, original);
});

test('preserves id and increments revision exactly once', () => {
  const state = makeState('submitted', 42, 'unique-id');
  const original = { ...state };

  const result = applyCommand(state, 'reject');

  assert.equal(result.id, 'unique-id');
  assert.equal(result.revision, 43);
  assertUnchanged(state, original);
});

test('result is not the same object as input', () => {
  const state = makeState('draft', 0);

  const result = applyCommand(state, 'submit');

  assert.notStrictEqual(result, state);
});

test('result contains only id, status, and revision', () => {
  const state = makeState('draft', 0);

  const result = applyCommand(state, 'submit');

  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
});
