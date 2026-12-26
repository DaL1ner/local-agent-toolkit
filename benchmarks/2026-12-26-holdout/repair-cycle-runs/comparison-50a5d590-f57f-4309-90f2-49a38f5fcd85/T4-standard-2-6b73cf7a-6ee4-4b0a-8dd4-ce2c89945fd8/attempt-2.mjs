import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('returns [] for empty array', () => {
  assert.deepEqual(summarizeOrders([]), []);
});

test('returns [] when there are no paid rows', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];
  assert.deepEqual(summarizeOrders(rows), []);
});

test('sums paid orders by trimmed customer and counts orders', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'Alice', amount: 5, status: 'paid' },
    { customer: 'Bob', amount: 7, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 15, count: 2 },
    { customer: 'Bob', total: 7, count: 1 },
  ]);
});

test('counts zero-amount paid orders', () => {
  const rows = [
    { customer: 'Alice', amount: 0, status: 'paid' },
    { customer: 'Alice', amount: 0, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 0, count: 2 },
  ]);
});

test('preserves first paid occurrence order', () => {
  const rows = [
    { customer: 'Bob', amount: 1, status: 'paid' },
    { customer: 'Alice', amount: 2, status: 'paid' },
    { customer: 'Bob', amount: 3, status: 'paid' },
    { customer: 'Alice', amount: 4, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Bob', total: 4, count: 2 },
    { customer: 'Alice', total: 6, count: 2 },
  ]);
});

test('does not let pending rows affect grouping order', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'pending' },
    { customer: 'Bob', amount: 2, status: 'paid' },
    { customer: 'Alice', amount: 3, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Bob', total: 2, count: 1 },
    { customer: 'Alice', total: 3, count: 1 },
  ]);
});

test('treats customer names case-sensitively', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
    { customer: 'alice', amount: 2, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 1, count: 1 },
    { customer: 'alice', total: 2, count: 1 },
  ]);
});

test('supports safe integer amounts', () => {
  const rows = [
    { customer: 'Alice', amount: Number.MAX_SAFE_INTEGER, status: 'paid' },
    { customer: 'Alice', amount: 0, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: Number.MAX_SAFE_INTEGER, count: 2 },
  ]);
});

test('returns a fresh result array', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
  ];
  const result = summarizeOrders(rows);
  assert.notEqual(result, rows);
  assert.notEqual(result[0], rows[0]);
});

test('does not mutate input rows', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];
  const before = JSON.parse(JSON.stringify(rows));
  summarizeOrders(rows);
  assert.deepEqual(rows, before);
});

test('does not mutate input array', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
  ];
  const before = JSON.parse(JSON.stringify(rows));
  const result = summarizeOrders(rows);
  assert.deepEqual(rows, before);
  result.push({ customer: 'X', total: 0, count: 0 });
  assert.deepEqual(rows, before);
});

test('throws TypeError when rows is not an array', async () => {
  await assert.rejects(() => summarizeOrders(null), TypeError);
  await assert.rejects(() => summarizeOrders(undefined), TypeError);
  await assert.rejects(() => summarizeOrders({}), TypeError);
  await assert.rejects(() => summarizeOrders('rows'), TypeError);
  await assert.rejects(() => summarizeOrders(1), TypeError);
});

test('throws TypeError when a row is not a non-array object', async () => {
  await assert.rejects(() => summarizeOrders([[]]), TypeError);
  await assert.rejects(() => summarizeOrders([null]), TypeError);
  await assert.rejects(() => summarizeOrders([undefined]), TypeError);
  await assert.rejects(() => summarizeOrders(['Alice']), TypeError);
  await assert.rejects(() => summarizeOrders([1]), TypeError);
  await assert.rejects(() => summarizeOrders([true]), TypeError);
});

test('throws TypeError when customer is not a string', async () => {
  await assert.rejects(() => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: undefined, amount: 1, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when customer is empty or whitespace-only', async () => {
  await assert.rejects(() => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: '\t\n', amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not a nonnegative safe integer', async () => {
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1.5, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: NaN, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: Infinity, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: -Infinity, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: '10', status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: null, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: undefined, status: 'paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when status is not exactly paid or pending', async () => {
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'Paid' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'PENDING' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'paid ' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'pending ' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: null }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: undefined }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 1 }]), TypeError);
});

test('throws TypeError for invalid pending rows', async () => {
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'pending' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: '', amount: 1, status: 'pending' }]), TypeError);
  await assert.rejects(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'unknown' }]), TypeError);
});

test('throws TypeError when any row is invalid', async () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
    { customer: 'Bob', amount: -1, status: 'paid' },
  ];
  await assert.rejects(() => summarizeOrders(rows), TypeError);
});
