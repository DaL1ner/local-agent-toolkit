import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOrders } from './subject.mjs';

const makeRow = (customer, amount, status) => ({ customer, amount, status });

test('returns [] for empty input', () => {
  const rows = [];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, []);
  assert.notEqual(result, rows);
});

test('returns [] when only valid pending rows are present', () => {
  const rows = [
    makeRow('Alice', 10, 'pending'),
    makeRow('Bob', 20, 'pending'),
  ];
  const before = structuredClone(rows);
  const result = summarizeOrders(rows);
  assert.deepEqual(result, []);
  assert.notEqual(result, rows);
  assert.deepEqual(rows, before);
});

test('ignores valid pending rows and summarizes paid rows', () => {
  const rows = [
    makeRow('Alice', 10, 'paid'),
    makeRow('Bob', 20, 'pending'),
    makeRow('Alice', 5, 'paid'),
    makeRow('Bob', 30, 'paid'),
  ];
  const before = structuredClone(rows);
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Alice', total: 15, count: 2 },
    { customer: 'Bob', total: 30, count: 1 },
  ]);
  assert.notEqual(result, rows);
  assert.deepEqual(rows, before);
});

test('groups paid rows by trimmed customer', () => {
  const rows = [
    makeRow(' Alice ', 10, 'paid'),
    makeRow('\tAlice\n', 5, 'paid'),
    makeRow('Alice', 1, 'paid'),
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Alice', total: 16, count: 3 },
  ]);
});

test('treats customer names case sensitively', () => {
  const rows = [
    makeRow('Alice', 10, 'paid'),
    makeRow('alice', 20, 'paid'),
    makeRow('ALICE', 30, 'paid'),
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Alice', total: 10, count: 1 },
    { customer: 'alice', total: 20, count: 1 },
    { customer: 'ALICE', total: 30, count: 1 },
  ]);
});

test('preserves first paid occurrence order', () => {
  const rows = [
    makeRow('Bob', 10, 'paid'),
    makeRow('Alice', 20, 'pending'),
    makeRow('Alice', 30, 'paid'),
    makeRow('Bob', 40, 'paid'),
    makeRow('Carol', 50, 'paid'),
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Bob', total: 50, count: 2 },
    { customer: 'Alice', total: 30, count: 1 },
    { customer: 'Carol', total: 50, count: 1 },
  ]);
});

test('counts paid orders with zero amounts', () => {
  const rows = [
    makeRow('Alice', 0, 'paid'),
    makeRow('Alice', 0, 'paid'),
    makeRow('Alice', 10, 'paid'),
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Alice', total: 10, count: 3 },
  ]);
});

test('supports customer strings with internal whitespace', () => {
  const rows = [
    makeRow('John Doe', 10, 'paid'),
    makeRow(' John Doe ', 5, 'paid'),
    makeRow('John\tDoe', 1, 'paid'),
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'John Doe', total: 16, count: 3 },
  ]);
});

test('supports Unicode customer strings', () => {
  const rows = [
    makeRow('José', 10, 'paid'),
    makeRow(' José ', 5, 'paid'),
    makeRow('José', 1, 'paid'),
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'José', total: 16, count: 3 },
  ]);
});

test('supports safe integer amounts', () => {
  const rows = [
    makeRow('Alice', Number.MAX_SAFE_INTEGER, 'paid'),
    makeRow('Alice', 0, 'paid'),
  ];
  const result = summarizeOrders(rows);
  assert.deepEqual(result, [
    { customer: 'Alice', total: Number.MAX_SAFE_INTEGER, count: 2 },
  ]);
});

test('returns a fresh result array', () => {
  const rows = [makeRow('Alice', 10, 'paid')];
  const result = summarizeOrders(rows);
  assert.notEqual(result, rows);
  assert.notEqual(result[0], rows[0]);
});

test('does not mutate input rows', () => {
  const rows = [
    makeRow('Alice', 10, 'paid'),
    makeRow('Bob', 20, 'pending'),
  ];
  const before = structuredClone(rows);
  summarizeOrders(rows);
  assert.deepEqual(rows, before);
});

test('throws TypeError when rows is not an array', () => {
  assert.throws(() => summarizeOrders(null), TypeError);
  assert.throws(() => summarizeOrders(undefined), TypeError);
  assert.throws(() => summarizeOrders('rows'), TypeError);
  assert.throws(() => summarizeOrders(1), TypeError);
  assert.throws(() => summarizeOrders(true), TypeError);
  assert.throws(() => summarizeOrders({}), TypeError);
  assert.throws(() => summarizeOrders([].slice), TypeError);
});

test('throws TypeError when a row is not a non-array object', () => {
  assert.throws(() => summarizeOrders([null]), TypeError);
  assert.throws(() => summarizeOrders([undefined]), TypeError);
  assert.throws(() => summarizeOrders(['row']), TypeError);
  assert.throws(() => summarizeOrders([1]), TypeError);
  assert.throws(() => summarizeOrders([true]), TypeError);
  assert.throws(() => summarizeOrders([[]]), TypeError);
});

test('throws TypeError when customer is not a string', () => {
  assert.throws(() => summarizeOrders([makeRow(null, 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow(undefined, 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow(1, 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow(true, 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow({}, 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow([], 1, 'paid')]), TypeError);
});

test('throws TypeError when customer trims to empty', () => {
  assert.throws(() => summarizeOrders([makeRow('', 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('   ', 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('\t\n', 1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('  \u00a0 ', 1, 'paid')]), TypeError);
});

test('throws TypeError when amount is not a nonnegative safe integer', () => {
  assert.throws(() => summarizeOrders([makeRow('Alice', -1, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1.5, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', NaN, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', Infinity, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', -Infinity, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 2 ** 53, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1e21, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', '10', 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', null, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', undefined, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', true, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', {}, 'paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', [], 'paid')]), TypeError);
});

test('throws TypeError when status is not exactly paid or pending', () => {
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, 'Paid')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, 'PAID')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, 'pending ')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, '')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, null)]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, undefined)]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, 1)]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, true)]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, {})]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, [])]), TypeError);
});

test('throws TypeError for invalid pending rows', () => {
  assert.throws(() => summarizeOrders([makeRow('', 1, 'pending')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', -1, 'pending')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow('Alice', 1, 'Pending')]), TypeError);
  assert.throws(() => summarizeOrders([makeRow(null, 1, 'pending')]), TypeError);
});

test('throws TypeError when any row is invalid', () => {
  const rows = [
    makeRow('Alice', 10, 'paid'),
    makeRow('Bob', -1, 'paid'),
  ];
  assert.throws(() => summarizeOrders(rows), TypeError);
});
