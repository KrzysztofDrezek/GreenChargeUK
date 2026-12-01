
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  performance,
} from 'node:perf_hooks';

import {
  OsrmRateLimiter,
  OsrmRateLimitError,
  OSRM_RATE_LIMITS,
  osrmRateLimiter,
} from './osrm-rate-limiter.js';

// ============================================
// CONFIGURATION
// ============================================

const INTERVAL_MS =
  OSRM_RATE_LIMITS.minimumRequestIntervalMs;

// ============================================
// TEST UTILITIES
// ============================================

function createDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
} {
  let resolve: (value: T) => void =
    () => undefined;

  let reject: (reason: unknown) => void =
    () => undefined;

  const promise = new Promise<T>(
    (resolvePromise, rejectPromise) => {
      resolve = resolvePromise;
      reject = rejectPromise;
    },
  );

  return {
    promise,
    resolve,
    reject,
  };
}

// ============================================
// TEST LIFECYCLE
// ============================================

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'Date',
    ],
  });

  vi.setSystemTime(
    new Date('2026-12-01T10:00:00Z'),
  );

  vi.spyOn(
    performance,
    'now',
  ).mockImplementation(
    () => Date.now(),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ============================================
// INITIAL STATE
// ============================================

describe('OSRM rate limiter initial state', () => {
  it('starts without active or queued requests', () => {
    const limiter = new OsrmRateLimiter();

    expect(limiter.getStatus()).toEqual({
      activeRequests: 0,

      queuedRequests: 0,

      pendingRequests: 0,

      maximumPendingRequests: 4,

      minimumRequestIntervalMs: 1100,

      millisecondsUntilNextRequest: 0,
    });
  });

  it('exports a shared limiter instance', () => {
    expect(osrmRateLimiter)
      .toBeInstanceOf(OsrmRateLimiter);
  });

  it('provides the expected rate limit error', () => {
    const error = new OsrmRateLimitError(2);

    expect(error).toBeInstanceOf(Error);

    expect(error).toMatchObject({
      name: 'OsrmRateLimitError',

      code: 'OSRM_RATE_LIMITED',

      statusCode: 429,

      retryAfter: 2,
    });
  });
});

// ============================================
// IMMEDIATE REQUESTS
// ============================================

describe('OSRM immediate requests', () => {
  it('executes an immediate request when available', async () => {
    const limiter = new OsrmRateLimiter();

    const result = await limiter.runImmediate(
      async () => 'success',
    );

    expect(result).toBe('success');

    expect(
      limiter.getStatus().activeRequests,
    ).toBe(0);

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(0);
  });

  it('tracks an active immediate request', () => {
    const limiter = new OsrmRateLimiter();

    const release = limiter.acquireImmediate();

    expect(
      limiter.getStatus().activeRequests,
    ).toBe(1);

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(1);

    release();

    expect(
      limiter.getStatus().activeRequests,
    ).toBe(0);
  });

  it('rejects another immediate request while active', () => {
    const limiter = new OsrmRateLimiter();

    const release = limiter.acquireImmediate();

    expect(() =>
      limiter.acquireImmediate(),
    ).toThrow(OsrmRateLimitError);

    release();
  });

  it('rejects requests during the cooldown interval', async () => {
    const limiter = new OsrmRateLimiter();

    await limiter.runImmediate(
      async () => 'first',
    );

    await expect(
      limiter.runImmediate(
        async () => 'second',
      ),
    ).rejects.toMatchObject({
      statusCode: 429,

      retryAfter: 2,
    });
  });

  it('accepts a request after the minimum interval', async () => {
    const limiter = new OsrmRateLimiter();

    await limiter.runImmediate(
      async () => 'first',
    );

    await vi.advanceTimersByTimeAsync(
      INTERVAL_MS,
    );

    const result = await limiter.runImmediate(
      async () => 'second',
    );

    expect(result).toBe('second');
  });

  it('does not allow a release callback to run twice', () => {
    const limiter = new OsrmRateLimiter();

    const release = limiter.acquireImmediate();

    release();
    release();

    expect(
      limiter.getStatus().activeRequests,
    ).toBe(0);

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(0);
  });

  it('releases the slot when an operation fails', async () => {
    const limiter = new OsrmRateLimiter();

    await expect(
      limiter.runImmediate(
        async () => {
          throw new Error('Provider failure');
        },
      ),
    ).rejects.toThrow('Provider failure');

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(0);

    await vi.advanceTimersByTimeAsync(
      INTERVAL_MS,
    );

    await expect(
      limiter.runImmediate(
        async () => 'recovered',
      ),
    ).resolves.toBe('recovered');
  });
});

// ============================================
// QUEUED REQUESTS
// ============================================

describe('OSRM queued requests', () => {
  it('executes a queued request when available', async () => {
    const limiter = new OsrmRateLimiter();

    const result = await limiter.enqueue(
      async () => 'queued result',
    );

    expect(result).toBe('queued result');

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(0);
  });

  it('preserves FIFO request ordering', async () => {
    const limiter = new OsrmRateLimiter();

    const order: number[] = [];

    const requests = [
      1,
      2,
      3,
      4,
    ].map((value) =>
      limiter.enqueue(async () => {
        order.push(value);

        return value;
      }),
    );

    const completed = Promise.all(requests);

    await vi.runAllTimersAsync();

    expect(await completed).toEqual([
      1,
      2,
      3,
      4,
    ]);

    expect(order).toEqual([
      1,
      2,
      3,
      4,
    ]);
  });

  it('maintains the minimum interval between request starts', async () => {
    const limiter = new OsrmRateLimiter();

    const startedAt: number[] = [];

    const requests = Array.from(
      { length: 4 },

      () =>
        limiter.enqueue(async () => {
          startedAt.push(
            performance.now(),
          );
        }),
    );

    const completed = Promise.all(requests);

    await vi.runAllTimersAsync();
    await completed;

    expect(startedAt).toHaveLength(4);

    for (
      let index = 1;
      index < startedAt.length;
      index += 1
    ) {
      const previous =
        startedAt[index - 1];

      const current =
        startedAt[index];

      if (
        previous === undefined ||
        current === undefined
      ) {
        throw new Error(
          'Missing request timestamp.',
        );
      }

      expect(
        current - previous,
      ).toBeGreaterThanOrEqual(
        INTERVAL_MS,
      );
    }
  });

  it('never executes multiple upstream requests simultaneously', async () => {
    const limiter = new OsrmRateLimiter();

    let active = 0;
    let maximumActive = 0;

    const requests = Array.from(
      { length: 4 },

      () =>
        limiter.enqueue(async () => {
          active += 1;

          maximumActive = Math.max(
            maximumActive,
            active,
          );

          await new Promise<void>(
            (resolve) => {
              setTimeout(resolve, 2000);
            },
          );

          active -= 1;
        }),
    );

    const completed = Promise.all(requests);

    await vi.runAllTimersAsync();
    await completed;

    expect(maximumActive).toBe(1);
    expect(active).toBe(0);
  });

  it('rejects requests beyond the queue capacity', async () => {
    const limiter = new OsrmRateLimiter();

    const requests = Array.from(
      {
        length:
          OSRM_RATE_LIMITS.maximumPendingRequests,
      },

      (_, index) =>
        limiter.enqueue(
          async () => index,
        ),
    );

    const completed = Promise.all(requests);

    await expect(
      limiter.enqueue(
        async () => 'overflow',
      ),
    ).rejects.toMatchObject({
      code: 'OSRM_RATE_LIMITED',

      statusCode: 429,

      retryAfter: 5,
    });

    await vi.runAllTimersAsync();
    await completed;

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(0);
  });

  it('continues processing after a queued request fails', async () => {
    const limiter = new OsrmRateLimiter();

    const first = limiter.enqueue(
      async () => {
        throw new Error('First request failed');
      },
    );

    const second = limiter.enqueue(
      async () => 'second succeeded',
    );

    const firstAssertion = expect(first)
      .rejects.toThrow('First request failed');

    const secondAssertion = expect(second)
      .resolves.toBe('second succeeded');

    await vi.runAllTimersAsync();

    await Promise.all([
      firstAssertion,
      secondAssertion,
    ]);

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(0);
  });
});

// ============================================
// SHARED ROUTING BEHAVIOUR
// ============================================

describe('OSRM mixed request modes', () => {
  it('queues journey routing behind an immediate request', async () => {
    const limiter = new OsrmRateLimiter();

    const first = createDeferred<string>();

    const immediate = limiter.runImmediate(
      () => first.promise,
    );

    const queuedOperation = vi.fn(
      async () => 'journey',
    );

    const queued = limiter.enqueue(
      queuedOperation,
    );

    await vi.advanceTimersByTimeAsync(
      2000,
    );

    expect(queuedOperation)
      .not.toHaveBeenCalled();

    expect(
      limiter.getStatus().activeRequests,
    ).toBe(1);

    expect(
      limiter.getStatus().queuedRequests,
    ).toBe(1);

    first.resolve('immediate');

    await vi.runAllTimersAsync();

    expect(await immediate).toBe(
      'immediate',
    );

    expect(await queued).toBe(
      'journey',
    );
  });

  it('rejects immediate requests while journey routing is active', async () => {
    const limiter = new OsrmRateLimiter();

    const deferred = createDeferred<string>();

    const queued = limiter.enqueue(
      () => deferred.promise,
    );

    await vi.advanceTimersByTimeAsync(0);

    await expect(
      limiter.runImmediate(
        async () => 'immediate',
      ),
    ).rejects.toMatchObject({
      statusCode: 429,

      retryAfter: 2,
    });

    deferred.resolve('finished');

    await queued;
  });

  it('does not let immediate requests bypass the queue', async () => {
    const limiter = new OsrmRateLimiter();

    await limiter.runImmediate(
      async () => 'initial',
    );

    const queued = limiter.enqueue(
      async () => 'queued',
    );

    expect(() =>
      limiter.acquireImmediate(),
    ).toThrow(OsrmRateLimitError);

    await vi.runAllTimersAsync();

    expect(await queued).toBe(
      'queued',
    );
  });

  it('reports the correct active and queued request counts', async () => {
    const limiter = new OsrmRateLimiter();

    const first = createDeferred<string>();

    const immediate = limiter.runImmediate(
      () => first.promise,
    );

    const queued = limiter.enqueue(
      async () => 'queued',
    );

    expect(
      limiter.getStatus(),
    ).toMatchObject({
      activeRequests: 1,

      queuedRequests: 1,

      pendingRequests: 2,
    });

    first.resolve('completed');

    await vi.runAllTimersAsync();

    await Promise.all([
      immediate,
      queued,
    ]);

    expect(
      limiter.getStatus(),
    ).toMatchObject({
      activeRequests: 0,

      queuedRequests: 0,

      pendingRequests: 0,
    });
  });

  it('releases queued requests after an immediate request fails', async () => {
    const limiter = new OsrmRateLimiter();

    const first = createDeferred<string>();

    const immediate = limiter.runImmediate(
      () => first.promise,
    );

    const queued = limiter.enqueue(
      async () => 'recovered',
    );

    const failureAssertion = expect(immediate)
      .rejects.toThrow('Provider unavailable');

    first.reject(
      new Error('Provider unavailable'),
    );

    await vi.runAllTimersAsync();

    await failureAssertion;

    expect(await queued).toBe(
      'recovered',
    );

    expect(
      limiter.getStatus().pendingRequests,
    ).toBe(0);
  });
});
