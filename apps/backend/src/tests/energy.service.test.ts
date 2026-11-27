
import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';

import {
  calculateDailyEnergyMix,
  createEnergyDateRange,
  findCleanestDay,
  getAnalysisStartDate,
  getCleanEnergyPercentage,
  getDataStatus,
  getExpectedIntervals,
  isCleanEnergySource,
  roundPercentage,
} from '../services/energy.service.js';

import type {
  GenerationInterval,
  GenerationMixEntry,
} from '../types/energy.types.js';

const TIMEZONE = 'Europe/London';

const day = DateTime.fromISO('2026-11-28', {
  zone: TIMEZONE,
});

function createInterval(
  from: string,
  generationmix: GenerationMixEntry[],
): GenerationInterval {
  const start = DateTime.fromISO(from, {
    zone: 'utc',
  });

  return {
    from: start.toJSDate().toISOString(),
    to: start
      .plus({ minutes: 30 })
      .toJSDate()
      .toISOString(),
    generationmix,
  };
}

function createDayIntervals(
  date: DateTime,
  cleanPercentage: number,
  limit?: number,
): GenerationInterval[] {
  const range = createEnergyDateRange(date, 1);

  const expected = getExpectedIntervals(
    range.from,
    range.to,
  );

  const count = Math.min(
    limit ?? expected,
    expected,
  );

  return Array.from(
    { length: count },
    (_, index) =>
      createInterval(
        date
          .startOf('day')
          .plus({ minutes: index * 30 })
          .toJSDate()
          .toISOString(),
        [
          { fuel: 'wind', perc: cleanPercentage },
          { fuel: 'gas', perc: 100 - cleanPercentage },
        ],
      ),
  );
}

describe('Energy service utilities', () => {
  it('recognises all required clean energy sources', () => {
    for (const fuel of [
      'biomass',
      'nuclear',
      'hydro',
      'wind',
      'solar',
    ]) {
      expect(isCleanEnergySource(fuel)).toBe(true);
    }
  });

  it('excludes non-clean and unknown energy sources', () => {
    for (const fuel of [
      'coal',
      'gas',
      'imports',
      'other',
      'unknown',
    ]) {
      expect(isCleanEnergySource(fuel)).toBe(false);
    }
  });

  it('recognises fuel names regardless of letter case', () => {
    expect(isCleanEnergySource('WIND')).toBe(true);
    expect(isCleanEnergySource('Nuclear')).toBe(true);
    expect(isCleanEnergySource('GAS')).toBe(false);
  });

  it('calculates clean energy using the required sources', () => {
    const interval = createInterval(
      '2026-11-28T00:00:00Z',
      [
        { fuel: 'biomass', perc: 6.8 },
        { fuel: 'coal', perc: 0 },
        { fuel: 'imports', perc: 9.7 },
        { fuel: 'gas', perc: 30.8 },
        { fuel: 'nuclear', perc: 14.3 },
        { fuel: 'other', perc: 0 },
        { fuel: 'hydro', perc: 0 },
        { fuel: 'solar', perc: 0 },
        { fuel: 'wind', perc: 38.4 },
      ],
    );

    expect(
      getCleanEnergyPercentage(interval),
    ).toBeCloseTo(59.5, 2);
  });

  it('rounds percentages to two decimal places', () => {
    expect(roundPercentage(57.4567)).toBe(57.46);
    expect(roundPercentage(57.4512)).toBe(57.45);
  });

  it('identifies data completeness correctly', () => {
    expect(getDataStatus(48, 48)).toBe('complete');
    expect(getDataStatus(45, 48)).toBe('partial');
    expect(getDataStatus(0, 48)).toBe('unavailable');
  });

  it('accepts a valid analysis start date', () => {
    const date = getAnalysisStartDate('2026-11-28');

    expect(date.toISODate()).toBe('2026-11-28');
    expect(date.zoneName).toBe(TIMEZONE);
    expect(date.hour).toBe(0);
  });

  it('rejects invalid analysis dates', () => {
    expect(() =>
      getAnalysisStartDate('2026-02-30'),
    ).toThrow();

    expect(() =>
      getAnalysisStartDate('28/11/2026'),
    ).toThrow();
  });

  it('creates a three-day analysis range', () => {
    const range = createEnergyDateRange(day, 3);

    expect(range).toEqual({
      from: '2026-11-28T00:00:00.000Z',
      to: '2026-12-01T00:00:00.000Z',
    });

    expect(
      getExpectedIntervals(range.from, range.to),
    ).toBe(144);
  });
});

