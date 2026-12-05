# rolling-window-counter-ts

Maintains a count of events within a sliding time window of fixed duration by expiring stale entries on each record and read.

```js
import { RollingWindowCounter } from './src/index.js';

const counter = new RollingWindowCounter({ windowMs: 60_000 });

counter.record(); // one request just happened
counter.record(); // another

counter.count(); // 2, as long as both are within the last minute
```

## Why this exists

Rate limiting and metrics code often needs to answer "how many events happened in the last N milliseconds" without allocating a timer per window or waking up on a schedule. A ring buffer of timestamps that is trimmed lazily on access gives that answer in O(expired) amortised time with no background work. The trade-off is that the counter is only accurate when it is being read or written: if nothing touches it, stale entries stay in memory until the next call. That is the right default for request-scoped counters, where the next request is usually milliseconds away.

## API

- `new RollingWindowCounter({ windowMs, now })` — `windowMs` is the window duration in milliseconds and must be a positive finite number. `now` is an optional clock function returning milliseconds; it defaults to `Date.now` and is mainly useful for tests.
- `record()` — records one event at the current time and returns the live count.
- `count()` — returns the live count without recording anything.

## The awkward edge

The window is half-open. An event recorded exactly `windowMs` ago is already expired, so a counter with `windowMs: 1000` recorded at `t = 0` reads `0` at `t = 1000`. This is deliberate: it makes `count()` at the boundary equal to the count of events strictly inside the window, which is what rate limiters usually want. If you need the closed-interval reading, record with a slightly smaller window.

A second edge: `now()` must be non-decreasing. Both `record()` and `count()` throw a `RangeError` if the clock moves backwards, because a backwards clock would resurrect expired entries and silently corrupt the count.

## Design notes

The window stores values eagerly rather than keeping running aggregates. Running
sums drift with floating point over long streams, and recomputing from a small
buffer is cheap enough that the drift is not worth the speed.

