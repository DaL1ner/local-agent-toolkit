import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('returns an empty array for empty input', () => {
  assert.deepEqual(summarizeOrders([]), []);
});

test('returns an empty array when there are no paid rows', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 0, status: 'pending' },
  ];

  assert.deepEqual(summarizeOrders(rows), []);
});

test('sums paid rows by trimmed customer and counts all paid orders', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'Alice', amount: 5, status: 'paid' },
    { customer: 'Bob', amount: 0, status: 'paid' },
    { customer: 'Bob', amount: 7, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 15, count: 2 },
    { customer: 'Bob', total: 7, count: 2 },
  ]);
});

test('preserves first paid occurrence order', () => {
  const rows = [
    { customer: 'B', amount: 1, status: 'pending' },
    { customer: 'A', amount: 10, status: 'paid' },
    { customer: 'B', amount: 20, status: 'paid' },
    { customer: 'A', amount: 5, status: 'paid' },
    { customer: 'C', amount: 0, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'A', total: 15, count: 2 },
    { customer: 'B', total: 20, count: 1 },
    { customer: 'C', total: 0, count: 1 },
  ]);
});

test('treats trimmed customer names case sensitively', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
    { customer: 'alice', amount: 2, status: 'paid' },
    { customer: ' Alice', amount: 3, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 4, count: 2 },
    { customer: 'alice', total: 2, count: 1 },
  ]);
});

test('returns a fresh result array and fresh result objects', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
  ];

  const result = summarizeOrders(rows);

  assert.notEqual(result, rows);
  assert.notEqual(result[0], rows[0]);

  result[0].total = 999;
  result[0].customer = 'Changed';
  result[0].count = 999;

  assert.deepEqual(rows, [
    { customer: 'Alice', amount: 10, status: 'paid' },
  ]);
});

test('does not mutate the input rows', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
    { customer: 'Bob', amount: 5, status: 'pending' },
  ];
  const before = rows.map((row) => ({ ...row }));

  summarizeOrders(rows);

  assert.deepEqual(rows, before);
});

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders({}), TypeError);
  assert.throws(() => summarizeOrders('rows'), TypeError);
  assert.throws(() => summarizeOrders(42), TypeError);
});

test('throws TypeError when a row is not a non-array object', () => {
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders([[]]), TypeError);
  assert.throws(() => summarizeOrders(['row']), TypeError);
  assert.throws(() => summarizeOrders([42]), TypeError);
  assert.throws(() => summarizeOrders([true]), TypeError);
});

test('throws TypeError when customer is missing or not a string', () => {
  assert.throws(() => summarizeOrders([{ amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: true, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: [], amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when customer trims to empty', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '\t\n ', amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is missing or not a nonnegative safe integer', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: null, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: '10', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: true, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: [], status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: {}, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1.5, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: NaN, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: -Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when status is missing or not exactly paid or pending', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1 }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: null }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'Paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'PAID' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'pending ' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: ' pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'settled' }]), TypeError);
});

test('throws TypeError for invalid pending rows too', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'Pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: ' ', amount: 1, status: 'pending' }]), TypeError);
});