describe('Daily energy mix calculations', () => {
  it('calculates averages for individual energy sources', () => {
    const intervals = [
      createInterval(
        '2026-11-28T00:00:00Z',
        [
          { fuel: 'wind', perc: 60 },
          { fuel: 'nuclear', perc: 10 },
          { fuel: 'gas', perc: 30 },
        ],
      ),
      createInterval(
        '2026-11-28T00:30:00Z',
        [
          { fuel: 'wind', perc: 40 },
          { fuel: 'nuclear', perc: 20 },
          { fuel: 'gas', perc: 40 },
        ],
      ),
    ];

    const result = calculateDailyEnergyMix(
      intervals,
      day,
    );

    expect(result.sources).toEqual([
      {
        fuel: 'wind',
        percentage: 50,
        isClean: true,
      },
      {
        fuel: 'gas',
        percentage: 35,
        isClean: false,
      },
      {
        fuel: 'nuclear',
        percentage: 15,
        isClean: true,
      },
    ]);

    expect(result.cleanEnergyPercentage).toBe(65);
  });

  it('recognises a complete day containing 48 intervals', () => {
    const result = calculateDailyEnergyMix(
      createDayIntervals(day, 75),
      day,
    );

    expect(result.expectedIntervals).toBe(48);
    expect(result.availableIntervals).toBe(48);
    expect(result.missingIntervals).toBe(0);
    expect(result.coveragePercentage).toBe(100);
    expect(result.cleanEnergyPercentage).toBe(75);
    expect(result.status).toBe('complete');
  });

  it('calculates coverage for a partially available day', () => {
    const result = calculateDailyEnergyMix(
      createDayIntervals(day, 68, 45),
      day,
    );

    expect(result.expectedIntervals).toBe(48);
    expect(result.availableIntervals).toBe(45);
    expect(result.missingIntervals).toBe(3);
    expect(result.coveragePercentage).toBe(93.75);
    expect(result.cleanEnergyPercentage).toBe(68);
    expect(result.status).toBe('partial');
  });

  it('returns null instead of fabricating unavailable data', () => {
    const result = calculateDailyEnergyMix([], day);

    expect(result.sources).toEqual([]);
    expect(result.cleanEnergyPercentage).toBeNull();
    expect(result.availableIntervals).toBe(0);
    expect(result.missingIntervals).toBe(48);
    expect(result.coveragePercentage).toBe(0);
    expect(result.status).toBe('unavailable');
  });

  it('treats an absent fuel as zero within valid intervals', () => {
    const intervals = [
      createInterval(
        '2026-11-28T00:00:00Z',
        [
          { fuel: 'wind', perc: 50 },
          { fuel: 'solar', perc: 20 },
          { fuel: 'gas', perc: 30 },
        ],
      ),
      createInterval(
        '2026-11-28T00:30:00Z',
        [
          { fuel: 'wind', perc: 50 },
          { fuel: 'gas', perc: 50 },
        ],
      ),
    ];

    const result = calculateDailyEnergyMix(
      intervals,
      day,
    );

    const solar = result.sources.find(
      (source) => source.fuel === 'solar',
    );

    expect(solar?.percentage).toBe(10);
    expect(result.cleanEnergyPercentage).toBe(60);
  });

  it('does not count duplicate intervals twice', () => {
    const intervals = createDayIntervals(day, 70, 2);

    const result = calculateDailyEnergyMix(
      [...intervals, ...intervals],
      day,
    );

    expect(result.availableIntervals).toBe(2);
    expect(result.cleanEnergyPercentage).toBe(70);
  });

  it('excludes intervals belonging to other days', () => {
    const intervals = [
      ...createDayIntervals(day.minus({ days: 1 }), 20),
      ...createDayIntervals(day, 70),
      ...createDayIntervals(day.plus({ days: 1 }), 90),
    ];

    const result = calculateDailyEnergyMix(
      intervals,
      day,
    );

    expect(result.availableIntervals).toBe(48);
    expect(result.cleanEnergyPercentage).toBe(70);
  });

  it('handles the 23-hour UK daylight saving transition', () => {
    const springDay = DateTime.fromISO(
      '2026-03-29',
      { zone: TIMEZONE },
    );

    const result = calculateDailyEnergyMix(
      createDayIntervals(springDay, 60),
      springDay,
    );

    expect(result.expectedIntervals).toBe(46);
    expect(result.availableIntervals).toBe(46);
    expect(result.coveragePercentage).toBe(100);
    expect(result.status).toBe('complete');
  });

  it('handles the 25-hour UK daylight saving transition', () => {
    const autumnDay = DateTime.fromISO(
      '2026-10-25',
      { zone: TIMEZONE },
    );

    const result = calculateDailyEnergyMix(
      createDayIntervals(autumnDay, 60),
      autumnDay,
    );

    expect(result.expectedIntervals).toBe(50);
    expect(result.availableIntervals).toBe(50);
    expect(result.coveragePercentage).toBe(100);
    expect(result.status).toBe('complete');
  });

  it('excludes intervals with invalid duration or alignment', () => {
    const valid = createDayIntervals(day, 60, 1);

    const invalid: GenerationInterval[] = [
      {
        from: '2026-11-28T01:00:00.000Z',
        to: '2026-11-28T02:00:00.000Z',
        generationmix: [
          { fuel: 'wind', perc: 100 },
        ],
      },
      createInterval(
        '2026-11-28T02:15:00Z',
        [{ fuel: 'wind', perc: 100 }],
      ),
    ];

    const result = calculateDailyEnergyMix(
      [...valid, ...invalid],
      day,
    );

    expect(result.availableIntervals).toBe(1);
    expect(result.cleanEnergyPercentage).toBe(60);
  });
});

