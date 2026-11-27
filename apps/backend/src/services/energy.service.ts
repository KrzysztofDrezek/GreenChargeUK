
import { DateTime } from 'luxon';

import { env } from '../config/env.js';

import {
  CarbonApiError,
  fetchGenerationMix,
} from './carbon.service.js';

import {
  CLEAN_ENERGY_SOURCES,
  ENERGY_INTERVAL_MINUTES,
} from '../types/energy.types.js';

import type {
  DailyEnergyMix,
  EnergyDataStatus,
  EnergyDateRange,
  EnergyMixResult,
  EnergySourceAverage,
  GenerationInterval,
} from '../types/energy.types.js';

const CLEAN_SOURCE_SET = new Set<string>(
  CLEAN_ENERGY_SOURCES,
);

const INTERVAL_MS = ENERGY_INTERVAL_MINUTES * 60 * 1000;

const ANALYSIS_DAYS = 3;

export function roundPercentage(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isCleanEnergySource(fuel: string): boolean {
  return CLEAN_SOURCE_SET.has(fuel.toLowerCase());
}

export function getCleanEnergyPercentage(
  interval: GenerationInterval,
): number {
  return interval.generationmix.reduce(
    (total, entry) =>
      isCleanEnergySource(entry.fuel)
        ? total + entry.perc
        : total,
    0,
  );
}

export function getDataStatus(
  availableIntervals: number,
  expectedIntervals: number,
): EnergyDataStatus {
  if (availableIntervals === 0) {
    return 'unavailable';
  }

  if (availableIntervals < expectedIntervals) {
    return 'partial';
  }

  return 'complete';
}

export function getExpectedIntervals(
  from: string,
  to: string,
): number {
  const durationMs = Date.parse(to) - Date.parse(from);

  return Math.max(
    0,
    Math.round(durationMs / INTERVAL_MS),
  );
}

export function getAnalysisStartDate(
  startDate?: string,
): DateTime {
  if (startDate === undefined) {
    return DateTime.now()
      .setZone(env.APP_TIMEZONE)
      .startOf('day');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new CarbonApiError(
      'INVALID_DATE_RANGE',
      'The start date must use the YYYY-MM-DD format.',
      400,
    );
  }

  const date = DateTime.fromISO(startDate, {
    zone: env.APP_TIMEZONE,
  });

  if (!date.isValid) {
    throw new CarbonApiError(
      'INVALID_DATE_RANGE',
      'The supplied start date is invalid.',
      400,
    );
  }

  return date.startOf('day');
}

export function createEnergyDateRange(
  startDate: DateTime,
  days: number,
): EnergyDateRange {
  return {
    from: startDate.toUTC().toJSDate().toISOString(),
    to: startDate
      .plus({ days })
      .toUTC()
      .toJSDate()
      .toISOString(),
  };
}

export function calculateDailyEnergyMix(
  intervals: GenerationInterval[],
  day: DateTime,
): DailyEnergyMix {
  const dayStart = day.startOf('day');

  const dayEnd = dayStart.plus({ days: 1 });

  const range = createEnergyDateRange(dayStart, 1);

  const fromMs = dayStart.toMillis();
  const toMs = dayEnd.toMillis();

  const expectedIntervals = getExpectedIntervals(
    range.from,
    range.to,
  );

  const uniqueIntervals = new Map<
    number,
    GenerationInterval
  >();

  for (const interval of intervals) {
    const start = Date.parse(interval.from);
    const end = Date.parse(interval.to);

    if (
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= fromMs &&
      end <= toMs &&
      end - start === INTERVAL_MS &&
      start % INTERVAL_MS === 0 &&
      !uniqueIntervals.has(start)
    ) {
      uniqueIntervals.set(start, interval);
    }
  }

  const dailyIntervals = [...uniqueIntervals.values()];

  const availableIntervals = dailyIntervals.length;

  const missingIntervals = Math.max(
    0,
    expectedIntervals - availableIntervals,
  );

  const coveragePercentage =
    expectedIntervals > 0
      ? roundPercentage(
          (availableIntervals / expectedIntervals) * 100,
        )
      : 0;

  const status = getDataStatus(
    availableIntervals,
    expectedIntervals,
  );

  const sourceTotals = new Map<string, number>();

  let cleanEnergyTotal = 0;

  for (const interval of dailyIntervals) {
    cleanEnergyTotal += getCleanEnergyPercentage(interval);

    for (const entry of interval.generationmix) {
      const fuel = entry.fuel.toLowerCase();

      const previousTotal = sourceTotals.get(fuel) ?? 0;

      sourceTotals.set(
        fuel,
        previousTotal + entry.perc,
      );
    }
  }

  const sources: EnergySourceAverage[] =
    availableIntervals > 0
      ? [...sourceTotals.entries()]
          .map(([fuel, total]) => ({
            fuel,
            percentage: roundPercentage(
              total / availableIntervals,
            ),
            isClean: isCleanEnergySource(fuel),
          }))
          .sort(
            (first, second) =>
              second.percentage - first.percentage ||
              first.fuel.localeCompare(second.fuel),
          )
      : [];

  const cleanEnergyPercentage =
    availableIntervals > 0
      ? roundPercentage(
          cleanEnergyTotal / availableIntervals,
        )
      : null;

  return {
    date: dayStart.toFormat('yyyy-MM-dd'),
    from: range.from,
    to: range.to,
    sources,
    cleanEnergyPercentage,
    expectedIntervals,
    availableIntervals,
    missingIntervals,
    coveragePercentage,
    status,
  };
}

export function findCleanestDay(
  days: DailyEnergyMix[],
): string | null {
  const availableDays = days.filter(
    (day) => day.cleanEnergyPercentage !== null,
  );

  const completeDays = availableDays.filter(
    (day) => day.status === 'complete',
  );

  const candidates =
    completeDays.length > 0
      ? completeDays
      : availableDays;

  const rankedDays = [...candidates].sort(
    (first, second) =>
      (second.cleanEnergyPercentage ?? 0) -
        (first.cleanEnergyPercentage ?? 0) ||
      second.coveragePercentage -
        first.coveragePercentage ||
      first.date.localeCompare(second.date),
  );

  return rankedDays[0]?.date ?? null;
}

export async function getEnergyMix(
  startDate?: string,
): Promise<EnergyMixResult> {
  const analysisStart = getAnalysisStartDate(startDate);

  const range = createEnergyDateRange(
    analysisStart,
    ANALYSIS_DAYS,
  );

  const intervals = await fetchGenerationMix(range);

  const days: DailyEnergyMix[] = [];

  for (
    let dayOffset = 0;
    dayOffset < ANALYSIS_DAYS;
    dayOffset += 1
  ) {
    const day = analysisStart.plus({
      days: dayOffset,
    });

    days.push(
      calculateDailyEnergyMix(intervals, day),
    );
  }

  const expectedIntervals = days.reduce(
    (total, day) => total + day.expectedIntervals,
    0,
  );

  const availableIntervals = days.reduce(
    (total, day) => total + day.availableIntervals,
    0,
  );

  return {
    range,
    timezone: env.APP_TIMEZONE,
    days,
    cleanestDay: findCleanestDay(days),
    status: getDataStatus(
      availableIntervals,
      expectedIntervals,
    ),
    fetchedAt: new Date().toISOString(),
  };
}
