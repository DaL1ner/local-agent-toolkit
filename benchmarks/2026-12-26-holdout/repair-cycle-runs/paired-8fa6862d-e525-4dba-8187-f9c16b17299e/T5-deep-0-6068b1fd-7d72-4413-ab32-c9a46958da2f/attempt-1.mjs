import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand } from './subject.mjs';

function makeState(status, revision = 0, id = 'id') {
  return { id, status, revision };
}

const validTransitions = [
  { status: 'draft', command: 'submit', expectedStatus: 'submitted' },
  { status: 'submitted', command: 'approve', expectedStatus: 'approved' },
  { status: 'submitted', command: 'reject', expectedStatus: 'rejected' },
  { status: 'rejected', command: 'reopen', expectedStatus: 'draft' },
];

const validCommandsByStatus = {
  draft: new Set(['submit']),
  submitted: new Set(['approve', 'reject']),
  approved: new Set(),
  rejected: new Set(['reopen']),
};

test('applies every valid transition and returns a fresh exact object', () => {
  for (const { status, command, expectedStatus } of validTransitions) {
    const state = makeState(status, 0);
    const result = applyCommand(state, command);

    assert.notStrictEqual(result, state);
    assert.deepEqual(result, { id: state.id, status: expectedStatus, revision: 1 });
    assert.deepEqual(Object.keys(result).sort(), ['id', 'revision', 'status']);
    assert.equal(result.id, state.id);
    assert.equal(result.status, expectedStatus);
    assert.equal(result.revision, state.revision + 1);
    assert.deepEqual(state, makeState(status, 0));
  }
});

test('increments revision exactly once at boundary values', () => {
  const cases = [
    { status: 'draft', command: 'submit', expectedStatus: 'submitted', revision: 0, expectedRevision: 1 },
    { status: 'draft', command: 'submit', expectedStatus: 'submitted', revision: Number.MAX_SAFE_INTEGER - 1, expectedRevision: Number.MAX_SAFE_INTEGER },
    { status: 'submitted', command: 'approve', expectedStatus: 'approved', revision: Number.MAX_SAFE_INTEGER - 1, expectedRevision: Number.MAX_SAFE_INTEGER },
    { status: 'submitted', command: 'reject', expectedStatus: 'rejected', revision: Number.MAX_SAFE_INTEGER - 1, expectedRevision: Number.MAX_SAFE_INTEGER },
    { status: 'rejected', command: 'reopen', expectedStatus: 'draft', revision: Number.MAX_SAFE_INTEGER - 1, expectedRevision: Number.MAX_SAFE_INTEGER },
  ];

  for (const { status, command, expectedStatus, revision, expectedRevision } of cases) {
    const state = makeState(status, revision);
    const result = applyCommand(state, command);

    assert.notStrictEqual(result, state);
    assert.equal(result.id, state.id);
    assert.equal(result.status, expectedStatus);
    assert.equal(result.revision, expectedRevision);
    assert.deepEqual(state, makeState(status, revision));
  }
});

test('returns null for every invalid state/command combination in the transition matrix', () => {
  const matrix = {
    draft: {
      submit: 'submitted',
      approve: null,
      reject: null,
      reopen: null,
      unknown: null,
    },
    submitted: {
      submit: null,
      approve: 'approved',
      reject: 'rejected',
      reopen: null,
      unknown: null,
    },
    approved: {
      submit: null,
      approve: null,
      reject: null,
      reopen: null,
      unknown: null,
    },
    rejected: {
      submit: null,
      approve: null,
      reject: null,
      reopen: 'draft',
      unknown: null,
    },
  };

  for (const [status, commands] of Object.entries(matrix)) {
    const state = makeState(status, 0);

    for (const [command, expectedStatus] of Object.entries(commands)) {
      const result = applyCommand(state, command);

      if (expectedStatus === null) {
        assert.equal(result, null);
      } else {
        assert.notStrictEqual(result, null);
        assert.equal(result.status, expectedStatus);
      }

      assert.deepEqual(state, makeState(status, 0));
    }
  }
});

test('returns null for unknown commands and commands that do not match the status', () => {
  const commands = [
    'submit',
    'approve',
    'reject',
    'reopen',
    'unknown',
    'Submit',
    'SUBMIT',
    'approve ',
    '',
  ];

  for (const status of Object.keys(validCommandsByStatus)) {
    const state = makeState(status, 0);

    for (const command of commands) {
      if (validCommandsByStatus[status].has(command)) {
        continue;
      }

      const result = applyCommand(state, command);

      assert.equal(result, null);
      assert.deepEqual(state, makeState(status, 0));
    }
  }
});

test('does not mutate the input state and keeps result independent of input', () => {
  const state = makeState('draft', 0);
  const result = applyCommand(state, 'submit');

  assert.notStrictEqual(result, state);
  assert.deepEqual(result, { id: 'id', status: 'submitted', revision: 1 });

  result.id = 'changed';
  result.status = 'rejected';
  result.revision = 999;

  assert.deepEqual(state, makeState('draft', 0));
});
