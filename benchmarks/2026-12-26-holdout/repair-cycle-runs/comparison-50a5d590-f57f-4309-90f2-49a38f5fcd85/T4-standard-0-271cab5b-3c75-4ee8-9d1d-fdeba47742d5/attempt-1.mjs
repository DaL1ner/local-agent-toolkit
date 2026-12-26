import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders({}), TypeError);
  assert.throws(() => summarizeOrders('paid'), TypeError);
  assert.throws(() => summarizeOrders(1), TypeError);
  assert.throws(() => summarizeOrders(true), TypeError);
  assert.throws(() => summarizeOrders(Symbol('rows')), TypeError);
});

test('throws TypeError when a row is not a non-array object', () => {
  assert.throws(() => summarizeOrders([[]]), TypeError);
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders(['paid']), TypeError);
  assert.throws(() => summarizeOrders([1]), TypeError);
  assert.throws(() => summarizeOrders([true]), TypeError);
});

test('throws TypeError when customer is not a string', () => {
  assert.throws(() => summarizeOrders([{ customer: null, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: undefined, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 1, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: {}, amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: [], amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: true, amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when customer trims to empty', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '   ', amount: 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: '\t\n ', amount: 1, status: 'paid' }]), TypeError);
});

test('throws TypeError when amount is not a nonnegative safe integer', () => {
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: -1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1.5, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: NaN, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: -Infinity, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: Number.MAX_SAFE_INTEGER + 1, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: '1', status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: null, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: undefined, status: 'paid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: true, status: 'paid' }]), TypeError);
});

test('throws TypeError when status is not exactly paid or pending', () => {
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: 'PAID' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: 'pending ' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: 'paid ' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: 'unpaid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: null }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: undefined }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: 1 }]), TypeError);
});

test('throws TypeError for invalid pending rows', () => {
  assert.throws(() => summarizeOrders([{ customer: '', amount: 1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: -1, status: 'pending' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 'a', amount: 1, status: 'unpaid' }]), TypeError);
  assert.throws(() => summarizeOrders([{ customer: 1, amount: 1, status: 'pending' }]), TypeError);
});

test('returns empty array for empty input', () => {
  assert.deepEqual(summarizeOrders([]), []);
});

test('returns empty array when only valid pending rows are present', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'pending' },
    { customer: 'Bob', amount: 20, status: 'pending' },
  ];
  assert.deepEqual(summarizeOrders(rows), []);
});

test('ignores valid pending rows and summarizes paid rows', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
    { customer: 'Bob', amount: 20, status: 'pending' },
    { customer: 'Alice', amount: 5, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 15, count: 2 },
  ]);
});

test('groups paid rows by trimmed customer', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid' },
    { customer: 'Alice', amount: 5, status: 'paid' },
    { customer: ' alice ', amount: 1, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 15, count: 2 },
    { customer: 'alice', total: 1, count: 1 },
  ]);
});

test('treats customer names case sensitively', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
    { customer: 'alice', amount: 5, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 10, count: 1 },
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

test('returns groups in first paid occurrence order', () => {
  const rows = [
    { customer: 'Alice', amount: 1, status: 'paid' },
    { customer: 'Bob', amount: 2, status: 'pending' },
    { customer: 'Bob', amount: 3, status: 'paid' },
    { customer: 'Alice', amount: 4, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 5, count: 2 },
    { customer: 'Bob', total: 3, count: 1 },
  ]);
});

test('does not include pending rows in first paid occurrence order', () => {
  const rows = [
    { customer: 'Bob', amount: 1, status: 'pending' },
    { customer: 'Alice', amount: 2, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: 2, count: 1 },
  ]);
});

test('supports safe integer sums', () => {
  const rows = [
    { customer: 'Alice', amount: Number.MAX_SAFE_INTEGER - 1, status: 'paid' },
    { customer: 'Alice', amount: 1, status: 'paid' },
  ];
  assert.deepEqual(summarizeOrders(rows), [
    { customer: 'Alice', total: Number.MAX_SAFE_INTEGER, count: 2 },
  ]);
});

test('does not mutate the input array or rows', () => {
  const rows = [
    { customer: ' Alice ', amount: 10, status: 'paid', extra: 'keep' },
    { customer: 'Bob', amount: 20, status: 'pending', extra: 'keep' },
  ];
  const before = JSON.parse(JSON.stringify(rows));

  const result = summarizeOrders(rows);

  assert.deepEqual(rows, before);
  assert.deepEqual(result, [
    { customer: 'Alice', total: 10, count: 1 },
  ]);
});

test('returns a fresh result array', () => {
  const rows = [
    { customer: 'Alice', amount: 10, status: 'paid' },
  ];
  const result = summarizeOrders(rows);
  assert.notEqual(result, rows);
});
