
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  fetchGenerationMix,
} from './carbon.service.js';

import {
  calculateJourneyEnergyForecast,
  getJourneyEnergyForecast,
  clearJourneyEnergyCache,
  getJourneyEnergyCacheStatus,
} from './journey-energy.service.js';

import type {
  GenerationInterval,
} from '../types/energy.types.js';

// ============================================
// MOCKS
// ============================================

vi.mock('./carbon.service.js', () => ({
  fetchGenerationMix: vi.fn(),
}));

const fetchGenerationMixMock =
  vi.mocked(fetchGenerationMix);

const INTERVAL_MS = 30 * 60 * 1000;

const FIXED_NOW =
  '2026-12-01T10:00:00.000Z';

// ============================================
// TEST FIXTURES
// ============================================

function createInterval(
  from: string,
  cleanPercentage = 60,
): GenerationInterval {
  const startsAt = Date.parse(from);

  return {
    from: new Date(startsAt).toISOString(),

    to: new Date(
      startsAt + INTERVAL_MS,
    ).toISOString(),

    generationmix: [
      {
        fuel: 'wind',
        perc: cleanPercentage,
      },
      {
        fuel: 'gas',
        perc: 100 - cleanPercentage,
      },
    ],
  };
}

function createDayIntervals(
  day: string,
  cleanPercentage = 60,
): GenerationInterval[] {
  const start = Date.parse(
    `${day}T00:00:00.000Z`,
  );

  return Array.from(
    { length: 48 },
    (_, index) =>
      createInterval(
        new Date(
          start + index * INTERVAL_MS,
        ).toISOString(),

        cleanPercentage,
      ),
  );
}

// ============================================
// TEST LIFECYCLE
// ============================================

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(FIXED_NOW));

  clearJourneyEnergyCache();

  fetchGenerationMixMock.mockReset();
  fetchGenerationMixMock.mockResolvedValue([]);
});

afterEach(() => {
  clearJourneyEnergyCache();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ============================================
// TIME-WEIGHTED ENERGY CALCULATIONS
// ============================================

describe('Journey energy calculations', () => {
  it('calculates a single complete interval', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          60,
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T14:30:00Z',
    );

    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);

    expect(result.coveragePercentage).toBe(100);
    expect(result.expectedIntervals).toBe(1);
    expect(result.availableIntervals).toBe(1);
  });

  it('calculates the average of complete intervals', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          30,
        ),
        createInterval(
          '2026-12-01T14:30:00Z',
          70,
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(50);

    expect(result.status).toBe('complete');
  });

  it('weights intervals by actual charging duration', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          30,
        ),
        createInterval(
          '2026-12-01T14:30:00Z',
          75,
        ),
      ],

      '2026-12-01T14:20:00Z',
      '2026-12-01T14:50:00Z',
    );

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);

    expect(result.coveragePercentage).toBe(100);
    expect(result.expectedIntervals).toBe(2);
    expect(result.availableIntervals).toBe(2);
  });

  it('supports charging shorter than one interval', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          80,
        ),
      ],

      '2026-12-01T14:05:00Z',
      '2026-12-01T14:15:00Z',
    );

    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(80);
  });

  it('recognises all supported clean energy sources', () => {
    const interval: GenerationInterval = {
      from: '2026-12-01T14:00:00Z',
      to: '2026-12-01T14:30:00Z',

      generationmix: [
        { fuel: 'wind', perc: 20 },
        { fuel: 'solar', perc: 10 },
        { fuel: 'hydro', perc: 5 },
        { fuel: 'nuclear', perc: 15 },
        { fuel: 'biomass', perc: 10 },
        { fuel: 'gas', perc: 30 },
        { fuel: 'imports', perc: 10 },
      ],
    };

    const result = calculateJourneyEnergyForecast(
      [interval],

      interval.from,
      interval.to,
    );

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);
  });

  it('supports zero percent clean energy', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          0,
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T14:30:00Z',
    );

    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(0);
  });

  it('supports one hundred percent clean energy', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          100,
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T14:30:00Z',
    );

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(100);
  });
});

// ============================================
// MISSING AND INVALID DATA
// ============================================

