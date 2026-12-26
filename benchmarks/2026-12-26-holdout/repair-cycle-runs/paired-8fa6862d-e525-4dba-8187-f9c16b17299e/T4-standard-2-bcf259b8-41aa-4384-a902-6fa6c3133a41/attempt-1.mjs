import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('returns [] for empty input', () => {
  assert.deepEqual(summarizeOrders([]), []);
});

test('returns [] when there are no paid rows', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];
  assert.deepEqual(summarizeOrders(rows), []);
});

test('sums paid rows by trimmed customer and counts orders', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'Bob', amount: 5, status: 'paid' },
    { customer: 'alice', amount: 7, status: 'paid' },
    { customer: 'Alice', amount: 3, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 13, count: 2 },
    { customer: 'Bob', total: 5, count: 1 },
    { customer: 'alice', total: 7, count: 1 },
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

test('includes zero-amount paid orders in count and total', () => {
  const rows = [
    { customer: 'Alice', amount: 0, status: 'paid' },
    { customer: 'Alice', amount: 0, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 0, count: 2 },
  ]);
});

test('ignores pending rows but still validates them', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Bob', total: 20, count: 1 },
  ]);
});

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders({}), TypeError);
  assert.throws(() => summarizeOrders('[]'), TypeError);
  assert.throws(() => summarizeOrders(1), TypeError);
  assert.throws(() => summarizeOrders(true), TypeError);
});

test('throws TypeError when a row is not a non-array object', () => {
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders([[]]), TypeError);
  assert.throws(() => summarizeOrders([1]), TypeError);
  assert.throws(() => summarizeOrders(['row']), TypeError);
  assert.throws(() => summarizeOrders([true]), TypeError);
});

test('throws TypeError when customer is not a string', () => {
  assert.throws(() => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when customer trims to empty', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '\t\n ', amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not a nonnegative safe integer', () => {
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: -1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1.5, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: NaN, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: '1', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: null, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: true, status: 'paid' }]), TypeError);
});

test('throws TypeError when status is not exactly paid or pending', () => {
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'Paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'PENDING' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'done' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: null }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: undefined }]), TypeError);
});

test('throws TypeError for invalid pending rows', () => {
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: -1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: ' ', amount: 1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'unknown' }]), TypeError);
});

test('does not mutate input rows', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'Bob', amount: 5, status: 'pending' },
  ];
  const before = JSON.parse(JSON.stringify(rows));
  summarizeOrders(rows);
  assert.deepEqual(rows, before);
});

test('returns a fresh result array', () => {
  const rows = [{ customer: 'Alice', amount: 1, status: 'paid' }];
  const result = summarizeOrders(rows);
  assert.notEqual(result, rows);
});
