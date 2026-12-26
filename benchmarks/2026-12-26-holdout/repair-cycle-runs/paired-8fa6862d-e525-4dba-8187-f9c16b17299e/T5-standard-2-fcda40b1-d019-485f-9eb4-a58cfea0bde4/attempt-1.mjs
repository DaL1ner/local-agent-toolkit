import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

function makeState(status, revision = 0, id = 'id-1') {
  return { id, status, revision };
}

test('draft + submit -> submitted', () => {
  const state = makeState('draft');
  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, { id: 'id-1', status: 'submitted', revision: 1 });
  assert.notEqual(result, state);
  assert.deepEqual(state, { id: 'id-1', status: 'draft', revision: 0 });
});

test('submitted + approve -> approved', () => {
  const state = makeState('submitted');
  const result = applyCommand(state, 'approve');

  assert.deepEqual(result, { id: 'id-1', status: 'approved', revision: 1 });
  assert.notEqual(result, state);
  assert.deepEqual(state, { id: 'id-1', status: 'submitted', revision: 0 });
});

test('submitted + reject -> rejected', () => {
  const state = makeState('submitted');
  const result = applyCommand(state, 'reject');

  assert.deepEqual(result, { id: 'id-1', status: 'rejected', revision: 1 });
  assert.notEqual(result, state);
  assert.deepEqual(state, { id: 'id-1', status: 'submitted', revision: 0 });
});

test('rejected + reopen -> draft', () => {
  const state = makeState('rejected');
  const result = applyCommand(state, 'reopen');

  assert.deepEqual(result, { id: 'id-1', status: 'draft', revision: 1 });
  assert.notEqual(result, state);
  assert.deepEqual(state, { id: 'id-1', status: 'rejected', revision: 0 });
});

test('invalid commands return null for draft', () => {
  const state = makeState('draft');

  assert.equal(applyCommand(state, 'approve'), null);
  assert.equal(applyCommand(state, 'reject'), null);
  assert.equal(applyCommand(state, 'reopen'), null);
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.equal(applyCommand(state, ''), null);

  assert.deepEqual(state, { id: 'id-1', status: 'draft', revision: 0 });
});

test('invalid commands return null for submitted', () => {
  const state = makeState('submitted');

  assert.equal(applyCommand(state, 'submit'), null);
  assert.equal(applyCommand(state, 'reopen'), null);
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.equal(applyCommand(state, ''), null);

  assert.deepEqual(state, { id: 'id-1', status: 'submitted', revision: 0 });
});

test('invalid commands return null for approved', () => {
  const state = makeState('approved');

  assert.equal(applyCommand(state, 'submit'), null);
  assert.equal(applyCommand(state, 'approve'), null);
  assert.equal(applyCommand(state, 'reject'), null);
  assert.equal(applyCommand(state, 'reopen'), null);
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.equal(applyCommand(state, ''), null);

  assert.deepEqual(state, { id: 'id-1', status: 'approved', revision: 0 });
});

test('invalid commands return null for rejected', () => {
  const state = makeState('rejected');

  assert.equal(applyCommand(state, 'submit'), null);
  assert.equal(applyCommand(state, 'approve'), null);
  assert.equal(applyCommand(state, 'reject'), null);
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.equal(applyCommand(state, ''), null);

  assert.deepEqual(state, { id: 'id-1', status: 'rejected', revision: 0 });
});

test('preserves id and increments revision exactly once', () => {
  const state = makeState('draft', 42, 'preserve-me');
  const result = applyCommand(state, 'submit');

  assert.equal(result.id, 'preserve-me');
  assert.equal(result.status, 'submitted');
  assert.equal(result.revision, 43);
  assert.equal(state.revision, 42);
  assert.equal(state.status, 'draft');
});

test('handles boundary revision 0', () => {
  const state = makeState('draft', 0);
  const result = applyCommand(state, 'submit');

  assert.equal(result.revision, 1);
  assert.equal(state.revision, 0);
});

test('handles boundary revision MAX_SAFE_INTEGER - 1', () => {
  const state = makeState('draft', Number.MAX_SAFE_INTEGER - 1);
  const result = applyCommand(state, 'submit');

  assert.equal(result.revision, Number.MAX_SAFE_INTEGER);
  assert.equal(state.revision, Number.MAX_SAFE_INTEGER - 1);
  assert.ok(Number.isSafeInteger(result.revision));
});

test('returns a fresh object with exactly the expected keys', () => {
  const state = makeState('draft');
  const result = applyCommand(state, 'submit');

  assert.notEqual(result, state);
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
  assert.deepEqual(result, { id: 'id-1', status: 'submitted', revision: 1 });
});

test('does not mutate input state on valid transitions', () => {
  const state = makeState('submitted', 7, 'immutable');
  const snapshot = { ...state };

  applyCommand(state, 'approve');

  assert.deepEqual(state, snapshot);
  assert.equal(state.status, 'submitted');
  assert.equal(state.revision, 7);
});

test('does not mutate input state on invalid transitions', () => {
  const state = makeState('approved', 3, 'immutable');
  const snapshot = { ...state };

  applyCommand(state, 'submit');

  assert.deepEqual(state, snapshot);
  assert.equal(state.status, 'approved');
  assert.equal(state.revision, 3);
});
