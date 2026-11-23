/**
 * A rolling window counter that tracks how many events occurred in the
 * most recent `windowMs` milliseconds.
 *
 * The counter is advanced lazily: both `record()` and `count()` first expire
 * entries whose timestamps have fallen outside the window. This keeps the
 * hot path allocation-free after construction and means the caller does not
 * need a background timer.
 *
 * Time is supplied through a `now` function so tests can be deterministic
 * and so the counter can be driven by a monotonic clock in production.
 */
export class RollingWindowCounter {
  /**
   * @param {object} options
   * @param {number} options.windowMs Duration of the window in milliseconds.
   *   Must be a positive finite number.
   * @param {() => number} [options.now] Clock function returning milliseconds.
   *   Defaults to `Date.now`. The returned value must be non-decreasing.
   */
  constructor({ windowMs, now = Date.now } = {}) {
    if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
      throw new RangeError('windowMs must be a positive finite number');
    }
    if (typeof now !== 'function') {
      throw new TypeError('now must be a function');
    }
    this.windowMs = windowMs;
    this.now = now;
    this.timestamps = [];
    this.head = 0;
    this.lastNow = -Infinity;
  }

  /**
   * Remove timestamps that are no longer inside the window.
   *
   * The window is half-open: an entry recorded exactly `windowMs` ago is
   * expired, while an entry recorded just now is live. This matches the
   * intuitive reading of "within the last N milliseconds".
   *
   * The `head` index avoids shifting the array on every removal, which would
   * be O(n) per call. We compact only when the dead prefix grows large.
   */
  _expire() {
    const cutoff = this.lastNow - this.windowMs;
    const ts = this.timestamps;
    let head = this.head;
    const len = ts.length;
    while (head < len && ts[head] <= cutoff) {
      head += 1;
    }
    this.head = head;
    // Compact when more than half the backing array is dead so memory does
    // not grow without bound under sustained load.
    if (head > 0 && head * 2 >= len) {
      this.timestamps = ts.slice(head);
      this.head = 0;
    }
  }

  /**
   * Record one event at the current time.
   * @returns {number} The number of live events after recording.
   */
  record() {
    const t = this.now();
    if (t < this.lastNow) {
      throw new RangeError('now() must be non-decreasing');
    }
    this.lastNow = t;
    this._expire();
    this.timestamps.push(t);
    return this.timestamps.length - this.head;
  }

  /**
   * Return how many events are currently inside the window.
   * @returns {number}
   */
  count() {
    const t = this.now();
    if (t < this.lastNow) {
      throw new RangeError('now() must be non-decreasing');
    }
    this.lastNow = t;
    this._expire();
    return this.timestamps.length - this.head;
  }
}
