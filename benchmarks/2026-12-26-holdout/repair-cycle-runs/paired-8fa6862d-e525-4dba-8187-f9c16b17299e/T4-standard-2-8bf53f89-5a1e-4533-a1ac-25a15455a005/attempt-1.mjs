import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('returns [] for empty array', () => {
  const rows = [];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, []);
  assert.notEqual(result, rows);
});

test('returns [] when only pending rows are present', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, []);
});

test('sums paid rows by trimmed customer and counts orders', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'alice', amount: 5, status: 'paid' },
    { customer: 'Alice', amount: 7, status: 'paid' },
    { customer: 'Bob', amount: 0, status: 'paid' },
    { customer: 'Bob', amount: 3, status: 'paid' },
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Alice', total: 17, count: 2 },
    { customer: 'alice', total: 5, count: 1 },
    { customer: 'Bob', total: 3, count: 2 },
  ]);
});

test('preserves first paid occurrence order', () => {
  const rows = [
    { customer: 'Zoe', amount: 1, status: 'paid' },
    { customer: 'Amy', amount: 2, status: 'paid' },
    { customer: 'Zoe', amount: 3, status: 'paid' },
    { customer: 'Amy', amount: 4, status: 'paid' },
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Zoe', total: 4, count: 2 },
    { customer: 'Amy', total: 6, count: 2 },
  ]);
});

test('counts paid rows with zero amount', () => {
  const rows = [
    { customer: 'Alice', amount: 0, status: 'paid' },
    { customer: 'Alice', amount: 0, status: 'paid' },
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [{ customer: 'Alice', total: 0, count: 2 }]);
});

test('does not mutate input rows', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'Bob', amount: 5, status: 'pending' },
  ];
  const before = JSON.stringify(rows);
  summarizeOrders(rows);
  assert.equal(JSON.stringify(rows), before);
});

test('returns a fresh array', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
  ];
  const result = summarizeOrders(rows);
  assert.notEqual(result, rows);
  assert.notEqual(result, rows[0]);
});

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders({}), TypeError);
  assert.throws(() => summarizeOrders('rows'), TypeError);
  assert.throws(() => summarizeOrders(1), TypeError);
  assert.throws(() => summarizeOrders(true), TypeError);
});

test('throws TypeError when a row is an array', () => {
  assert.throws(() => summarizeOrders([[]]), TypeError);
});

test('throws TypeError when a row is not an object', () => {
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders([1]), TypeError);
  assert.throws(() => summarizeOrders(['row']), TypeError);
  assert.throws(() => summarizeOrders([true]), TypeError);
});

test('throws TypeError when customer is not a string', () => {
  assert.throws(() => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: undefined, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: [], amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when customer trims to empty string', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '\t\n ', amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is negative', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not an integer', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1.5, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: NaN, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: Infinity, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not a safe integer', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not a number', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: '10', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: null, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: undefined, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: {}, status: 'paid' }]), TypeError);
});

test('throws TypeError when status is not exactly paid or pending', () => {
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'PAID' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'Paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'pending ' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'PENDING' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: null }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: undefined }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 1 }]), TypeError);
});

test('throws TypeError for invalid pending rows', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: -1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1.5, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'Alice', amount: 1, status: 'unknown' }]), TypeError);
});

test('supports safe integer totals', () => {
  const rows = [
    { customer: 'Alice', amount: Number.MAX_SAFE_INTEGER - 1, status: 'paid' },
    { customer: 'Alice', amount: 1, status: 'paid' },
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [{ customer: 'Alice', total: Number.MAX_SAFE_INTEGER, count: 2 }]);
});