describe('Journey energy coverage', () => {
  it('reports unavailable forecasts without inventing data', () => {
    const result = calculateJourneyEnergyForecast(
      [],

      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    expect(result.status).toBe('unavailable');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBeNull();

    expect(result.coveragePercentage).toBe(0);
    expect(result.expectedIntervals).toBe(2);
    expect(result.availableIntervals).toBe(0);
  });

  it('reports partially available forecasts', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          70,
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    expect(result.status).toBe('partial');
    expect(result.coveragePercentage).toBe(50);

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(70);
  });

  it('weights partial coverage by actual duration', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
          60,
        ),
      ],

      '2026-12-01T14:20:00Z',
      '2026-12-01T14:50:00Z',
    );

    expect(result.status).toBe('partial');
    expect(result.coveragePercentage).toBe(33.33);
  });

  it('does not count duplicate intervals twice', () => {
    const interval = createInterval(
      '2026-12-01T14:00:00Z',
      60,
    );

    const result = calculateJourneyEnergyForecast(
      [
        interval,
        interval,
        interval,
      ],

      interval.from,
      interval.to,
    );

    expect(result.availableIntervals).toBe(1);
    expect(result.coveragePercentage).toBe(100);
  });

  it('ignores intervals outside the charging window', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T13:30:00Z',
          10,
        ),
        createInterval(
          '2026-12-01T14:00:00Z',
          70,
        ),
        createInterval(
          '2026-12-01T14:30:00Z',
          90,
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T14:30:00Z',
    );

    expect(result.availableIntervals).toBe(1);

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(70);
  });

  it('rejects malformed energy intervals', () => {
    const valid = createInterval(
      '2026-12-01T14:00:00Z',
    );

    const invalid: GenerationInterval = {
      ...valid,
      to: '2026-12-01T14:15:00Z',
    };

    const result = calculateJourneyEnergyForecast(
      [invalid],

      '2026-12-01T14:00:00Z',
      '2026-12-01T14:30:00Z',
    );

    expect(result.status).toBe('unavailable');
  });

  it('ignores intervals not aligned to half-hour boundaries', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:05:00Z',
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    expect(result.availableIntervals).toBe(0);
  });

  it('preserves the forecast retrieval timestamp', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T14:00:00Z',
        ),
      ],

      '2026-12-01T14:00:00Z',
      '2026-12-01T14:30:00Z',

      FIXED_NOW,
    );

    expect(result.fetchedAt).toBe(FIXED_NOW);
  });
});

// ============================================
// DATE AND TIME HANDLING
// ============================================

describe('Journey energy date handling', () => {
  it('supports charging across midnight', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-12-01T23:30:00Z',
          40,
        ),
        createInterval(
          '2026-12-02T00:00:00Z',
          80,
        ),
      ],

      '2026-12-01T23:45:00Z',
      '2026-12-02T00:15:00Z',
    );

    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);
  });

  it('supports the spring GMT to BST transition', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-03-29T00:30:00Z',
          40,
        ),
        createInterval(
          '2026-03-29T01:00:00Z',
          80,
        ),
      ],

      '2026-03-29T00:30:00+00:00',
      '2026-03-29T02:30:00+01:00',
    );

    expect(result.expectedIntervals).toBe(2);
    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);
  });

  it('supports the autumn BST to GMT transition', () => {
    const result = calculateJourneyEnergyForecast(
      [
        createInterval(
          '2026-10-25T00:30:00Z',
          40,
        ),
        createInterval(
          '2026-10-25T01:00:00Z',
          80,
        ),
      ],

      '2026-10-25T01:30:00+01:00',
      '2026-10-25T01:30:00+00:00',
    );

    expect(result.expectedIntervals).toBe(2);
    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);
  });

  it('handles zero-duration charging windows', () => {
    const result = calculateJourneyEnergyForecast(
      [],

      '2026-12-01T14:15:00Z',
      '2026-12-01T14:15:00Z',
    );

    expect(result.status).toBe('unavailable');
    expect(result.expectedIntervals).toBe(0);
  });

  it('rejects reversed charging windows', () => {
    expect(() =>
      calculateJourneyEnergyForecast(
        [],

        '2026-12-01T15:00:00Z',
        '2026-12-01T14:00:00Z',
      ),
    ).toThrow(RangeError);
  });

  it('rejects invalid timestamps', () => {
    expect(() =>
      calculateJourneyEnergyForecast(
        [],
        'invalid-date',
        '2026-12-01T14:00:00Z',
      ),
    ).toThrow(RangeError);
  });

  it('rejects charging windows exceeding 48 hours', () => {
    expect(() =>
      calculateJourneyEnergyForecast(
        [],

        '2026-12-01T14:00:00Z',
        '2026-12-04T14:00:00Z',
      ),
    ).toThrow(RangeError);
  });
});

// ============================================
// FORECAST RETRIEVAL
// ============================================

