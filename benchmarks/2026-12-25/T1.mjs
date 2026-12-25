import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePort } from './subject.mjs';

test('parsePort("1") returns 1', () => {
  assert.strictEqual(parsePort('1'), 1);
});

test('parsePort("65535") returns 65535', () => {
  assert.strictEqual(parsePort('65535'), 65535);
});

test('parsePort("0") returns null', () => {
  assert.strictEqual(parsePort('0'), null);
});

test('parsePort("65536") returns null', () => {
  assert.strictEqual(parsePort('65536'), null);
});

test('parsePort(" 80") returns null', () => {
  assert.strictEqual(parsePort(' 80'), null);
});

test('parsePort("80x") returns null', () => {
  assert.strictEqual(parsePort('80x'), null);
});

test('parsePort("080") returns null', () => {
  assert.strictEqual(parsePort('080'), null);
});

test('parsePort("") returns null', () => {
  assert.strictEqual(parsePort(''), null);
});

test('parsePort(80) returns null', () => {
  assert.strictEqual(parsePort(80), null);
});
