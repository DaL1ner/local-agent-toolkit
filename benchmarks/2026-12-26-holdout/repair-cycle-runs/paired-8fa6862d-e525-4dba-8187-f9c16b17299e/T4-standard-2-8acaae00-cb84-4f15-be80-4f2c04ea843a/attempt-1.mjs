import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('returns an empty array for empty input', () => {
  assert.deepEqual(summarizeOrders([]), []);
});

test('returns an empty array when there are no paid rows', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];

  assert.deepEqual(summarizeOrders(rows), []);
});

test('sums paid orders for the same trimmed customer', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'alice', amount: 5, status: 'paid' },
    { customer: 'Alice', amount: 7, status: 'paid' },
  ];

  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 17, count: 2 },
    { customer: 'alice', total: 5, count: 1 },
  ]);
});

test('counts paid orders with zero amount', () => {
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

test('ignores pending rows when determining order', () => {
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

test('does not mutate the input array', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];
  const before = JSON.stringify(rows);

  summarizeOrders(rows);

  assert.equal(JSON.stringify(rows), before);
});

test('does not mutate row objects', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
  ];
  const before = JSON.stringify(rows);

  summarizeOrders(rows);

  assert.equal(JSON.stringify(rows), before);
});

test('returns a fresh result array', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
  ];

  const result = summarizeOrders(rows);

  assert.notEqual(result, rows);
  assert.notEqual(result[0], rows[0]);
});

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders({}), TypeError);
  assert.throws(() => summarizeOrders('rows'), TypeError);
  assert.throws(() => summarizeOrders(1), TypeError);
  assert.throws(() => summarizeOrders(true), TypeError);
});

test('throws TypeError when a row is not a non-array object', () => {
  assert.throws(() => summarizeOrders([[]]), TypeError);
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders(['row']), TypeError);
  assert.throws(() => summarizeOrders([1]), TypeError);
  assert.throws(() => summarizeOrders([true]), TypeError);
});

test('throws TypeError when customer is not a string', () => {
  assert.throws(() => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when customer is empty or only whitespace', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '\t\n ', amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not a nonnegative safe integer', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1.5, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: NaN, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: '10', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: null, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: true, status: 'paid' }]), TypeError);
});

test('throws TypeError when status is not exactly paid or pending', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'Paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'PENDING' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'completed' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: null }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 1 }]), TypeError);
});

test('throws TypeError for invalid pending rows', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'unknown' }]), TypeError);
});
