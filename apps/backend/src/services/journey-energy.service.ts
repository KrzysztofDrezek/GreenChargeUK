
import {
  fetchGenerationMix,
} from './carbon.service.js';

import {
  getCleanEnergyPercentage,
  getDataStatus,
  roundPercentage,
} from './energy.service.js';

import {
  ENERGY_INTERVAL_MINUTES,
} from '../types/energy.types.js';

import type {
  GenerationInterval,
  EnergyDateRange,
} from '../types/energy.types.js';

import type {
  JourneyEnergyForecast,
} from '../types/journey.types.js';

// ============================================
// CONFIGURATION
// ============================================

const MINUTE_MS = 60_000;

const INTERVAL_MS =
  ENERGY_INTERVAL_MINUTES * MINUTE_MS;

const DAY_MS = 24 * 60 * MINUTE_MS;

const FORECAST_HORIZON_MS =
  48 * 60 * MINUTE_MS;

const CACHE_TTL_MS = 5 * MINUTE_MS;

const EMPTY_CACHE_TTL_MS = MINUTE_MS;

const MAXIMUM_CACHE_ENTRIES = 10;

const MAXIMUM_FORECAST_WINDOW_MS =
  48 * 60 * MINUTE_MS;

// ============================================
// INTERNAL TYPES
// ============================================

interface ForecastCacheEntry {
  intervals: GenerationInterval[];
  fetchedAt: string;
  expiresAt: number;
}

interface ForecastWindow {
  from: string;
  to: string;
  fromMs: number;
  toMs: number;
  alignedFromMs: number;
  alignedToMs: number;
  expectedIntervals: number;
}

// ============================================
// SHARED FORECAST CACHE
// ============================================

const forecastCache = new Map<
  string,
  ForecastCacheEntry
>();

const pendingRequests = new Map<
  string,
  Promise<ForecastCacheEntry>
>();

// ============================================
// TIMESTAMP UTILITIES
// ============================================

function toIso(timestamp: number): string {
  return new Date(timestamp).toISOString();
}

function floorToInterval(
  timestamp: number,
): number {
  return (
    Math.floor(timestamp / INTERVAL_MS) *
    INTERVAL_MS
  );
}

function ceilToInterval(
  timestamp: number,
): number {
  return (
    Math.ceil(timestamp / INTERVAL_MS) *
    INTERVAL_MS
  );
}

function floorToDay(
  timestamp: number,
): number {
  return (
    Math.floor(timestamp / DAY_MS) *
    DAY_MS
  );
}

function createForecastWindow(
  from: string,
  to: string,
): ForecastWindow {
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);

  if (
    !Number.isFinite(fromMs) ||
    !Number.isFinite(toMs) ||
    toMs < fromMs
  ) {
    throw new RangeError(
      'Invalid journey energy forecast window.',
    );
  }

  if (
    toMs - fromMs >
    MAXIMUM_FORECAST_WINDOW_MS
  ) {
    throw new RangeError(
      'The journey energy forecast window is too long.',
    );
  }

  const alignedFromMs =
    floorToInterval(fromMs);

  const alignedToMs =
    ceilToInterval(toMs);

  return {
    from: toIso(fromMs),
    to: toIso(toMs),

    fromMs,
    toMs,

    alignedFromMs,
    alignedToMs,

    expectedIntervals:
      fromMs === toMs
        ? 0
        : (
            alignedToMs -
            alignedFromMs
          ) / INTERVAL_MS,
  };
}

// ============================================
// CACHE MANAGEMENT
// ============================================

function removeExpiredCacheEntries(): void {
  const now = Date.now();

  for (const [key, entry] of forecastCache) {
    if (entry.expiresAt <= now) {
      forecastCache.delete(key);
    }
  }
}

