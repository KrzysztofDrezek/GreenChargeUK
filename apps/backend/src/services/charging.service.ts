
import { DateTime } from 'luxon';

import { env } from '../config/env.js';

import {
  CarbonApiError,
  fetchGenerationMix,
} from './carbon.service.js';

import {
  createEnergyDateRange,
  getAnalysisStartDate,
  getCleanEnergyPercentage,
  getDataStatus,
  getExpectedIntervals,
  roundPercentage,
} from './energy.service.js';

import {
  ENERGY_INTERVAL_MINUTES,
  MIN_CHARGING_HOURS,
  MAX_CHARGING_HOURS,
} from '../types/energy.types.js';

import type {
  ChargingWindow,
  ChargingWindowResult,
  EnergyDateRange,
  GenerationInterval,
} from '../types/energy.types.js';

const INTERVAL_MS = ENERGY_INTERVAL_MINUTES * 60 * 1000;

const FORECAST_DAYS = 2;

interface ChargingSlot {
  fromMs: number;
  toMs: number;
  cleanEnergyPercentage: number;
}

export interface ChargingAnalysis {
  bestWindow: ChargingWindow | null;
  evaluatedWindows: number;
  availableIntervals: number;
  expectedIntervals: number;
}

function validateChargingDuration(
  durationHours: number,
): void {
  if (
    !Number.isInteger(durationHours) ||
    durationHours < MIN_CHARGING_HOURS ||
    durationHours > MAX_CHARGING_HOURS
  ) {
    throw new CarbonApiError(
      'INVALID_DATE_RANGE',
      'Charging duration must be a whole number between 1 and 6 hours.',
      400,
    );
  }
}

function createChargingSlots(
  intervals: GenerationInterval[],
  range: EnergyDateRange,
): ChargingSlot[] {
  const rangeFrom = Date.parse(range.from);
  const rangeTo = Date.parse(range.to);

  const uniqueSlots = new Map<number, ChargingSlot>();

  for (const interval of intervals) {
    const fromMs = Date.parse(interval.from);
    const toMs = Date.parse(interval.to);

    if (
      !Number.isFinite(fromMs) ||
      !Number.isFinite(toMs) ||
      fromMs < rangeFrom ||
      toMs > rangeTo ||
      toMs - fromMs !== INTERVAL_MS ||
      fromMs % INTERVAL_MS !== 0 ||
      uniqueSlots.has(fromMs)
    ) {
      continue;
    }

    uniqueSlots.set(fromMs, {
      fromMs,
      toMs,
      cleanEnergyPercentage:
        getCleanEnergyPercentage(interval),
    });
  }

  return [...uniqueSlots.values()].sort(
    (first, second) => first.fromMs - second.fromMs,
  );
}

export function calculateBestChargingWindow(
  intervals: GenerationInterval[],
  range: EnergyDateRange,
  durationHours: number,
  nowMs: number = Date.now(),
): ChargingAnalysis {
  validateChargingDuration(durationHours);

  const requiredIntervals =
    durationHours * (60 / ENERGY_INTERVAL_MINUTES);

  const slots = createChargingSlots(intervals, range);

  const expectedIntervals = getExpectedIntervals(
    range.from,
    range.to,
  );

  const availableIntervals = slots.length;

  let bestWindow: ChargingWindow | null = null;
  let bestAverage = -Infinity;
  let evaluatedWindows = 0;

  let windowStart = 0;
  let rollingTotal = 0;

  for (
    let windowEnd = 0;
    windowEnd < slots.length;
    windowEnd += 1
  ) {
    const current = slots[windowEnd];

    if (!current) {
      continue;
    }

    const previous = slots[windowEnd - 1];

    // Reset the window whenever a time interval is missing.
    if (
      previous &&
      previous.toMs !== current.fromMs
    ) {
      windowStart = windowEnd;
      rollingTotal = 0;
    }

    // Never recommend charging in the past.
    if (current.fromMs < nowMs) {
      windowStart = windowEnd + 1;
      rollingTotal = 0;
      continue;
    }

    rollingTotal += current.cleanEnergyPercentage;

    // Keep the window at the requested charging duration.
    while (
      windowEnd - windowStart + 1 > requiredIntervals
    ) {
      const outgoing = slots[windowStart];

      if (outgoing) {
        rollingTotal -= outgoing.cleanEnergyPercentage;
      }

      windowStart += 1;
    }

    const windowSize = windowEnd - windowStart + 1;

    if (windowSize !== requiredIntervals) {
      continue;
    }

    const first = slots[windowStart];

    if (!first) {
      continue;
    }

    const expectedDurationMs =
      durationHours * 60 * 60 * 1000;

    if (
      current.toMs - first.fromMs !== expectedDurationMs
    ) {
      continue;
    }

    evaluatedWindows += 1;

    const average =
      rollingTotal / requiredIntervals;

    // Keep the earliest window when results are equal.
    if (average <= bestAverage + 1e-9) {
      continue;
    }

    bestAverage = average;

    bestWindow = {
      from: new Date(first.fromMs).toISOString(),
      to: new Date(current.toMs).toISOString(),
      durationHours,
      averageCleanEnergyPercentage:
        roundPercentage(average),
      intervalCount: requiredIntervals,
    };
  }

  return {
    bestWindow,
    evaluatedWindows,
    availableIntervals,
    expectedIntervals,
  };
}

export async function getBestChargingWindow(
  durationHours: number,
  startDate?: string,
): Promise<ChargingWindowResult> {
  validateChargingDuration(durationHours);

  const analysisStart =
    startDate === undefined
      ? DateTime.now()
          .setZone(env.APP_TIMEZONE)
          .plus({ days: 1 })
          .startOf('day')
      : getAnalysisStartDate(startDate);

  const range = createEnergyDateRange(
    analysisStart,
    FORECAST_DAYS,
  );

  const intervals = await fetchGenerationMix(range);

  const analysis = calculateBestChargingWindow(
    intervals,
    range,
    durationHours,
  );

  return {
    range,
    timezone: env.APP_TIMEZONE,
    durationHours,
    bestWindow: analysis.bestWindow,
    evaluatedWindows: analysis.evaluatedWindows,
    expectedIntervals: analysis.expectedIntervals,
    availableIntervals: analysis.availableIntervals,
    status: getDataStatus(
      analysis.availableIntervals,
      analysis.expectedIntervals,
    ),
    fetchedAt: new Date().toISOString(),
  };
}