describe('Cleanest day selection', () => {
  it('selects the cleanest complete day', () => {
    const secondDay = day.plus({ days: 1 });
    const thirdDay = day.plus({ days: 2 });

    const days = [
      calculateDailyEnergyMix(
        createDayIntervals(day, 55),
        day,
      ),
      calculateDailyEnergyMix(
        createDayIntervals(secondDay, 80),
        secondDay,
      ),
      calculateDailyEnergyMix(
        createDayIntervals(thirdDay, 65),
        thirdDay,
      ),
    ];

    expect(findCleanestDay(days)).toBe(
      '2026-11-29',
    );
  });

  it('prioritises complete data over partial data', () => {
    const secondDay = day.plus({ days: 1 });

    const days = [
      calculateDailyEnergyMix(
        createDayIntervals(day, 70),
        day,
      ),
      calculateDailyEnergyMix(
        createDayIntervals(secondDay, 95, 10),
        secondDay,
      ),
    ];

    expect(findCleanestDay(days)).toBe(
      '2026-11-28',
    );
  });

  it('compares partial days when no complete day exists', () => {
    const secondDay = day.plus({ days: 1 });

    const days = [
      calculateDailyEnergyMix(
        createDayIntervals(day, 60, 20),
        day,
      ),
      calculateDailyEnergyMix(
        createDayIntervals(secondDay, 75, 20),
        secondDay,
      ),
    ];

    expect(findCleanestDay(days)).toBe(
      '2026-11-29',
    );
  });

  it('prefers higher coverage when percentages are equal', () => {
    const secondDay = day.plus({ days: 1 });

    const days = [
      calculateDailyEnergyMix(
        createDayIntervals(day, 75, 10),
        day,
      ),
      calculateDailyEnergyMix(
        createDayIntervals(secondDay, 75, 40),
        secondDay,
      ),
    ];

    expect(findCleanestDay(days)).toBe(
      '2026-11-29',
    );
  });

  it('prefers the earliest date when results are equal', () => {
    const secondDay = day.plus({ days: 1 });

    const days = [
      calculateDailyEnergyMix(
        createDayIntervals(secondDay, 75),
        secondDay,
      ),
      calculateDailyEnergyMix(
        createDayIntervals(day, 75),
        day,
      ),
    ];

    expect(findCleanestDay(days)).toBe(
      '2026-11-28',
    );
  });

  it('returns null when no energy data is available', () => {
    const days = [
      calculateDailyEnergyMix([], day),
      calculateDailyEnergyMix(
        [],
        day.plus({ days: 1 }),
      ),
    ];

    expect(findCleanestDay(days)).toBeNull();
    expect(findCleanestDay([])).toBeNull();
  });
});