function storeCacheEntry(
  key: string,
  entry: ForecastCacheEntry,
): void {
  removeExpiredCacheEntries();

  forecastCache.delete(key);

  while (
    forecastCache.size >=
    MAXIMUM_CACHE_ENTRIES
  ) {
    const oldestKey =
      forecastCache.keys().next().value;

    if (oldestKey === undefined) {
      break;
    }

    forecastCache.delete(oldestKey);
  }

  forecastCache.set(key, entry);
}

// ============================================
// FETCH DAILY FORECAST
// ============================================

async function fetchDailyForecast(
  dayStartMs: number,
): Promise<ForecastCacheEntry> {
  const range: EnergyDateRange = {
    from: toIso(dayStartMs),

    to: toIso(
      dayStartMs + DAY_MS,
    ),
  };

  let intervals: GenerationInterval[];

  try {
    intervals =
      await fetchGenerationMix(range);
  } catch {
    // Do not fabricate missing energy data.
    // Cache temporary failures briefly.

    intervals = [];
  }

  const now = Date.now();

  return {
    intervals,

    fetchedAt: toIso(now),

    expiresAt:
      now +
      (
        intervals.length > 0
          ? CACHE_TTL_MS
          : EMPTY_CACHE_TTL_MS
      ),
  };
}

// ============================================
// CACHE LOOKUP AND REQUEST DEDUPLICATION
// ============================================

async function getDailyForecast(
  dayStartMs: number,
): Promise<ForecastCacheEntry> {
  const key = toIso(dayStartMs);

  const cached = forecastCache.get(key);

  if (
    cached &&
    cached.expiresAt > Date.now()
  ) {
    return cached;
  }

  forecastCache.delete(key);

  const pending = pendingRequests.get(key);

  if (pending) {
    return pending;
  }

  const request = fetchDailyForecast(dayStartMs)
    .then((entry) => {
      storeCacheEntry(key, entry);

      return entry;
    })
    .finally(() => {
      pendingRequests.delete(key);
    });

  pendingRequests.set(key, request);

  return request;
}

// ============================================
// UNAVAILABLE FORECAST
// ============================================

function createUnavailableForecast(
  window: ForecastWindow,
  fetchedAt: string | null = null,
): JourneyEnergyForecast {
  return {
    status: 'unavailable',

    from: window.from,
    to: window.to,

    averageCleanEnergyPercentage: null,

    coveragePercentage: 0,

    expectedIntervals:
      window.expectedIntervals,

    availableIntervals: 0,

    fetchedAt,
  };
}

// ============================================
// TIME-WEIGHTED ENERGY CALCULATION
// ============================================

