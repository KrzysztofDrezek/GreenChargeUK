
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  fetchGenerationMix,
} from '../services/carbon.service.js';

const range = {
  from: '2026-11-28T00:00:00.000Z',
  to: '2026-11-28T03:00:00.000Z',
};

function createInterval(
  from: string,
  to: string,
  wind = 60,
) {
  return {
    from,
    to,
    generationmix: [
      { fuel: 'wind', perc: wind },
      { fuel: 'gas', perc: 100 - wind },
    ],
  };
}

function mockApiResponse(data: unknown) {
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

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Carbon Intensity API service', () => {
  it('accepts minute-precision UTC timestamps', async () => {
    mockApiResponse([
      createInterval(
        '2026-11-28T00:00Z',
        '2026-11-28T00:30Z',
      ),
    ]);

    const result = await fetchGenerationMix(range);

    expect(result).toHaveLength(1);

    expect(result[0]?.from).toBe(
      '2026-11-28T00:00:00.000Z',
    );

    expect(result[0]?.to).toBe(
      '2026-11-28T00:30:00.000Z',
    );
  });

  it('accepts timestamps containing seconds', async () => {
    mockApiResponse([
      createInterval(
        '2026-11-28T00:00:00Z',
        '2026-11-28T00:30:00Z',
      ),
    ]);

    const result = await fetchGenerationMix(range);

    expect(result).toHaveLength(1);
  });

  it('accepts a real upstream generation mix format', async () => {
    mockApiResponse([
      {
        from: '2026-11-28T00:00Z',
        to: '2026-11-28T00:30Z',
        generationmix: [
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
      },
    ]);

    const result = await fetchGenerationMix(range);

    expect(result).toHaveLength(1);
    expect(result[0]?.generationmix).toHaveLength(9);
  });

  it('uses the correct upstream endpoint', async () => {
    const fetchMock = mockApiResponse([]);

    await fetchGenerationMix(range);

    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/generation/2026-11-28T00:00Z/2026-11-28T03:00Z',
      ),
      expect.objectContaining({
        method: 'GET',
      }),
    );
  });

  it('excludes intervals outside the requested range', async () => {
    mockApiResponse([
      createInterval(
        '2026-11-27T23:30Z',
        '2026-11-28T00:00Z',
      ),
      createInterval(
        '2026-11-28T00:00Z',
        '2026-11-28T00:30Z',
      ),
      createInterval(
        '2026-11-28T03:00Z',
        '2026-11-28T03:30Z',
      ),
    ]);

    const result = await fetchGenerationMix(range);

    expect(result).toHaveLength(1);

    expect(result[0]?.from).toBe(range.from);
  });

  it('removes duplicate intervals', async () => {
    const interval = createInterval(
      '2026-11-28T00:00Z',
      '2026-11-28T00:30Z',
    );

    mockApiResponse([
      interval,
      interval,
      interval,
    ]);

    const result = await fetchGenerationMix(range);

    expect(result).toHaveLength(1);
  });

  it('sorts intervals chronologically', async () => {
    mockApiResponse([
      createInterval(
        '2026-11-28T01:00Z',
        '2026-11-28T01:30Z',
      ),
      createInterval(
        '2026-11-28T00:00Z',
        '2026-11-28T00:30Z',
      ),
    ]);

    const result = await fetchGenerationMix(range);

    expect(result).toHaveLength(2);
    expect(result[0]?.from).toBe(range.from);
  });

  it('preserves valid intervals when other intervals are invalid', async () => {
    mockApiResponse([
      createInterval(
        '2026-11-28T00:00Z',
        '2026-11-28T00:30Z',
      ),
      createInterval(
        '2026-11-28T00:30Z',
        '2026-11-28T01:30Z',
      ),
    ]);

    const result = await fetchGenerationMix(range);

    expect(result).toHaveLength(1);
  });

  it('returns an empty array when forecasts are unavailable', async () => {
    mockApiResponse([]);

    const result = await fetchGenerationMix(range);

    expect(result).toEqual([]);
  });

  it('rejects a response containing only invalid intervals', async () => {
    mockApiResponse([
      createInterval(
        'invalid-date',
        'invalid-date',
      ),
    ]);

    await expect(
      fetchGenerationMix(range),
    ).rejects.toMatchObject({
      code: 'CARBON_API_INVALID_RESPONSE',
      statusCode: 502,
    });
  });

  it('rejects an invalid generation mix', async () => {
    mockApiResponse([
      {
        from: '2026-11-28T00:00Z',
        to: '2026-11-28T00:30Z',
        generationmix: [
          { fuel: 'wind', perc: 20 },
          { fuel: 'gas', perc: 10 },
        ],
      },
    ]);

    await expect(
      fetchGenerationMix(range),
    ).rejects.toMatchObject({
      code: 'CARBON_API_INVALID_RESPONSE',
    });
  });

  it('handles upstream HTTP errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 503,
        }),
      ),
    );

    await expect(
      fetchGenerationMix(range),
    ).rejects.toMatchObject({
      code: 'CARBON_API_HTTP_ERROR',
      statusCode: 502,
    });
  });

  it('handles network failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(
        new Error('Network failure'),
      ),
    );

    await expect(
      fetchGenerationMix(range),
    ).rejects.toMatchObject({
      code: 'CARBON_API_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('rejects an invalid response structure', async () => {
    mockApiResponse({
      unexpected: true,
    });

    await expect(
      fetchGenerationMix(range),
    ).rejects.toMatchObject({
      code: 'CARBON_API_INVALID_RESPONSE',
      statusCode: 502,
    });
  });

  it('rejects an invalid date range before calling the API', async () => {
    const fetchMock = mockApiResponse([]);

    await expect(
      fetchGenerationMix({
        from: range.to,
        to: range.from,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_DATE_RANGE',
      statusCode: 400,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
