import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

const makeState = (status, revision = 0, id = 'id-1') => ({ id, status, revision });

const assertValidTransition = (status, command, expectedStatus, revision = 0, id = 'id-1') => {
  const state = makeState(status, revision, id);
  const original = { ...state };
  const result = applyCommand(state, command);

  assert.notEqual(result, state);
  assert.deepEqual(result, { id, status: expectedStatus, revision: revision + 1 });
  assert.equal(result.id, id);
  assert.equal(result.status, expectedStatus);
  assert.equal(result.revision, revision + 1);
  assert.deepEqual(state, original);
};

const assertInvalidTransition = (status, command, revision = 0, id = 'id-1') => {
  const state = makeState(status, revision, id);
  const original = { ...state };
  const result = applyCommand(state, command);

  assert.equal(result, null);
  assert.deepEqual(state, original);
};

test('draft + submit -> submitted', () => {
  assertValidTransition('draft', 'submit', 'submitted');
});

test('submitted + approve -> approved', () => {
  assertValidTransition('submitted', 'approve', 'approved');
});

test('submitted + reject -> rejected', () => {
  assertValidTransition('submitted', 'reject', 'rejected');
});

test('rejected + reopen -> draft', () => {
  assertValidTransition('rejected', 'reopen', 'draft');
});

test('draft + approve -> null', () => {
  assertInvalidTransition('draft', 'approve');
});

test('draft + reject -> null', () => {
  assertInvalidTransition('draft', 'reject');
});

test('draft + reopen -> null', () => {
  assertInvalidTransition('draft', 'reopen');
});

test('draft + unknown command -> null', () => {
  assertInvalidTransition('draft', 'unknown');
});

test('submitted + submit -> null', () => {
  assertInvalidTransition('submitted', 'submit');
});

test('submitted + reopen -> null', () => {
  assertInvalidTransition('submitted', 'reopen');
});

test('submitted + unknown command -> null', () => {
  assertInvalidTransition('submitted', 'unknown');
});

test('approved + submit -> null', () => {
  assertInvalidTransition('approved', 'submit');
});

test('approved + approve -> null', () => {
  assertInvalidTransition('approved', 'approve');
});

test('approved + reject -> null', () => {
  assertInvalidTransition('approved', 'reject');
});

test('approved + reopen -> null', () => {
  assertInvalidTransition('approved', 'reopen');
});

test('approved + unknown command -> null', () => {
  assertInvalidTransition('approved', 'unknown');
});

test('rejected + submit -> null', () => {
  assertInvalidTransition('rejected', 'submit');
});

test('rejected + approve -> null', () => {
  assertInvalidTransition('rejected', 'approve');
});

test('rejected + reject -> null', () => {
  assertInvalidTransition('rejected', 'reject');
});

test('rejected + unknown command -> null', () => {
  assertInvalidTransition('rejected', 'unknown');
});

test('unknown command is case-sensitive', () => {
  assertInvalidTransition('draft', 'SUBMIT');
  assertInvalidTransition('draft', 'Submit');
  assertInvalidTransition('submitted', 'Approve');
  assertInvalidTransition('submitted', 'Reject');
  assertInvalidTransition('rejected', 'Reopen');
});

test('empty command is invalid', () => {
  assertInvalidTransition('draft', '');
  assertInvalidTransition('submitted', '');
  assertInvalidTransition('approved', '');
  assertInvalidTransition('rejected', '');
});

test('revision 0 increments to 1', () => {
  assertValidTransition('draft', 'submit', 'submitted', 0);
});

test('revision MAX_SAFE_INTEGER - 1 increments to MAX_SAFE_INTEGER', () => {
  assertValidTransition('draft', 'submit', 'submitted', MAX_SAFE_INTEGER - 1);
});

test('boundary revision is preserved for submitted + approve', () => {
  assertValidTransition('submitted', 'approve', 'approved', MAX_SAFE_INTEGER - 1);
});

test('boundary revision is preserved for submitted + reject', () => {
  assertValidTransition('submitted', 'reject', 'rejected', MAX_SAFE_INTEGER - 1);
});

test('boundary revision is preserved for rejected + reopen', () => {
  assertValidTransition('rejected', 'reopen', 'draft', MAX_SAFE_INTEGER - 1);
});

test('valid transition returns a fresh object', () => {
  const state = makeState('draft', 0, 'fresh-id');
  const result = applyCommand(state, 'submit');

  assert.notEqual(result, state);
  assert.equal(result.id, 'fresh-id');
  assert.equal(result.status, 'submitted');
  assert.equal(result.revision, 1);
});

test('valid transition preserves id', () => {
  const state = makeState('draft', 7, 'preserve-me');
  const result = applyCommand(state, 'submit');

  assert.equal(result.id, 'preserve-me');
});

test('valid transition increments revision exactly once', () => {
  const state = makeState('submitted', 42, 'rev-id');
  const result = applyCommand(state, 'approve');

  assert.equal(result.revision, 43);
});

test('invalid transition does not mutate input state', () => {
  const state = makeState('draft', 3, 'immutable-id');
  const original = { ...state };

  applyCommand(state, 'approve');

  assert.deepEqual(state, original);
});

test('valid transition does not mutate input state', () => {
  const state = makeState('draft', 3, 'immutable-id');
  const original = { ...state };

  applyCommand(state, 'submit');

  assert.deepEqual(state, original);
});
