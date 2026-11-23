import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RollingWindowCounter } from '../src/index.js';

/**
 * Build a counter with a controllable clock. The clock returns 0 until
 * `advance` is called, which mirrors how a monotonic clock behaves in
 * production and keeps every test deterministic.
 */
function makeCounter(windowMs = 1000) {
  let t = 0;
  const now = () => t;
  const counter = new RollingWindowCounter({ windowMs, now });
  return {
    counter,
    advance(ms) {
      t += ms;
    },
  };
}

test('starts empty', () => {
  const { counter } = makeCounter();
  assert.equal(counter.count(), 0);
});

test('records events and counts them', () => {
  const { counter } = makeCounter();
  assert.equal(counter.record(), 1);
  assert.equal(counter.record(), 2);
  assert.equal(counter.count(), 2);
});

test('expires events at the window boundary', () => {
  const { counter, advance } = makeCounter(1000);
  counter.record();
  advance(999);
  assert.equal(counter.count(), 1, 'still inside the window');
  advance(1);
  assert.equal(counter.count(), 0, 'exactly at the boundary is expired');
});

test('keeps events that are just inside the boundary', () => {
  const { counter, advance } = makeCounter(1000);
  counter.record();
  advance(999);
  assert.equal(counter.count(), 1);
});

test('record also expires stale entries', () => {
  const { counter, advance } = makeCounter(1000);
  counter.record();
  counter.record();
  advance(1500);
  assert.equal(counter.record(), 1, 'old events dropped before the new one');
  assert.equal(counter.count(), 1);
});

test('multiple events at the same instant are all kept', () => {
  const { counter } = makeCounter(1000);
  counter.record();
  counter.record();
  counter.record();
  assert.equal(counter.count(), 3);
});

test('events expire independently', () => {
  const { counter, advance } = makeCounter(1000);
  counter.record();
  advance(400);
  counter.record();
  advance(400);
  counter.record();
  assert.equal(counter.count(), 3);
  advance(300);
  assert.equal(counter.count(), 2, 'first event expired');
  advance(300);
  assert.equal(counter.count(), 1, 'second event expired');
});

test('count does not record', () => {
  const { counter } = makeCounter();
  assert.equal(counter.count(), 0);
  assert.equal(counter.count(), 0);
});

test('rejects a non-positive window', () => {
  assert.throws(
    () => new RollingWindowCounter({ windowMs: 0 }),
    RangeError,
  );
  assert.throws(
    () => new RollingWindowCounter({ windowMs: -1 }),
    RangeError,
  );
});

test('rejects a non-finite window', () => {
  assert.throws(
    () => new RollingWindowCounter({ windowMs: Infinity }),
    RangeError,
  );
  assert.throws(
    () => new RollingWindowCounter({ windowMs: NaN }),
    RangeError,
  );
});

test('rejects a non-function clock', () => {
  assert.throws(
    () => new RollingWindowCounter({ windowMs: 1000, now: 42 }),
    TypeError,
  );
});

test('rejects a clock that goes backwards', () => {
  let t = 100;
  const counter = new RollingWindowCounter({ windowMs: 1000, now: () => t });
  counter.record();
  t = 50;
  assert.throws(() => counter.count(), RangeError);
  assert.throws(() => counter.record(), RangeError);
});

test('compacts its backing storage without changing the count', () => {
  const { counter, advance } = makeCounter(10);
  for (let i = 0; i < 100; i += 1) {
    counter.record();
    advance(1);
  }
  assert.equal(counter.count(), 9);
});
