import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('returns [] for empty input', () => {
  assert.deepEqual(summarizeOrders([]), []);
});

test('returns [] when there are no paid rows', () => {
  const rows = [
    { customer: 'A', amount: 1, status: 'pending' },
    { customer: 'B', amount: 2, status: 'pending' },
  ];
  assert.deepEqual(summarizeOrders(rows), []);
});

test('sums paid rows by trimmed customer and counts orders', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'alice', amount: 5, status: 'paid' },
    { customer: 'Alice', amount: 1, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 11, count: 2 },
    { customer: 'alice', total: 5, count: 1 },
  ]);
});

test('groups case-sensitive trimmed customers', () => {
  const rows = [
    { customer: 'Bob', amount: 1, status: 'paid' },
    { customer: 'bob', amount: 2, status: 'paid' },
    { customer: '  Bob', amount: 3, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Bob', total: 4, count: 2 },
    { customer: 'bob', total: 2, count: 1 },
  ]);
});

test('counts paid rows with zero amount', () => {
  const rows = [
    { customer: 'A', amount: 0, status: 'paid' },
    { customer: 'A', amount: 0, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'A', total: 0, count: 2 },
  ]);
});

test('returns results in first paid occurrence order', () => {
  const rows = [
    { customer: 'B', amount: 1, status: 'paid' },
    { customer: 'A', amount: 2, status: 'paid' },
    { customer: 'B', amount: 3, status: 'paid' },
    { customer: 'A', amount: 4, status: 'pending' },
    { customer: 'C', amount: 5, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'B', total: 4, count: 2 },
    { customer: 'A', total: 2, count: 1 },
    { customer: 'C', total: 5, count: 1 },
  ]);
});

test('orders by first paid occurrence, not first row occurrence', () => {
  const rows = [
    { customer: 'A', amount: 1, status: 'pending' },
    { customer: 'B', amount: 2, status: 'paid' },
    { customer: 'A', amount: 3, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'B', total: 2, count: 1 },
    { customer: 'A', total: 3, count: 1 },
  ]);
});

test('supports safe integer sums', () => {
  const rows = [
    { customer: 'A', amount: Number.MAX_SAFE_INTEGER - 1, status: 'paid' },
    { customer: 'A', amount: 1, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'A', total: Number.MAX_SAFE_INTEGER, count: 2 },
  ]);
});

test('does not mutate input', () => {
  const rows = [
    { customer: ' A ', amount: 1, status: 'paid' },
    { customer: 'B', amount: 2, status: 'pending' },
  ];
  const before = JSON.parse(JSON.stringify(rows));
  summarizeOrders(rows);
  assert.deepEqual(rows, before);
});

test('returns a fresh array on each call', () => {
  const rows = [{ customer: 'A', amount: 1, status: 'paid' }];
  const first = summarizeOrders(rows);
  const second = summarizeOrders(rows);
  assert.notEqual(first, second);
  assert.notEqual(first[0], second[0]);
});

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders('[]'), TypeError);
  assert.throws(() => summarizeOrders(1), TypeError);
  assert.throws(() => summarizeOrders({ 0: { customer: 'A', amount: 1, status: 'paid' } }), TypeError);
});

test('throws TypeError when a row is not a non-array object', () => {
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders([[]]), TypeError);
  assert.throws(() => summarizeOrders(['row']), TypeError);
  assert.throws(() => summarizeOrders([1]), TypeError);
});

test('throws TypeError when customer is not a string', () => {
  assert.throws(() => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: undefined, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: [], amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when customer trims to empty', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '\t\n', amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not a nonnegative safe integer', () => {
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: -1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1.5, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: NaN, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: -Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: Number.MIN_SAFE_INTEGER, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: '1', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: null, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: undefined, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: true, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: {}, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: [], status: 'paid' }]), TypeError);
});

test('throws TypeError when status is not exactly paid or pending', () => {
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'Paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'PAID' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'pending ' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: null }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: undefined }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 1 }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: [] }]), TypeError);
});

test('throws TypeError for invalid pending rows', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: -1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1, status: 'unknown' }]), TypeError);
});

test('throws TypeError when required row fields are missing', () => {
  assert.throws(() => summarizeOrders([{ amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'A', amount: 1 }]), TypeError);
  assert.throws(() => summarizeOrders([{}]), TypeError);
});