export function calculateJourneyEnergyForecast(
  intervals: readonly GenerationInterval[],

  from: string,
  to: string,

  fetchedAt: string | null = null,
): JourneyEnergyForecast {
  const window = createForecastWindow(
    from,
    to,
  );

  const totalDurationMs =
    window.toMs - window.fromMs;

  if (totalDurationMs === 0) {
    return createUnavailableForecast(
      window,
      fetchedAt,
    );
  }

  const uniqueIntervals = new Map<
    number,
    GenerationInterval
  >();

  for (const interval of intervals) {
    const start = Date.parse(interval.from);
    const end = Date.parse(interval.to);

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end - start !== INTERVAL_MS ||
      start % INTERVAL_MS !== 0 ||
      start >= window.toMs ||
      end <= window.fromMs ||
      uniqueIntervals.has(start)
    ) {
      continue;
    }

    uniqueIntervals.set(start, interval);
  }

  let weightedCleanEnergy = 0;
  let coveredDurationMs = 0;
  let availableIntervals = 0;

  for (const interval of uniqueIntervals.values()) {
    const intervalStart =
      Date.parse(interval.from);

    const intervalEnd =
      Date.parse(interval.to);

    const overlapStart = Math.max(
      window.fromMs,
      intervalStart,
    );

    const overlapEnd = Math.min(
      window.toMs,
      intervalEnd,
    );

    const overlapDurationMs = Math.max(
      0,
      overlapEnd - overlapStart,
    );

    if (overlapDurationMs === 0) {
      continue;
    }

    const rawCleanPercentage =
      getCleanEnergyPercentage(interval);

    if (!Number.isFinite(rawCleanPercentage)) {
      continue;
    }

    // Upstream generation percentages may
    // contain minor rounding differences.

    const cleanPercentage = Math.min(
      100,
      Math.max(0, rawCleanPercentage),
    );

    weightedCleanEnergy +=
      cleanPercentage *
      overlapDurationMs;

    coveredDurationMs +=
      overlapDurationMs;

    availableIntervals += 1;
  }

  if (
    availableIntervals === 0 ||
    coveredDurationMs === 0
  ) {
    return createUnavailableForecast(
      window,
      fetchedAt,
    );
  }

  const coveragePercentage = roundPercentage(
    Math.min(
      100,
      coveredDurationMs /
        totalDurationMs * 100,
    ),
  );

  const averageCleanEnergyPercentage =
    roundPercentage(
      weightedCleanEnergy /
      coveredDurationMs,
    );

  const status = getDataStatus(
    availableIntervals,
    window.expectedIntervals,
  );

  return {
    status,

    from: window.from,
    to: window.to,

    averageCleanEnergyPercentage,

    coveragePercentage,

    expectedIntervals:
      window.expectedIntervals,

    availableIntervals,

    fetchedAt,
  };
}

// ============================================
// LOAD JOURNEY ENERGY FORECAST
// ============================================

export async function getJourneyEnergyForecast(
  from: string,
  to: string,
): Promise<JourneyEnergyForecast> {
  const window = createForecastWindow(
    from,
    to,
  );

  if (window.expectedIntervals === 0) {
    return createUnavailableForecast(window);
  }

  const horizonEndMs = ceilToInterval(
    Date.now() + FORECAST_HORIZON_MS,
  );

  // Avoid unnecessary upstream requests for
  // journeys outside the forecast horizon.

  if (
    window.alignedFromMs >= horizonEndMs
  ) {
    return createUnavailableForecast(window);
  }

  const supportedToMs = Math.min(
    window.alignedToMs,
    horizonEndMs,
  );

  const intervals: GenerationInterval[] = [];

  let oldestFetchedAt: string | null = null;

  for (
    let dayStartMs =
      floorToDay(window.alignedFromMs);

    dayStartMs < supportedToMs;

    dayStartMs += DAY_MS
  ) {
    const entry =
      await getDailyForecast(dayStartMs);

    const supportedIntervals =
      entry.intervals.filter(
        (interval) =>
          Date.parse(interval.to) <= horizonEndMs,
      );

    intervals.push(
      ...supportedIntervals,
    );

    if (
      supportedIntervals.length > 0 &&
      (
        oldestFetchedAt === null ||
        entry.fetchedAt < oldestFetchedAt
      )
    ) {
      oldestFetchedAt = entry.fetchedAt;
    }
  }

  return calculateJourneyEnergyForecast(
    intervals,

    window.from,
    window.to,

    oldestFetchedAt,
  );
}

// ============================================
// CACHE UTILITIES
// ============================================

export function clearJourneyEnergyCache(): void {
  forecastCache.clear();
}

export function getJourneyEnergyCacheStatus(): {
  cachedDays: number;
  pendingRequests: number;
} {
  removeExpiredCacheEntries();

  return {
    cachedDays: forecastCache.size,

    pendingRequests: pendingRequests.size,
  };
}

// ============================================
// SERVICE EXPORT
// ============================================

export const journeyEnergyService = {
  getForecast: getJourneyEnergyForecast,

  calculateForecast:
    calculateJourneyEnergyForecast,

  clearCache: clearJourneyEnergyCache,

  getCacheStatus:
    getJourneyEnergyCacheStatus,
};
