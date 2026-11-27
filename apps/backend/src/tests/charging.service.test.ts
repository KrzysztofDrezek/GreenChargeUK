
import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';

import {
  calculateBestChargingWindow,
} from '../services/charging.service.js';

import {
  createEnergyDateRange,
} from '../services/energy.service.js';

import type {
  EnergyDateRange,
  GenerationInterval,
} from '../types/energy.types.js';

const INTERVAL_MS = 30 * 60 * 1000;

const range: EnergyDateRange = {
  from: '2026-11-28T00:00:00.000Z',
  to: '2026-11-30T00:00:00.000Z',
};

const nowMs = Date.parse(
  '2026-11-27T19:00:00.000Z',
);

function createIntervals(
  percentages: number[],
  start = range.from,
): GenerationInterval[] {
  const startMs = Date.parse(start);

  return percentages.map((percentage, index) => ({
    from: new Date(
      startMs + index * INTERVAL_MS,
    ).toISOString(),

    to: new Date(
      startMs + (index + 1) * INTERVAL_MS,
    ).toISOString(),

    generationmix: [
      { fuel: 'wind', perc: percentage },
      { fuel: 'gas', perc: 100 - percentage },
    ],
  }));
}

describe('Charging duration validation', () => {
  it.each([1, 2, 3, 4, 5, 6])(
    'accepts a charging duration of %i hours',
    (duration) => {
      const intervals = createIntervals(
        Array.from({ length: 12 }, () => 75),
      );

      const result = calculateBestChargingWindow(
        intervals,
        range,
        duration,
        nowMs,
      );

      expect(result.bestWindow).not.toBeNull();

      expect(
        result.bestWindow?.durationHours,
      ).toBe(duration);

      expect(
        result.bestWindow?.intervalCount,
      ).toBe(duration * 2);

      expect(
        result.bestWindow?.averageCleanEnergyPercentage,
      ).toBe(75);
    },
  );

  it.each([-1, 0, 1.5, 6.5, 7, NaN, Infinity])(
    'rejects an invalid charging duration of %s',
    (duration) => {
      expect(() =>
        calculateBestChargingWindow(
          [],
          range,
          duration,
          nowMs,
        ),
      ).toThrow(
        'Charging duration must be a whole number between 1 and 6 hours.',
      );
    },
  );
});

describe('Best charging window calculations', () => {
  it('finds the window with the highest clean energy average', () => {
    const intervals = createIntervals([
      20, 30, 40, 90, 100, 80, 70, 10,
    ]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      2,
      nowMs,
    );

    expect(result.bestWindow).toEqual({
      from: '2026-11-28T01:30:00.000Z',
      to: '2026-11-28T03:30:00.000Z',
      durationHours: 2,
      averageCleanEnergyPercentage: 85,
      intervalCount: 4,
    });

    expect(result.evaluatedWindows).toBe(5);
  });

  it('calculates a three-hour window from six intervals', () => {
    const intervals = createIntervals([
      50, 60, 70, 80, 90, 100,
    ]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      3,
      nowMs,
    );

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(75);

    expect(
      result.bestWindow?.intervalCount,
    ).toBe(6);

    expect(result.evaluatedWindows).toBe(1);
  });

  it('selects the earliest window when averages are equal', () => {
    const intervals = createIntervals([
      80, 80, 80, 80, 80, 80,
    ]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      nowMs,
    );

    expect(result.bestWindow?.from).toBe(
      range.from,
    );

    expect(result.evaluatedWindows).toBe(5);
  });

  it('rounds the final average to two decimal places', () => {
    const intervals = createIntervals([
      60.123, 70.456,
    ]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      nowMs,
    );

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(65.29);
  });

  it('allows a charging window with zero clean energy', () => {
    const intervals = createIntervals([0, 0]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      nowMs,
    );

    expect(result.bestWindow).not.toBeNull();

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(0);
  });

  it('calculates the average using all five clean energy sources', () => {
    const intervals = createIntervals([0, 0]).map(
      (interval) => ({
        ...interval,
        generationmix: [
          { fuel: 'biomass', perc: 10 },
          { fuel: 'nuclear', perc: 20 },
          { fuel: 'hydro', perc: 5 },
          { fuel: 'wind', perc: 25 },
          { fuel: 'solar', perc: 10 },
          { fuel: 'gas', perc: 30 },
        ],
      }),
    );

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      nowMs,
    );

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(70);
  });
});

describe('Charging windows across calendar boundaries', () => {
  it('finds a charging window crossing midnight', () => {
    const intervals = createIntervals(
      [70, 80, 90, 100, 90, 80],
      '2026-11-28T22:30:00.000Z',
    );

    const result = calculateBestChargingWindow(
      intervals,
      range,
      3,
      nowMs,
    );

    expect(result.bestWindow).toEqual({
      from: '2026-11-28T22:30:00.000Z',
      to: '2026-11-29T01:30:00.000Z',
      durationHours: 3,
      averageCleanEnergyPercentage: 85,
      intervalCount: 6,
    });
  });

  it('handles the UK spring daylight saving transition', () => {
    const day = DateTime.fromISO(
      '2026-03-29',
      { zone: 'Europe/London' },
    );

    const springRange = createEnergyDateRange(
      day,
      1,
    );

    const intervals = createIntervals(
      [70, 70, 70, 70],
      springRange.from,
    );

    const result = calculateBestChargingWindow(
      intervals,
      springRange,
      2,
      Date.parse('2026-03-28T00:00:00Z'),
    );

    expect(result.expectedIntervals).toBe(46);
    expect(result.bestWindow?.durationHours).toBe(2);

    expect(result.bestWindow?.from).toBe(
      '2026-03-29T00:00:00.000Z',
    );

    expect(result.bestWindow?.to).toBe(
      '2026-03-29T02:00:00.000Z',
    );
  });

  it('handles the UK autumn daylight saving transition', () => {
    const day = DateTime.fromISO(
      '2026-10-25',
      { zone: 'Europe/London' },
    );

    const autumnRange = createEnergyDateRange(
      day,
      1,
    );

    const intervals = createIntervals(
      [80, 80, 80, 80, 80, 80],
      autumnRange.from,
    );

    const result = calculateBestChargingWindow(
      intervals,
      autumnRange,
      3,
      Date.parse('2026-10-24T00:00:00Z'),
    );

    expect(result.expectedIntervals).toBe(50);
    expect(result.bestWindow?.durationHours).toBe(3);
    expect(result.bestWindow?.intervalCount).toBe(6);

    expect(result.bestWindow?.from).toBe(
      '2026-10-24T23:00:00.000Z',
    );

    expect(result.bestWindow?.to).toBe(
      '2026-10-25T02:00:00.000Z',
    );
  });
});

