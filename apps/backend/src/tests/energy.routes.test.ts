
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import request from 'supertest';

import app from '../app.js';

const INTERVAL_MS = 30 * 60 * 1000;

const FIXED_NOW = new Date(
  '2026-11-27T19:00:00.000Z',
);

function createIntervals(
  start: string,
  count: number,
  cleanPercentage: number,
) {
  const startMs = Date.parse(start);

  return Array.from(
    { length: count },
    (_, index) => ({
      from: new Date(
        startMs + index * INTERVAL_MS,
      ).toISOString(),

      to: new Date(
        startMs + (index + 1) * INTERVAL_MS,
      ).toISOString(),

      generationmix: [
        { fuel: 'wind', perc: cleanPercentage },
        { fuel: 'gas', perc: 100 - cleanPercentage },
      ],
    }),
  );
}

function mockGenerationResponse(data: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ data }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      },
    ),
  );

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
  });

  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GET /api/energy/mix', () => {
  it('returns the default three-day energy mix', async () => {
    mockGenerationResponse([
      ...createIntervals(
        '2026-11-27T00:00:00Z',
        48,
        55,
      ),
      ...createIntervals(
        '2026-11-28T00:00:00Z',
        48,
        80,
      ),
      ...createIntervals(
        '2026-11-29T00:00:00Z',
        48,
        65,
      ),
    ]);

    const response = await request(app)
      .get('/api/energy/mix');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(response.body.data.days).toHaveLength(3);

    expect(response.body.data.range).toEqual({
      from: '2026-11-27T00:00:00.000Z',
      to: '2026-11-30T00:00:00.000Z',
    });

    expect(response.body.data.cleanestDay).toBe(
      '2026-11-28',
    );

    expect(response.body.data.status).toBe(
      'complete',
    );

    expect(
      response.body.data.days[1].cleanEnergyPercentage,
    ).toBe(80);
  });

  it('supports a custom analysis start date', async () => {
    const fetchMock = mockGenerationResponse([]);

    const response = await request(app)
      .get('/api/energy/mix')
      .query({
        startDate: '2026-12-15',
      });

    expect(response.status).toBe(200);

    expect(response.body.data.range).toEqual({
      from: '2026-12-15T00:00:00.000Z',
      to: '2026-12-18T00:00:00.000Z',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/generation/2026-12-15T00:00Z/2026-12-18T00:00Z',
      ),
      expect.any(Object),
    );
  });

  it('supports historical energy analysis', async () => {
    mockGenerationResponse(
      createIntervals(
        '2026-11-20T00:00:00Z',
        144,
        60,
      ),
    );

    const response = await request(app)
      .get('/api/energy/mix')
      .query({
        startDate: '2026-11-20',
      });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('complete');

    expect(
      response.body.data.days[0].date,
    ).toBe('2026-11-20');
  });

  it('reports incomplete forecasts without fabricating data', async () => {
    mockGenerationResponse([
      ...createIntervals(
        '2026-11-27T00:00:00Z',
        48,
        55,
      ),
      ...createIntervals(
        '2026-11-28T00:00:00Z',
        48,
        75,
      ),
      ...createIntervals(
        '2026-11-29T00:00:00Z',
        45,
        68,
      ),
    ]);

    const response = await request(app)
      .get('/api/energy/mix');

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('partial');

    expect(response.body.data.days[2]).toMatchObject({
      expectedIntervals: 48,
      availableIntervals: 45,
      missingIntervals: 3,
      coveragePercentage: 93.75,
      status: 'partial',
    });
  });

  it('returns unavailable data for an unsupported future date', async () => {
    mockGenerationResponse([]);

    const response = await request(app)
      .get('/api/energy/mix')
      .query({
        startDate: '2026-12-27',
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(response.body.data.status).toBe(
      'unavailable',
    );

    expect(response.body.data.cleanestDay).toBeNull();

    expect(
      response.body.data.days[0].cleanEnergyPercentage,
    ).toBeNull();
  });

  it.each([
    '2026-02-30',
    '27-11-2026',
    'invalid-date',
    '',
  ])(
    'rejects an invalid start date: %s',
    async (startDate) => {
      const fetchMock = mockGenerationResponse([]);

      const response = await request(app)
        .get('/api/energy/mix')
        .query({ startDate });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);

      expect(response.body.error.code).toBe(
        'VALIDATION_ERROR',
      );

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});

describe('GET /api/energy/best-window', () => {
  it('analyses tomorrow and the following day by default', async () => {
    mockGenerationResponse([
      ...createIntervals(
        '2026-11-28T00:00:00Z',
        48,
        80,
      ),
      ...createIntervals(
        '2026-11-29T00:00:00Z',
        48,
        60,
      ),
    ]);

    const response = await request(app)
      .get('/api/energy/best-window')
      .query({
        duration: 3,
      });

    expect(response.status).toBe(200);

    expect(response.body.data.range).toEqual({
      from: '2026-11-28T00:00:00.000Z',
      to: '2026-11-30T00:00:00.000Z',
    });

    expect(response.body.data.bestWindow).toEqual({
      from: '2026-11-28T00:00:00.000Z',
      to: '2026-11-28T03:00:00.000Z',
      durationHours: 3,
      averageCleanEnergyPercentage: 80,
      intervalCount: 6,
    });

    expect(
      response.body.data.evaluatedWindows,
    ).toBe(91);
  });

  it('supports a custom charging analysis date', async () => {
    mockGenerationResponse(
      createIntervals(
        '2026-12-15T10:00:00Z',
        8,
        85,
      ),
    );

    const response = await request(app)
      .get('/api/energy/best-window')
      .query({
        duration: 4,
        startDate: '2026-12-15',
      });

    expect(response.status).toBe(200);

    expect(response.body.data.bestWindow).toEqual({
      from: '2026-12-15T10:00:00.000Z',
      to: '2026-12-15T14:00:00.000Z',
      durationHours: 4,
      averageCleanEnergyPercentage: 85,
      intervalCount: 8,
    });
  });

  it('returns no recommendation when forecasts are unavailable', async () => {
    mockGenerationResponse([]);

    const response = await request(app)
      .get('/api/energy/best-window')
      .query({
        duration: 3,
      });

    expect(response.status).toBe(200);
    expect(response.body.data.bestWindow).toBeNull();
    expect(response.body.data.evaluatedWindows).toBe(0);

    expect(response.body.data.status).toBe(
      'unavailable',
    );
  });

  it('supports all six valid charging durations', async () => {
    for (const duration of [1, 2, 3, 4, 5, 6]) {
      mockGenerationResponse(
        createIntervals(
          '2026-11-28T00:00:00Z',
          12,
          75,
        ),
      );

      const response = await request(app)
        .get('/api/energy/best-window')
        .query({ duration });

      expect(response.status).toBe(200);

      expect(
        response.body.data.bestWindow.durationHours,
      ).toBe(duration);

      expect(
        response.body.data.bestWindow.intervalCount,
      ).toBe(duration * 2);
    }
  });

  it.each([
    '-1',
    '0',
    '7',
    '1.5',
    'abc',
    '',
  ])(
    'rejects an invalid charging duration: %s',
    async (duration) => {
      const fetchMock = mockGenerationResponse([]);

      const response = await request(app)
        .get('/api/energy/best-window')
        .query({ duration });

      expect(response.status).toBe(400);

      expect(response.body.error.code).toBe(
        'VALIDATION_ERROR',
      );

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('rejects a missing charging duration', async () => {
    const fetchMock = mockGenerationResponse([]);

    const response = await request(app)
      .get('/api/energy/best-window');

    expect(response.status).toBe(400);

    expect(response.body.error.code).toBe(
      'VALIDATION_ERROR',
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid custom start date', async () => {
    const fetchMock = mockGenerationResponse([]);

    const response = await request(app)
      .get('/api/energy/best-window')
      .query({
        duration: 3,
        startDate: '2026-02-30',
      });

    expect(response.status).toBe(400);

    expect(response.body.error.code).toBe(
      'VALIDATION_ERROR',
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Energy endpoint error handling', () => {
  it('returns 503 when the upstream API is unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(
        new Error('Network failure'),
      ),
    );

    const response = await request(app)
      .get('/api/energy/mix');

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'CARBON_API_UNAVAILABLE',
    );
  });

  it('returns 502 when the upstream API reports an HTTP error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 500,
        }),
      ),
    );

    const response = await request(app)
      .get('/api/energy/best-window')
      .query({
        duration: 3,
      });

    expect(response.status).toBe(502);

    expect(response.body.error.code).toBe(
      'CARBON_API_HTTP_ERROR',
    );
  });

  it('returns 502 when upstream data has an invalid structure', async () => {
    mockGenerationResponse({
      unexpected: true,
    });

    const response = await request(app)
      .get('/api/energy/mix');

    expect(response.status).toBe(502);

    expect(response.body.error.code).toBe(
      'CARBON_API_INVALID_RESPONSE',
    );
  });

  it('returns 502 instead of unavailable when all intervals are invalid', async () => {
    mockGenerationResponse([
      {
        from: 'invalid',
        to: 'invalid',
        generationmix: [],
      },
    ]);

    const response = await request(app)
      .get('/api/energy/mix');

    expect(response.status).toBe(502);

    expect(response.body.error.code).toBe(
      'CARBON_API_INVALID_RESPONSE',
    );
  });
});
