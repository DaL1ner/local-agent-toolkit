import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

function makeState(id = 'id-1', status = 'draft', revision = 0) {
  return { id, status, revision };
}

function assertUnchanged(state, before) {
  assert.deepEqual(state, before);
}

test('draft + submit -> submitted', () => {
  const state = makeState('id-1', 'draft', 0);
  const before = { ...state };
  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, { id: 'id-1', status: 'submitted', revision: 1 });
  assert.notEqual(result, state);
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
  assertUnchanged(state, before);
});

test('submitted + approve -> approved', () => {
  const state = makeState('id-2', 'submitted', 3);
  const before = { ...state };
  const result = applyCommand(state, 'approve');

  assert.deepEqual(result, { id: 'id-2', status: 'approved', revision: 4 });
  assert.notEqual(result, state);
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
  assertUnchanged(state, before);
});

test('submitted + reject -> rejected', () => {
  const state = makeState('id-3', 'submitted', 7);
  const before = { ...state };
  const result = applyCommand(state, 'reject');

  assert.deepEqual(result, { id: 'id-3', status: 'rejected', revision: 8 });
  assert.notEqual(result, state);
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
  assertUnchanged(state, before);
});

test('rejected + reopen -> draft', () => {
  const state = makeState('id-4', 'rejected', 10);
  const before = { ...state };
  const result = applyCommand(state, 'reopen');

  assert.deepEqual(result, { id: 'id-4', status: 'draft', revision: 11 });
  assert.notEqual(result, state);
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
  assertUnchanged(state, before);
});

test('draft + approve -> null', () => {
  const state = makeState('id-1', 'draft', 0);
  const before = { ...state };

  assert.equal(applyCommand(state, 'approve'), null);
  assertUnchanged(state, before);
});

test('draft + reject -> null', () => {
  const state = makeState('id-1', 'draft', 0);
  const before = { ...state };

  assert.equal(applyCommand(state, 'reject'), null);
  assertUnchanged(state, before);
});

test('draft + reopen -> null', () => {
  const state = makeState('id-1', 'draft', 0);
  const before = { ...state };

  assert.equal(applyCommand(state, 'reopen'), null);
  assertUnchanged(state, before);
});

test('submitted + submit -> null', () => {
  const state = makeState('id-2', 'submitted', 1);
  const before = { ...state };

  assert.equal(applyCommand(state, 'submit'), null);
  assertUnchanged(state, before);
});

test('submitted + reopen -> null', () => {
  const state = makeState('id-2', 'submitted', 1);
  const before = { ...state };

  assert.equal(applyCommand(state, 'reopen'), null);
  assertUnchanged(state, before);
});

test('approved + submit -> null', () => {
  const state = makeState('id-3', 'approved', 2);
  const before = { ...state };

  assert.equal(applyCommand(state, 'submit'), null);
  assertUnchanged(state, before);
});

test('approved + approve -> null', () => {
  const state = makeState('id-3', 'approved', 2);
  const before = { ...state };

  assert.equal(applyCommand(state, 'approve'), null);
  assertUnchanged(state, before);
});

test('approved + reject -> null', () => {
  const state = makeState('id-3', 'approved', 2);
  const before = { ...state };

  assert.equal(applyCommand(state, 'reject'), null);
  assertUnchanged(state, before);
});

test('approved + reopen -> null', () => {
  const state = makeState('id-3', 'approved', 2);
  const before = { ...state };

  assert.equal(applyCommand(state, 'reopen'), null);
  assertUnchanged(state, before);
});

test('rejected + submit -> null', () => {
  const state = makeState('id-4', 'rejected', 3);
  const before = { ...state };

  assert.equal(applyCommand(state, 'submit'), null);
  assertUnchanged(state, before);
});

test('rejected + approve -> null', () => {
  const state = makeState('id-4', 'rejected', 3);
  const before = { ...state };

  assert.equal(applyCommand(state, 'approve'), null);
  assertUnchanged(state, before);
});

test('rejected + reject -> null', () => {
  const state = makeState('id-4', 'rejected', 3);
  const before = { ...state };

  assert.equal(applyCommand(state, 'reject'), null);
  assertUnchanged(state, before);
});

test('unknown command returns null for draft', () => {
  const state = makeState('id-1', 'draft', 0);
  const before = { ...state };

  assert.equal(applyCommand(state, 'unknown'), null);
  assertUnchanged(state, before);
});

test('unknown command returns null for submitted', () => {
  const state = makeState('id-2', 'submitted', 1);
  const before = { ...state };

  assert.equal(applyCommand(state, 'unknown'), null);
  assertUnchanged(state, before);
});

test('unknown command returns null for approved', () => {
  const state = makeState('id-3', 'approved', 2);
  const before = { ...state };

  assert.equal(applyCommand(state, 'unknown'), null);
  assertUnchanged(state, before);
});

test('unknown command returns null for rejected', () => {
  const state = makeState('id-4', 'rejected', 3);
  const before = { ...state };

  assert.equal(applyCommand(state, 'unknown'), null);
  assertUnchanged(state, before);
});

test('boundary revision 0 increments to 1', () => {
  const state = makeState('id-1', 'draft', 0);
  const before = { ...state };
  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, { id: 'id-1', status: 'submitted', revision: 1 });
  assertUnchanged(state, before);
});

test('boundary revision MAX_SAFE_INTEGER - 1 increments to MAX_SAFE_INTEGER', () => {
  const state = makeState('id-1', 'draft', Number.MAX_SAFE_INTEGER - 1);
  const before = { ...state };
  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, {
    id: 'id-1',
    status: 'submitted',
    revision: Number.MAX_SAFE_INTEGER,
  });
  assertUnchanged(state, before);
});

test('valid transition preserves id and increments revision exactly once', () => {
  const state = makeState('preserve-id', 'submitted', 42);
  const before = { ...state };
  const result = applyCommand(state, 'approve');

  assert.equal(result.id, 'preserve-id');
  assert.equal(result.revision, 43);
  assertUnchanged(state, before);
});