describe('Journey forecast retrieval', () => {
  it('retrieves and evaluates daily forecast data', async () => {
    fetchGenerationMixMock.mockResolvedValue(
      createDayIntervals('2026-12-01'),
    );

    const result = await getJourneyEnergyForecast(
      '2026-12-01T14:15:00Z',
      '2026-12-01T14:45:00Z',
    );

    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);

    expect(
      fetchGenerationMixMock,
    ).toHaveBeenCalledWith({
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-02T00:00:00.000Z',
    });
  });

  it('avoids requests outside the forecast horizon', async () => {
    const result = await getJourneyEnergyForecast(
      '2026-12-10T14:00:00Z',
      '2026-12-10T15:00:00Z',
    );

    expect(result.status).toBe('unavailable');

    expect(
      fetchGenerationMixMock,
    ).not.toHaveBeenCalled();
  });

  it('reports partial data at the forecast horizon', async () => {
    fetchGenerationMixMock.mockResolvedValue(
      createDayIntervals('2026-12-03'),
    );

    const result = await getJourneyEnergyForecast(
      '2026-12-03T09:30:00Z',
      '2026-12-03T10:30:00Z',
    );

    expect(result.status).toBe('partial');
    expect(result.coveragePercentage).toBe(50);
    expect(result.expectedIntervals).toBe(2);
    expect(result.availableIntervals).toBe(1);
  });

  it('avoids requests for zero-duration charging', async () => {
    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T14:00:00Z',
    );

    expect(
      fetchGenerationMixMock,
    ).not.toHaveBeenCalled();
  });

  it('handles provider failures gracefully', async () => {
    fetchGenerationMixMock.mockRejectedValue(
      new Error('Provider unavailable'),
    );

    const result = await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    expect(result.status).toBe('unavailable');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBeNull();
  });

  it('retrieves two daily forecasts across midnight', async () => {
    fetchGenerationMixMock
      .mockResolvedValueOnce(
        createDayIntervals('2026-12-01', 40),
      )
      .mockResolvedValueOnce(
        createDayIntervals('2026-12-02', 80),
      );

    const result = await getJourneyEnergyForecast(
      '2026-12-01T23:45:00Z',
      '2026-12-02T00:15:00Z',
    );

    expect(result.status).toBe('complete');

    expect(
      result.averageCleanEnergyPercentage,
    ).toBe(60);

    expect(
      fetchGenerationMixMock,
    ).toHaveBeenCalledTimes(2);
  });
});

// ============================================
// FORECAST CACHE
// ============================================

describe('Journey forecast cache', () => {
  it('reuses cached data for different charging windows', async () => {
    fetchGenerationMixMock.mockResolvedValue(
      createDayIntervals('2026-12-01'),
    );

    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    await getJourneyEnergyForecast(
      '2026-12-01T16:00:00Z',
      '2026-12-01T17:00:00Z',
    );

    expect(
      fetchGenerationMixMock,
    ).toHaveBeenCalledTimes(1);

    expect(
      getJourneyEnergyCacheStatus(),
    ).toEqual({
      cachedDays: 1,
      pendingRequests: 0,
    });
  });

  it('deduplicates simultaneous daily forecast requests', async () => {
    fetchGenerationMixMock.mockResolvedValue(
      createDayIntervals('2026-12-01'),
    );

    const results = await Promise.all([
      getJourneyEnergyForecast(
        '2026-12-01T14:00:00Z',
        '2026-12-01T15:00:00Z',
      ),

      getJourneyEnergyForecast(
        '2026-12-01T15:00:00Z',
        '2026-12-01T16:00:00Z',
      ),

      getJourneyEnergyForecast(
        '2026-12-01T16:00:00Z',
        '2026-12-01T17:00:00Z',
      ),
    ]);

    expect(
      fetchGenerationMixMock,
    ).toHaveBeenCalledTimes(1);

    expect(
      results.every(
        (result) => result.status === 'complete',
      ),
    ).toBe(true);
  });

  it('refreshes expired successful forecasts', async () => {
    fetchGenerationMixMock.mockResolvedValue(
      createDayIntervals('2026-12-01'),
    );

    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    vi.setSystemTime(
      new Date('2026-12-01T10:06:00Z'),
    );

    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    expect(
      fetchGenerationMixMock,
    ).toHaveBeenCalledTimes(2);
  });

  it('temporarily caches empty forecasts', async () => {
    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    await getJourneyEnergyForecast(
      '2026-12-01T15:00:00Z',
      '2026-12-01T16:00:00Z',
    );

    expect(
      fetchGenerationMixMock,
    ).toHaveBeenCalledTimes(1);
  });

  it('retries unavailable forecasts after one minute', async () => {
    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    vi.setSystemTime(
      new Date('2026-12-01T10:02:00Z'),
    );

    fetchGenerationMixMock.mockResolvedValue(
      createDayIntervals('2026-12-01'),
    );

    const result = await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    expect(
      fetchGenerationMixMock,
    ).toHaveBeenCalledTimes(2);

    expect(result.status).toBe('complete');
  });

  it('removes expired cache entries', async () => {
    fetchGenerationMixMock.mockResolvedValue(
      createDayIntervals('2026-12-01'),
    );

    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    vi.setSystemTime(
      new Date('2026-12-01T10:06:00Z'),
    );

    expect(
      getJourneyEnergyCacheStatus().cachedDays,
    ).toBe(0);
  });

  it('supports explicit cache clearing', async () => {
    await getJourneyEnergyForecast(
      '2026-12-01T14:00:00Z',
      '2026-12-01T15:00:00Z',
    );

    clearJourneyEnergyCache();

    expect(
      getJourneyEnergyCacheStatus(),
    ).toEqual({
      cachedDays: 0,
      pendingRequests: 0,
    });
  });
});
