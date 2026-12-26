import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('returns [] for empty rows', () => {
  assert.deepEqual(summarizeOrders([]), []);
});

test('returns [] when all rows are valid pending', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];

  assert.deepEqual(summarizeOrders(rows), []);
});

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders({}), TypeError);
  assert.throws(() => summarizeOrders('[]'), TypeError);
  assert.throws(() => summarizeOrders(1), TypeError);
  assert.throws(() => summarizeOrders(true), TypeError);
  assert.throws(() => summarizeOrders(false), TypeError);
  assert.throws(() => summarizeOrders(Symbol('rows')), TypeError);
});

test('throws TypeError when a row is an array', () => {
  assert.throws(
    () => summarizeOrders([[{ customer: 'Alice', amount: 1, status: 'paid' }]]),
    TypeError
  );
});

test('throws TypeError when a row is not an object', () => {
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders(['Alice']), TypeError);
  assert.throws(() => summarizeOrders([1]), TypeError);
  assert.throws(() => summarizeOrders([true]), TypeError);
});

test('throws TypeError when customer is not a string', () => {
  assert.throws(
    () => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: undefined, amount: 1, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: [], amount: 1, status: 'paid' }]),
    TypeError
  );
});

test('throws TypeError when customer trims to empty', () => {
  assert.throws(
    () => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: '\t\n ', amount: 1, status: 'paid' }]),
    TypeError
  );
});

test('throws TypeError when amount is negative', () => {
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'paid' }]),
    TypeError
  );
});

test('throws TypeError when amount is not an integer', () => {
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1.5, status: 'paid' }]),
    TypeError
  );
});

test('throws TypeError when amount is not a safe integer', () => {
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: Number.MIN_SAFE_INTEGER, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: Infinity, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: -Infinity, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: NaN, status: 'paid' }]),
    TypeError
  );
});

test('throws TypeError when amount is not a number', () => {
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: '1', status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: null, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: undefined, status: 'paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: true, status: 'paid' }]),
    TypeError
  );
});

test('throws TypeError when status is not exactly paid or pending', () => {
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'Paid' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'PENDING' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'paid ' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: ' pending' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: '' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: null }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: undefined }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: 1 }]),
    TypeError
  );
});

test('throws TypeError for invalid pending rows', () => {
  assert.throws(
    () => summarizeOrders([{ customer: '', amount: 1, status: 'pending' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'pending' }]),
    TypeError
  );
  assert.throws(
    () => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'unpaid' }]),
    TypeError
  );
});

test('throws TypeError when any row is invalid', () => {
  assert.throws(
    () =>
      summarizeOrders([
        { customer: 'Alice', amount: 1, status: 'paid' },
        { customer: 'Bob', amount: 1, status: 'pending' },
        { customer: '', amount: 1, status: 'paid' },
      ]),
    TypeError
  );
});

test('ignores valid pending rows', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'pending' },
    { customer: 'Alice', amount: 5, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 5, count: 1 },
  ]);
});

test('groups paid rows by trimmed customer', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
    { customer: ' Alice ', amount: 2, status: 'paid' },
    { customer: 'alice', amount: 3, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 3, count: 2 },
    { customer: 'alice', total: 3, count: 1 },
  ]);
});

test('preserves first paid occurrence order', () => {
  const rows = [
    { customer: 'Bob', amount: 1, status: 'pending' },
    { customer: 'Alice', amount: 1, status: 'paid' },
    { customer: 'Bob', amount: 2, status: 'paid' },
    { customer: 'Alice', amount: 3, status: 'paid' },
    { customer: 'Carol', amount: 4, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 4, count: 2 },
    { customer: 'Bob', total: 2, count: 1 },
    { customer: 'Carol', total: 4, count: 1 },
  ]);
});

test('counts paid rows with zero amount', () => {
  const rows = [
    { customer: 'Alice', amount: 0, status: 'paid' },
    { customer: 'Alice', amount: 0, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 0, count: 2 },
  ]);
});

test('supports safe integer amounts', () => {
  const rows = [
    { customer: 'Alice', amount: Number.MAX_SAFE_INTEGER - 1, status: 'paid' },
    { customer: 'Alice', amount: 1, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: Number.MAX_SAFE_INTEGER, count: 2 },
  ]);
});

test('does not mutate input rows', () => {
  const rows = [
    { customer: ' Alice ', amount: 1, status: 'paid' },
    { customer: 'Bob', amount: 2, status: 'pending' },
  ];
  const before = structuredClone(rows);

  summarizeOrders(rows);

  assert.deepEqual(rows, before);
});

test('returns a fresh result array', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
  ];

  const result = summarizeOrders(rows);

  assert.notEqual(result, rows);
  assert.notEqual(result[0], rows[0]);
});
