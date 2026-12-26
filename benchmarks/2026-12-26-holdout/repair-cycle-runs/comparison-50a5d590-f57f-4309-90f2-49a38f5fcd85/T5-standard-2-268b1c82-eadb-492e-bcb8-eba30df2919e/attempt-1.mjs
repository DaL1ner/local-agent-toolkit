import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

const MAX_SAFE_INTEGER = Number.MAX_SAFE_INTEGER;

function makeState(status, revision = 0, id = 'id') {
  return { id, status, revision };
}

function assertUnchangedState(state, before) {
  assert.equal(state.id, before.id);
  assert.equal(state.status, before.status);
  assert.equal(state.revision, before.revision);
}

function assertExactShape(result) {
  assert.equal(typeof result, 'object');
  assert.equal(result !== null, true);
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
}

test('valid transition: draft + submit -> submitted', () => {
  const state = makeState('draft', 0);
  const before = { ...state };

  const result = applyCommand(state, 'submit');

  assert.equal(result, null, 'should not be null');
  assert.notEqual(result, state, 'should return a fresh object');
  assert.deepEqual(result, { id: 'id', status: 'submitted', revision: 1 });
  assertExactShape(result);
  assertUnchangedState(state, before);
});

test('valid transition: submitted + approve -> approved', () => {
  const state = makeState('submitted', 2);
  const before = { ...state };

  const result = applyCommand(state, 'approve');

  assert.equal(result, null, 'should not be null');
  assert.notEqual(result, state, 'should return a fresh object');
  assert.deepEqual(result, { id: 'id', status: 'approved', revision: 3 });
  assertExactShape(result);
  assertUnchangedState(state, before);
});

test('valid transition: submitted + reject -> rejected', () => {
  const state = makeState('submitted', 5);
  const before = { ...state };

  const result = applyCommand(state, 'reject');

  assert.equal(result, null, 'should not be null');
  assert.notEqual(result, state, 'should return a fresh object');
  assert.deepEqual(result, { id: 'id', status: 'rejected', revision: 6 });
  assertExactShape(result);
  assertUnchangedState(state, before);
});

test('valid transition: rejected + reopen -> draft', () => {
  const state = makeState('rejected', 10);
  const before = { ...state };

  const result = applyCommand(state, 'reopen');

  assert.equal(result, null, 'should not be null');
  assert.notEqual(result, state, 'should return a fresh object');
  assert.deepEqual(result, { id: 'id', status: 'draft', revision: 11 });
  assertExactShape(result);
  assertUnchangedState(state, before);
});

test('invalid commands return null for every status', () => {
  const invalidCommands = ['submit', 'approve', 'reject', 'reopen', 'unknown', 'Submit', 'SUBMIT'];

  for (const status of ['draft', 'submitted', 'approved', 'rejected']) {
    for (const command of invalidCommands) {
      const state = makeState(status, 0);
      const before = { ...state };

      const result = applyCommand(state, command);

      assert.equal(result, null, `expected null for ${status} + ${command}`);
      assertUnchangedState(state, before);
    }
  }
});

test('invalid state/command combinations return null', () => {
  const invalidCombinations = [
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

  for (const [status, command] of invalidCombinations) {
    const state = makeState(status, 0);
    const before = { ...state };

    const result = applyCommand(state, command);

    assert.equal(result, null, `expected null for ${status} + ${command}`);
    assertUnchangedState(state, before);
  }
});

test('boundary revision: 0 increments to 1', () => {
  const state = makeState('draft', 0);
  const before = { ...state };

  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, { id: 'id', status: 'submitted', revision: 1 });
  assertUnchangedState(state, before);
});

test('boundary revision: MAX_SAFE_INTEGER - 1 increments to MAX_SAFE_INTEGER', () => {
  const state = makeState('draft', MAX_SAFE_INTEGER - 1);
  const before = { ...state };

  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, { id: 'id', status: 'submitted', revision: MAX_SAFE_INTEGER });
  assertUnchangedState(state, before);
});

test('preserves id across transitions', () => {
  const state = makeState('draft', 0, 'unique-id');

  const result = applyCommand(state, 'submit');

  assert.equal(result.id, 'unique-id');
});