describe('Missing and invalid energy intervals', () => {
  it('returns no recommendation when energy data is unavailable', () => {
    const result = calculateBestChargingWindow(
      [],
      range,
      3,
      nowMs,
    );

    expect(result.bestWindow).toBeNull();
    expect(result.evaluatedWindows).toBe(0);
    expect(result.availableIntervals).toBe(0);
    expect(result.expectedIntervals).toBe(96);
  });

  it('returns no recommendation when too few intervals exist', () => {
    const intervals = createIntervals([
      80, 80, 80, 80, 80,
    ]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      3,
      nowMs,
    );

    expect(result.bestWindow).toBeNull();
    expect(result.evaluatedWindows).toBe(0);
    expect(result.availableIntervals).toBe(5);
  });

  it('does not combine intervals across a missing time slot', () => {
    const intervals = createIntervals([
      90, 90, 90, 90, 90, 90, 90,
    ]).filter((_, index) => index !== 3);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      3,
      nowMs,
    );

    expect(result.availableIntervals).toBe(6);
    expect(result.bestWindow).toBeNull();
    expect(result.evaluatedWindows).toBe(0);
  });

  it('continues searching after a missing interval', () => {
    const intervals = createIntervals([
      100, 100, 100, 100, 60, 70, 80, 90,
    ]).filter((_, index) => index !== 3);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      2,
      nowMs,
    );

    expect(result.bestWindow?.from).toBe(
      '2026-11-28T02:00:00.000Z',
    );

    expect(result.bestWindow?.to).toBe(
      '2026-11-28T04:00:00.000Z',
    );

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(75);
  });

  it('does not count duplicate intervals twice', () => {
    const intervals = createIntervals([70, 80]);

    const result = calculateBestChargingWindow(
      [...intervals, ...intervals],
      range,
      2,
      nowMs,
    );

    expect(result.availableIntervals).toBe(2);
    expect(result.bestWindow).toBeNull();
  });

  it('sorts unordered intervals before calculating windows', () => {
    const intervals = createIntervals([
      50, 60, 80, 90,
    ]).reverse();

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      nowMs,
    );

    expect(result.bestWindow?.from).toBe(
      '2026-11-28T01:00:00.000Z',
    );

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(85);
  });

  it('excludes intervals outside the analysis range', () => {
    const intervals = [
      ...createIntervals(
        [100, 100],
        '2026-11-27T23:00:00.000Z',
      ),
      ...createIntervals([50, 60]),
      ...createIntervals(
        [100, 100],
        range.to,
      ),
    ];

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      nowMs,
    );

    expect(result.availableIntervals).toBe(2);

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(55);
  });

  it('excludes invalid interval durations and alignment', () => {
    const invalid: GenerationInterval[] = [
      {
        from: '2026-11-28T02:00:00.000Z',
        to: '2026-11-28T03:00:00.000Z',
        generationmix: [
          { fuel: 'wind', perc: 100 },
        ],
      },
      {
        from: 'invalid-date',
        to: 'invalid-date',
        generationmix: [
          { fuel: 'wind', perc: 100 },
        ],
      },
      ...createIntervals(
        [100],
        '2026-11-28T03:15:00.000Z',
      ),
    ];

    const intervals = [
      ...createIntervals([60, 70]),
      ...invalid,
    ];

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      nowMs,
    );

    expect(result.availableIntervals).toBe(2);

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(65);
  });
});

describe('Past charging window prevention', () => {
  it('does not recommend a window starting in the past', () => {
    const intervals = createIntervals([
      100, 100, 100, 100, 60, 70, 80, 90,
    ]);

    const currentTime = Date.parse(
      '2026-11-28T01:45:00.000Z',
    );

    const result = calculateBestChargingWindow(
      intervals,
      range,
      2,
      currentTime,
    );

    expect(result.bestWindow?.from).toBe(
      '2026-11-28T02:00:00.000Z',
    );

    expect(
      result.bestWindow?.averageCleanEnergyPercentage,
    ).toBe(75);
  });

  it('allows a window starting exactly at the current time', () => {
    const intervals = createIntervals([80, 90]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      Date.parse(range.from),
    );

    expect(result.bestWindow?.from).toBe(
      range.from,
    );
  });

  it('returns no recommendation when all intervals are in the past', () => {
    const intervals = createIntervals([
      100, 100, 100, 100,
    ]);

    const result = calculateBestChargingWindow(
      intervals,
      range,
      1,
      Date.parse('2026-11-30T00:00:00Z'),
    );

    expect(result.bestWindow).toBeNull();
    expect(result.evaluatedWindows).toBe(0);
  });
});
