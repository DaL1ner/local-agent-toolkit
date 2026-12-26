import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

const validTransitions = [
  {
    id: 'a',
    status: 'draft',
    revision: 0,
    command: 'submit',
    expectedStatus: 'submitted',
    expectedRevision: 1,
  },
  {
    id: 'b',
    status: 'submitted',
    revision: 1,
    command: 'approve',
    expectedStatus: 'approved',
    expectedRevision: 2,
  },
  {
    id: 'c',
    status: 'submitted',
    revision: 2,
    command: 'reject',
    expectedStatus: 'rejected',
    expectedRevision: 3,
  },
  {
    id: 'd',
    status: 'rejected',
    revision: 3,
    command: 'reopen',
    expectedStatus: 'draft',
    expectedRevision: 4,
  },
];

for (const tc of validTransitions) {
  test(`valid transition: ${tc.status} + ${tc.command}`, () => {
    const state = { id: tc.id, status: tc.status, revision: tc.revision };
    const original = { ...state };

    const result = applyCommand(state, tc.command);

    assert.equal(result.id, tc.id);
    assert.equal(result.status, tc.expectedStatus);
    assert.equal(result.revision, tc.expectedRevision);
    assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
    assert.notEqual(result, state);
    assert.deepEqual(state, original);
  });
}

const states = ['draft', 'submitted', 'approved', 'rejected'];
const commands = ['submit', 'approve', 'reject', 'reopen', 'unknown'];
const validPairs = new Set([
  'draft+submit',
  'submitted+approve',
  'submitted+reject',
  'rejected+reopen',
]);

for (const status of states) {
  for (const command of commands) {
    if (validPairs.has(`${status}+${command}`)) continue;

    test(`invalid transition: ${status} + ${command}`, () => {
      const state = { id: 'x', status, revision: 0 };
      const original = { ...state };

      const result = applyCommand(state, command);

      assert.equal(result, null);
      assert.deepEqual(state, original);
    });
  }
}

test('boundary revision: 0 increments to 1', () => {
  const state = { id: 'id', status: 'draft', revision: 0 };
  const original = { ...state };

  const result = applyCommand(state, 'submit');

  assert.equal(result.id, 'id');
  assert.equal(result.status, 'submitted');
  assert.equal(result.revision, 1);
  assert.equal(result.revision, state.revision + 1);
  assert.deepEqual(state, original);
});

test('boundary revision: MAX_SAFE_INTEGER - 1 increments to MAX_SAFE_INTEGER', () => {
  const state = { id: 'id', status: 'draft', revision: Number.MAX_SAFE_INTEGER - 1 };
  const original = { ...state };

  const result = applyCommand(state, 'submit');

  assert.equal(result.id, 'id');
  assert.equal(result.status, 'submitted');
  assert.equal(result.revision, Number.MAX_SAFE_INTEGER);
  assert.equal(result.revision, state.revision + 1);
  assert.deepEqual(state, original);
});

test('valid transition returns a fresh object with exactly the required keys', () => {
  const state = { id: 'id', status: 'draft', revision: 0 };

  const result = applyCommand(state, 'submit');

  assert.notEqual(result, state);
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
  assert.equal(result.id, state.id);
  assert.equal(result.status, 'submitted');
  assert.equal(result.revision, 1);
});

test('invalid transition returns null and does not mutate input', () => {
  const state = { id: 'id', status: 'draft', revision: 0 };
  const original = { ...state };

  const result = applyCommand(state, 'approve');

  assert.equal(result, null);
  assert.deepEqual(state, original);
});

test('unknown command returns null and does not mutate input', () => {
  const state = { id: 'id', status: 'draft', revision: 0 };
  const original = { ...state };

  const result = applyCommand(state, 'unknown');

  assert.equal(result, null);
  assert.deepEqual(state, original);
});
