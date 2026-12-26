import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

const statuses = ['draft', 'submitted', 'approved', 'rejected'];
const commands = ['submit', 'approve', 'reject', 'reopen', 'unknown', 'Submit', 'approve '];

const validTransitions = new Map([
  ['draft|submit', 'submitted'],
  ['submitted|approve', 'approved'],
  ['submitted|reject', 'rejected'],
  ['rejected|reopen', 'draft'],
]);

function makeState(status, revision = 0, extra = {}) {
  return { id: 'id-1', status, revision, ...extra };
}

test('valid transitions return a fresh object with expected status and incremented revision', () => {
  const cases = [
    { status: 'draft', command: 'submit', expectedStatus: 'submitted' },
    { status: 'submitted', command: 'approve', expectedStatus: 'approved' },
    { status: 'submitted', command: 'reject', expectedStatus: 'rejected' },
    { status: 'rejected', command: 'reopen', expectedStatus: 'draft' },
  ];

  for (const { status, command, expectedStatus } of cases) {
    const state = makeState(status, 0);
    const original = { ...state };

    const result = applyCommand(state, command);

    assert.notEqual(result, state);
    assert.deepEqual(result, { id: state.id, status: expectedStatus, revision: 1 });
    assert.equal(result.id, state.id);
    assert.equal(result.status, expectedStatus);
    assert.equal(result.revision, state.revision + 1);
    assert.deepEqual(state, original);
  }
});

test('valid transitions preserve id and increment revision exactly once at boundary revisions', () => {
  const revisions = [0, 1, Number.MAX_SAFE_INTEGER - 1];

  for (const revision of revisions) {
    const state = makeState('draft', revision);
    const original = { ...state };

    const result = applyCommand(state, 'submit');

    assert.notEqual(result, state);
    assert.equal(result.id, state.id);
    assert.equal(result.status, 'submitted');
    assert.equal(result.revision, revision + 1);
    assert.ok(Number.isSafeInteger(result.revision));
    assert.deepEqual(state, original);
  }
});

test('invalid state/command combinations return null', () => {
  for (const status of statuses) {
    for (const command of commands) {
      const state = makeState(status, 0);
      const original = { ...state };

      const result = applyCommand(state, command);

      if (validTransitions.has(`${status}|${command}`)) {
        continue;
      }

      assert.equal(result, null);
      assert.deepEqual(state, original);
    }
  }
});

test('valid transitions return exactly the keys id, status, and revision', () => {
  const state = makeState('draft', 0, { extra: 'nope' });

  const result = applyCommand(state, 'submit');

  assert.deepEqual(result, { id: state.id, status: 'submitted', revision: 1 });
  assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
});
