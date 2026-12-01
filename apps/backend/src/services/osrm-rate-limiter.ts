
import {
  performance,
} from 'node:perf_hooks';

// ============================================
// CONFIGURATION
// ============================================

export const OSRM_RATE_LIMITS = {
  minimumRequestIntervalMs: 1100,

  maximumPendingRequests: 4,

  immediateRetryAfterSeconds: 2,

  queuedRetryAfterSeconds: 5,
} as const;

// ============================================
// ERROR CLASS
// ============================================

export class OsrmRateLimitError extends Error {
  public readonly statusCode = 429;

  public readonly code = 'OSRM_RATE_LIMITED';

  constructor(
    public readonly retryAfter: number,
  ) {
    super(
      'The routing service is temporarily busy.',
    );

    this.name = 'OsrmRateLimitError';
  }
}

// ============================================
// PUBLIC TYPES
// ============================================

export interface OsrmRateLimiterStatus {
  activeRequests: number;

  queuedRequests: number;

  pendingRequests: number;

  maximumPendingRequests: number;

  minimumRequestIntervalMs: number;

  millisecondsUntilNextRequest: number;
}

interface RequestSlot {
  previous: Promise<void>;

  release: () => void;
}

// ============================================
// TIMER UTILITY
// ============================================

function delay(
  milliseconds: number,
): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(
      resolve,
      milliseconds,
    );
  });
}

// ============================================
// SHARED RATE LIMITER
// ============================================

export class OsrmRateLimiter {
  private lastRequestStartedAt =
    Number.NEGATIVE_INFINITY;

  private pendingRequests = 0;

  private activeRequests = 0;

  private requestQueue: Promise<void> =
    Promise.resolve();

  // ==========================================
  // TIME UNTIL NEXT REQUEST
  // ==========================================

  private getRemainingDelay(): number {
    const elapsed =
      performance.now() -
      this.lastRequestStartedAt;

    return Math.max(
      0,

      OSRM_RATE_LIMITS.minimumRequestIntervalMs -
        elapsed,
    );
  }

  // ==========================================
  // RESERVE QUEUE SLOT
  // ==========================================

  private reserveSlot(): RequestSlot {
    const previous = this.requestQueue;

    this.pendingRequests += 1;

    let resolveQueue: () => void =
      () => undefined;

    this.requestQueue = new Promise<void>(
      (resolve) => {
        resolveQueue = resolve;
      },
    );

    let released = false;

    const release = (): void => {
      if (released) {
        return;
      }

      released = true;

      this.pendingRequests -= 1;

      resolveQueue();
    };

    return {
      previous,
      release,
    };
  }

  // ==========================================
  // WAIT FOR MINIMUM REQUEST INTERVAL
  // ==========================================

  private async waitForRequestInterval():
    Promise<void> {
    let remaining = this.getRemainingDelay();

    while (remaining > 0) {
      await delay(
        Math.ceil(remaining),
      );

      remaining =
        this.getRemainingDelay();
    }
  }

  // ==========================================
  // MARK REQUEST AS ACTIVE
  // ==========================================

  private startRequest(): void {
    this.activeRequests += 1;

    this.lastRequestStartedAt =
      performance.now();
  }

  // ==========================================
  // COMPLETE ACTIVE REQUEST
  // ==========================================

  private finishRequest(): void {
    this.activeRequests -= 1;
  }

  // ==========================================
  // IMMEDIATE REQUEST ACQUISITION
  // ==========================================

  public acquireImmediate(): () => void {
    if (
      this.pendingRequests > 0 ||
      this.getRemainingDelay() > 0
    ) {
      throw new OsrmRateLimitError(
        OSRM_RATE_LIMITS.immediateRetryAfterSeconds,
      );
    }

    const slot = this.reserveSlot();

    this.startRequest();

    let released = false;

    return (): void => {
      if (released) {
        return;
      }

      released = true;

      this.finishRequest();

      slot.release();
    };
  }

  // ==========================================
  // EXECUTE IMMEDIATE REQUEST
  // ==========================================

  public async runImmediate<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    const release =
      this.acquireImmediate();

    try {
      return await operation();
    } finally {
      release();
    }
  }

  // ==========================================
  // EXECUTE QUEUED REQUEST
  // ==========================================

  public async enqueue<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    if (
      this.pendingRequests >=
      OSRM_RATE_LIMITS.maximumPendingRequests
    ) {
      throw new OsrmRateLimitError(
        OSRM_RATE_LIMITS.queuedRetryAfterSeconds,
      );
    }

    const slot = this.reserveSlot();

    let started = false;

    try {
      // Wait until the previous request
      // has completed or failed.

      await slot.previous;

      // Maintain the minimum interval
      // between upstream request starts.

      await this.waitForRequestInterval();

      this.startRequest();

      started = true;

      return await operation();
    } finally {
      if (started) {
        this.finishRequest();
      }

      slot.release();
    }
  }

  // ==========================================
  // DIAGNOSTIC STATUS
  // ==========================================

  public getStatus(): OsrmRateLimiterStatus {
    return {
      activeRequests:
        this.activeRequests,

      queuedRequests:
        this.pendingRequests -
        this.activeRequests,

      pendingRequests:
        this.pendingRequests,

      maximumPendingRequests:
        OSRM_RATE_LIMITS.maximumPendingRequests,

      minimumRequestIntervalMs:
        OSRM_RATE_LIMITS.minimumRequestIntervalMs,

      millisecondsUntilNextRequest:
        Math.ceil(
          this.getRemainingDelay(),
        ),
    };
  }
}

// ============================================
// SHARED PROCESS-LEVEL INSTANCE
// ============================================

export const osrmRateLimiter =
  new OsrmRateLimiter();
