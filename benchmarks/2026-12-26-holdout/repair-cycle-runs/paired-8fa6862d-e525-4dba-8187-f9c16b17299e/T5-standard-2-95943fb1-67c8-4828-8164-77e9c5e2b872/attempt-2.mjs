import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

test('draft + submit -> submitted', () => {
  const state = { id: 'a', status: 'draft', revision: 0 };
  const result = applyCommand(state, 'submit');
  assert.notEqual(result, null);
  assert.notEqual(result, state);
  assert.deepEqual(result, { id: 'a', status: 'submitted', revision: 1 });
  assert.deepEqual(state, { id: 'a', status: 'draft', revision: 0 });
});

test('submitted + approve -> approved', () => {
  const state = { id: 'b', status: 'submitted', revision: 2 };
  const result = applyCommand(state, 'approve');
  assert.notEqual(result, null);
  assert.notEqual(result, state);
  assert.deepEqual(result, { id: 'b', status: 'approved', revision: 3 });
  assert.deepEqual(state, { id: 'b', status: 'submitted', revision: 2 });
});

test('submitted + reject -> rejected', () => {
  const state = { id: 'c', status: 'submitted', revision: 5 };
  const result = applyCommand(state, 'reject');
  assert.notEqual(result, null);
  assert.notEqual(result, state);
  assert.deepEqual(result, { id: 'c', status: 'rejected', revision: 6 });
  assert.deepEqual(state, { id: 'c', status: 'submitted', revision: 5 });
});

test('rejected + reopen -> draft', () => {
  const state = { id: 'd', status: 'rejected', revision: 10 };
  const result = applyCommand(state, 'reopen');
  assert.notEqual(result, null);
  assert.notEqual(result, state);
  assert.deepEqual(result, { id: 'd', status: 'draft', revision: 11 });
  assert.deepEqual(state, { id: 'd', status: 'rejected', revision: 10 });
});

test('draft + approve -> null', () => {
  const state = { id: 'e', status: 'draft', revision: 0 };
  assert.equal(applyCommand(state, 'approve'), null);
  assert.deepEqual(state, { id: 'e', status: 'draft', revision: 0 });
});

test('draft + reject -> null', () => {
  const state = { id: 'f', status: 'draft', revision: 0 };
  assert.equal(applyCommand(state, 'reject'), null);
  assert.deepEqual(state, { id: 'f', status: 'draft', revision: 0 });
});

test('draft + reopen -> null', () => {
  const state = { id: 'g', status: 'draft', revision: 0 };
  assert.equal(applyCommand(state, 'reopen'), null);
  assert.deepEqual(state, { id: 'g', status: 'draft', revision: 0 });
});

test('submitted + submit -> null', () => {
  const state = { id: 'h', status: 'submitted', revision: 1 };
  assert.equal(applyCommand(state, 'submit'), null);
  assert.deepEqual(state, { id: 'h', status: 'submitted', revision: 1 });
});

test('submitted + reopen -> null', () => {
  const state = { id: 'i', status: 'submitted', revision: 1 };
  assert.equal(applyCommand(state, 'reopen'), null);
  assert.deepEqual(state, { id: 'i', status: 'submitted', revision: 1 });
});

test('approved + submit -> null', () => {
  const state = { id: 'j', status: 'approved', revision: 1 };
  assert.equal(applyCommand(state, 'submit'), null);
  assert.deepEqual(state, { id: 'j', status: 'approved', revision: 1 });
});

test('approved + approve -> null', () => {
  const state = { id: 'k', status: 'approved', revision: 1 };
  assert.equal(applyCommand(state, 'approve'), null);
  assert.deepEqual(state, { id: 'k', status: 'approved', revision: 1 });
});

test('approved + reject -> null', () => {
  const state = { id: 'l', status: 'approved', revision: 1 };
  assert.equal(applyCommand(state, 'reject'), null);
  assert.deepEqual(state, { id: 'l', status: 'approved', revision: 1 });
});

test('approved + reopen -> null', () => {
  const state = { id: 'm', status: 'approved', revision: 1 };
  assert.equal(applyCommand(state, 'reopen'), null);
  assert.deepEqual(state, { id: 'm', status: 'approved', revision: 1 });
});

test('rejected + submit -> null', () => {
  const state = { id: 'n', status: 'rejected', revision: 1 };
  assert.equal(applyCommand(state, 'submit'), null);
  assert.deepEqual(state, { id: 'n', status: 'rejected', revision: 1 });
});

test('rejected + approve -> null', () => {
  const state = { id: 'o', status: 'rejected', revision: 1 };
  assert.equal(applyCommand(state, 'approve'), null);
  assert.deepEqual(state, { id: 'o', status: 'rejected', revision: 1 });
});

test('rejected + reject -> null', () => {
  const state = { id: 'p', status: 'rejected', revision: 1 };
  assert.equal(applyCommand(state, 'reject'), null);
  assert.deepEqual(state, { id: 'p', status: 'rejected', revision: 1 });
});

test('unknown command returns null for draft', () => {
  const state = { id: 'q', status: 'draft', revision: 0 };
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.deepEqual(state, { id: 'q', status: 'draft', revision: 0 });
});

test('unknown command returns null for submitted', () => {
  const state = { id: 'r', status: 'submitted', revision: 1 };
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.deepEqual(state, { id: 'r', status: 'submitted', revision: 1 });
});

test('unknown command returns null for approved', () => {
  const state = { id: 's', status: 'approved', revision: 1 };
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.deepEqual(state, { id: 's', status: 'approved', revision: 1 });
});

test('unknown command returns null for rejected', () => {
  const state = { id: 't', status: 'rejected', revision: 1 };
  assert.equal(applyCommand(state, 'unknown'), null);
  assert.deepEqual(state, { id: 't', status: 'rejected', revision: 1 });
});

test('revision boundary: 0 increments to 1', () => {
  const state = { id: 'u', status: 'draft', revision: 0 };
  const result = applyCommand(state, 'submit');
  assert.deepEqual(result, { id: 'u', status: 'submitted', revision: 1 });
});

test('revision boundary: MAX_SAFE_INTEGER - 1 increments to MAX_SAFE_INTEGER', () => {
  const state = { id: 'v', status: 'draft', revision: Number.MAX_SAFE_INTEGER - 1 };
  const result = applyCommand(state, 'submit');
  assert.deepEqual(result, { id: 'v', status: 'submitted', revision: Number.MAX_SAFE_INTEGER });
});

test('valid transition returns a fresh object', () => {
  const state = { id: 'w', status: 'draft', revision: 0 };
  const result = applyCommand(state, 'submit');
  assert.notEqual(result, state);
  assert.equal(result.id, state.id);
  assert.equal(result.status, 'submitted');
  assert.equal(result.revision, 1);
});

test('input state is never mutated on valid transition', () => {
  const state = { id: 'x', status: 'draft', revision: 0 };
  const before = { ...state };
  applyCommand(state, 'submit');
  assert.deepEqual(state, before);
});

test('input state is never mutated on invalid transition', () => {
  const state = { id: 'y', status: 'draft', revision: 0 };
  const before = { ...state };
  applyCommand(state, 'approve');
  assert.deepEqual(state, before);
});

test('result contains exactly id, status, and revision', () => {
  const state = { id: 'z', status: 'draft', revision: 0 };
  const result = applyCommand(state, 'submit');
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
});
