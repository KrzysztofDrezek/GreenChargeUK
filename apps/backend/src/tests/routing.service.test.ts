
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type {
  ChargerSearchItem,
} from '../repositories/charger.repository.js';

import type {
  RoutedCharger,
} from '../services/routing.service.js';

import type * as RoutingService from '../services/routing.service.js';

import {
  classifyChargerAccess,
} from '../services/charger-access.service.js';

const ORIGIN = {
  latitude: 53.8008,
  longitude: -1.5491,
};

function createCharger(
  index: number,
  distanceKm: number,
  powerKw = 150,
): ChargerSearchItem {
  return {
    id: `charger-${index}`,

    externalId: index,

    name: `Station ${index}`,

    operator: 'Example Operator',

    address: 'Example Street',

    city: 'Leeds',

    postcode: 'LS1 1AA',

    countryCode: 'GB',

    latitude: 53.8008 + index * 0.01,

    longitude: -1.5491,

    numberOfPoints: 2,

    usageType: 'Public',

    usageCost: null,

    source: 'open_charge_map',

    lastSyncedAt: '2026-11-27T12:00:00.000Z',

    createdAt: '2026-11-27T12:00:00.000Z',

    distanceKm,

    access: classifyChargerAccess('Public'),

    connectors: [
      {
        id: `connector-${index}`,

        chargerId: `charger-${index}`,

        connectorType: 'CCS (Type 2)',

        powerKw,

        quantity: 2,

        currentType: 'DC',
      },
    ],

    attribution: {
      providerId: 1,

      providerName: 'Open Charge Map Contributors',

      providerWebsite: 'https://openchargemap.org',

      license: 'CC BY 4.0',

      sourceUrl:
        `https://openchargemap.org/site/poi/details/${index}`,
    },
  };
}

const FIRST = createCharger(1, 2, 50);

const SECOND = createCharger(2, 4, 150);

const THIRD = createCharger(3, 6, 350);

const CHARGERS = [
  FIRST,
  SECOND,
  THIRD,
];

function jsonResponse(
  payload: unknown,
  status = 200,
): Response {
  return new Response(
    JSON.stringify(payload),
    {
      status,

      headers: {
        'Content-Type': 'application/json',
      },
    },
  );
}

function createRoutedCharger(
  charger: ChargerSearchItem,
  durationSeconds: number,
  distanceMeters: number,
): RoutedCharger {
  return {
    ...charger,

    travel: {
      status: 'available',

      durationSeconds,

      durationMinutes:
        Math.ceil(durationSeconds / 60),

      distanceMeters,

      distanceKm: distanceMeters / 1000,
    },
  };
}

const fetchMock = vi.fn<typeof fetch>();

let routing: typeof RoutingService;

beforeEach(async () => {
  vi.resetModules();

  fetchMock.mockReset();

  vi.stubGlobal('fetch', fetchMock);

  vi.stubEnv(
    'OSRM_API_URL',
    'https://router.example.test',
  );

  routing = await import(
    '../services/routing.service.js'
  );
});

afterEach(() => {
  vi.restoreAllMocks();

  vi.unstubAllGlobals();

  vi.unstubAllEnvs();
});

// ============================================
// OSRM TABLE SERVICE
// ============================================

describe('getChargerTravelTimes', () => {
  it('calculates travel times and road distances', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',

        durations: [[600, 300, 900]],

        distances: [[3000, 5000, 8000]],
      }),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('complete');

    expect(result.provider).toBe('osrm');

    expect(result.distanceType).toBe('road');

    expect(result.requestedCount).toBe(3);

    expect(result.routedCount).toBe(3);

    expect(result.warning).toBeNull();

    expect(result.chargers.map(
      (charger) => charger.id,
    )).toEqual([
      SECOND.id,
      FIRST.id,
      THIRD.id,
    ]);

    expect(result.chargers[0]?.travel)
      .toEqual({
        status: 'available',

        durationSeconds: 300,

        durationMinutes: 5,

        distanceMeters: 5000,

        distanceKm: 5,
      });
  });

  it('uses a single matrix request', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[300, 600, 900]],
        distances: [[3000, 6000, 9000]],
      }),
    );

    await routing.getChargerTravelTimes(
      ORIGIN,
      CHARGERS,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const call = fetchMock.mock.calls[0];

    expect(call).toBeDefined();

    const url = new URL(String(call?.[0]));

    expect(url.pathname).toContain(
      '/table/v1/driving/',
    );

    expect(url.searchParams.get('sources'))
      .toBe('0');

    expect(url.searchParams.get('destinations'))
      .toBe('1;2;3');

    expect(url.searchParams.get('annotations'))
      .toBe('duration,distance');
  });

  it('formats coordinates as longitude and latitude', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[300]],
        distances: [[3000]],
      }),
    );

    await routing.getChargerTravelTimes(
      ORIGIN,
      [FIRST],
    );

    const call = fetchMock.mock.calls[0];

    const url = new URL(String(call?.[0]));

    expect(url.pathname).toContain(
      '-1.549100,53.800800;',
    );
  });

  it('sorts stations by road distance', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[300, 600, 900]],
        distances: [[8000, 2000, 5000]],
      }),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
        { sortBy: 'distance' },
      );

    expect(result.chargers.map(
      (charger) => charger.id,
    )).toEqual([
      SECOND.id,
      THIRD.id,
      FIRST.id,
    ]);
  });

  it('sorts stations by charging power', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[300, 600, 900]],
        distances: [[3000, 6000, 9000]],
      }),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
        { sortBy: 'power' },
      );

    expect(result.chargers.map(
      (charger) => charger.id,
    )).toEqual([
      THIRD.id,
      SECOND.id,
      FIRST.id,
    ]);
  });

  it('handles an empty station list without requesting OSRM', async () => {
    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [],
      );

    expect(result.status).toBe('empty');

    expect(result.requestedCount).toBe(0);

    expect(result.routedCount).toBe(0);

    expect(result.chargers).toEqual([]);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles partially unreachable stations', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[300, null, 900]],
        distances: [[3000, null, 9000]],
      }),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('partial');

    expect(result.routedCount).toBe(2);

    expect(result.warning).not.toBeNull();

    expect(result.chargers.at(-1)?.id)
      .toBe(SECOND.id);

    expect(result.chargers.at(-1)?.travel.status)
      .toBe('unreachable');
  });

  it('falls back when no destinations are reachable', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[null, null, null]],
        distances: [[null, null, null]],
      }),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('fallback');

    expect(result.distanceType)
      .toBe('straight_line');

    expect(result.routedCount).toBe(0);

    expect(result.provider).toBe('osrm');
  });

  it('rounds duration up to whole minutes', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[301]],
        distances: [[3500]],
      }),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [FIRST],
      );

    expect(
      result.chargers[0]?.travel.durationMinutes,
    ).toBe(6);
  });

  it('preserves original station information', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        durations: [[300]],
        distances: [[3000]],
      }),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [FIRST],
      );

    expect(result.chargers[0])
      .toMatchObject(FIRST);
  });
});

// ============================================
// ROUTING VALIDATION
// ============================================

describe('routing validation', () => {
  it.each([
    { latitude: 91, longitude: 0 },

    { latitude: -91, longitude: 0 },

    { latitude: 0, longitude: 181 },

    { latitude: 0, longitude: -181 },

    { latitude: Number.NaN, longitude: 0 },

    { latitude: 0, longitude: Infinity },
  ])('rejects invalid origin coordinates: %j', async (origin) => {
    await expect(
      routing.getChargerTravelTimes(
        origin,
        CHARGERS,
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_ROUTING_COORDINATES',
      statusCode: 400,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects invalid destination coordinates', async () => {
    const invalid = {
      ...FIRST,
      latitude: 100,
    };

    await expect(
      routing.getChargerTravelTimes(
        ORIGIN,
        [invalid],
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_ROUTING_COORDINATES',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects more than 50 destinations', async () => {
    const stations = Array.from(
      { length: 51 },

      (_, index) =>
        createCharger(index + 1, index + 1),
    );

    await expect(
      routing.getChargerTravelTimes(
        ORIGIN,
        stations,
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_ROUTING_OPTIONS',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// ============================================
// EXTERNAL API FAILURES
// ============================================

describe('routing fallback', () => {
  it.each([
    400,
    429,
    500,
    502,
    503,
  ])('handles upstream HTTP error %s', async (status) => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { code: 'Error' },
        status,
      ),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('fallback');

    expect(result.provider).toBeNull();

    expect(result.routedCount).toBe(0);

    expect(result.distanceType)
      .toBe('straight_line');
  });

  it('handles network failure', async () => {
    fetchMock.mockRejectedValueOnce(
      new TypeError('Network failure'),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('fallback');

    expect(result.warning).not.toBeNull();
  });

  it('handles request timeout', async () => {
    const error = new Error('Timeout');

    error.name = 'TimeoutError';

    fetchMock.mockRejectedValueOnce(error);

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('fallback');
  });

  it('handles malformed JSON', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('Invalid JSON'),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('fallback');
  });

  it.each([
    {
      code: 'Ok',
      durations: [[300]],
      distances: [[3000]],
    },
    {
      code: 'Ok',
      durations: [[300, 600, 900]],
    },
    {
      code: 'Ok',
      durations: [[-300, 600, 900]],
      distances: [[3000, 6000, 9000]],
    },
    {
      code: 'NoTable',
    },
    {
      unexpected: true,
    },
  ])('handles invalid matrix response: %j', async (payload) => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(payload),
    );

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        CHARGERS,
      );

    expect(result.status).toBe('fallback');

    expect(result.routedCount).toBe(0);
  });

  it('does not invent driving times or distances', () => {
    const result =
      routing.createRoutingFallback(
        CHARGERS,
        'duration',
        'Routing unavailable',
      );

    for (const charger of result.chargers) {
      expect(charger.travel).toEqual({
        status: 'unavailable',

        durationSeconds: null,

        durationMinutes: null,

        distanceMeters: null,

        distanceKm: null,
      });

      expect(charger.distanceKm)
        .not.toBeNull();
    }
  });

  it('sorts fallback results by geographic distance', () => {
    const result =
      routing.createRoutingFallback(
        [THIRD, FIRST, SECOND],
        'duration',
        'Routing unavailable',
      );

    expect(result.chargers.map(
      (charger) => charger.id,
    )).toEqual([
      FIRST.id,
      SECOND.id,
      THIRD.id,
    ]);
  });
});

// ============================================
// RATE LIMITING
// ============================================

describe('routing rate limiting', () => {
  it('prevents requests within the minimum interval', async () => {
    fetchMock.mockImplementation(
      async () =>
        jsonResponse({
          code: 'Ok',
          durations: [[300]],
          distances: [[3000]],
        }),
    );

    vi.spyOn(performance, 'now')
      .mockReturnValue(1000);

    const first =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [FIRST],
      );

    const second =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [SECOND],
      );

    expect(first.status).toBe('complete');

    expect(second.status).toBe('fallback');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('allows another request after the minimum interval', async () => {
    fetchMock.mockImplementation(
      async () =>
        jsonResponse({
          code: 'Ok',
          durations: [[300]],
          distances: [[3000]],
        }),
    );

    const clock = vi
      .spyOn(performance, 'now')
      .mockReturnValue(1000);

    const first =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [FIRST],
      );

    expect(first.status).toBe('complete');

    clock.mockReturnValue(2200);

    const result =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [SECOND],
      );

    expect(result.status).toBe('complete');

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('prevents concurrent routing requests', async () => {
    let resolveRequest:
      (response: Response) => void = () => {
        throw new Error('Request not initialised');
      };

    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const firstRequest =
      routing.getChargerTravelTimes(
        ORIGIN,
        [FIRST],
      );

    const secondResult =
      await routing.getChargerTravelTimes(
        ORIGIN,
        [SECOND],
      );

    expect(secondResult.status)
      .toBe('fallback');

    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveRequest(
      jsonResponse({
        code: 'Ok',
        durations: [[300]],
        distances: [[3000]],
      }),
    );

    const firstResult = await firstRequest;

    expect(firstResult.status)
      .toBe('complete');
  });
});

// ============================================
// INDIVIDUAL DRIVING ROUTE
// ============================================

describe('getDrivingRoute', () => {
  const destination = {
    latitude: 53.8500,
    longitude: -1.5000,
  };

  it('returns a GeoJSON driving route', async () => {
    const coordinates = [
      [-1.5491, 53.8008],

      [-1.5250, 53.8250],

      [-1.5000, 53.8500],
    ];

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',

        routes: [
          {
            duration: 601,

            distance: 8500,

            geometry: {
              type: 'LineString',

              coordinates,
            },
          },
        ],
      }),
    );

    const result =
      await routing.getDrivingRoute(
        ORIGIN,
        destination,
      );

    expect(result).toEqual({
      provider: 'osrm',

      durationSeconds: 601,

      durationMinutes: 11,

      distanceMeters: 8500,

      distanceKm: 8.5,

      geometry: {
        type: 'LineString',

        coordinates,
      },
    });

    const call = fetchMock.mock.calls[0];

    const url = new URL(String(call?.[0]));

    expect(url.pathname).toContain(
      '/route/v1/driving/',
    );

    expect(url.searchParams.get('geometries'))
      .toBe('geojson');

    expect(url.searchParams.get('overview'))
      .toBe('full');
  });

  it('rejects routes with invalid geometry', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',

        routes: [
          {
            duration: 600,

            distance: 8500,

            geometry: {
              type: 'Point',

              coordinates: [-1.5, 53.8],
            },
          },
        ],
      }),
    );

    await expect(
      routing.getDrivingRoute(
        ORIGIN,
        destination,
      ),
    ).rejects.toMatchObject({
      code: 'ROUTING_INVALID_RESPONSE',
    });
  });

  it('handles an unavailable driving route', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'NoRoute',
      }),
    );

    await expect(
      routing.getDrivingRoute(
        ORIGIN,
        destination,
      ),
    ).rejects.toMatchObject({
      code: 'ROUTE_NOT_FOUND',

      statusCode: 404,
    });
  });

  it('handles individual route network failures', async () => {
    fetchMock.mockRejectedValueOnce(
      new TypeError('Network failure'),
    );

    await expect(
      routing.getDrivingRoute(
        ORIGIN,
        destination,
      ),
    ).rejects.toMatchObject({
      code: 'ROUTING_UNAVAILABLE',

      statusCode: 503,
    });
  });

  it('rejects invalid destination coordinates', async () => {
    await expect(
      routing.getDrivingRoute(
        ORIGIN,

        {
          latitude: 100,

          longitude: 0,
        },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_ROUTING_COORDINATES',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// ============================================
// ROUTING SORT CONSISTENCY
// ============================================

describe('sortRoutedChargers', () => {
  it('does not mutate the original array', () => {
    const stations = [
      createRoutedCharger(
        FIRST,
        900,
        8000,
      ),

      createRoutedCharger(
        SECOND,
        300,
        5000,
      ),
    ];

    const result =
      routing.sortRoutedChargers(stations);

    expect(stations[0]?.id).toBe(FIRST.id);

    expect(result[0]?.id).toBe(SECOND.id);
  });

  it('uses geographic distance to resolve equal durations', () => {
    const stations = [
      createRoutedCharger(
        SECOND,
        300,
        5000,
      ),

      createRoutedCharger(
        FIRST,
        300,
        5000,
      ),
    ];

    const result =
      routing.sortRoutedChargers(stations);

    expect(result[0]?.id).toBe(FIRST.id);
  });
});

// ============================================
// SUGGESTED DEPARTURE TIME
// ============================================

describe('calculateSuggestedDeparture', () => {
  it('subtracts travel time and default buffer', () => {
    expect(
      routing.calculateSuggestedDeparture(
        '2026-12-01T10:00:00.000Z',

        900,
      ),
    ).toBe(
      '2026-12-01T09:40:00.000Z',
    );
  });

  it('supports a custom departure buffer', () => {
    expect(
      routing.calculateSuggestedDeparture(
        '2026-12-01T10:00:00.000Z',

        600,

        15,
      ),
    ).toBe(
      '2026-12-01T09:35:00.000Z',
    );
  });

  it('supports departure without additional buffer', () => {
    expect(
      routing.calculateSuggestedDeparture(
        '2026-12-01T10:00:00.000Z',

        600,

        0,
      ),
    ).toBe(
      '2026-12-01T09:50:00.000Z',
    );
  });

  it('handles departure on the previous day', () => {
    expect(
      routing.calculateSuggestedDeparture(
        '2026-12-01T00:10:00.000Z',

        1200,
      ),
    ).toBe(
      '2026-11-30T23:45:00.000Z',
    );
  });

  it('handles timestamps with timezone offsets', () => {
    expect(
      routing.calculateSuggestedDeparture(
        '2026-07-01T10:00:00+01:00',

        900,
      ),
    ).toBe(
      '2026-07-01T08:40:00.000Z',
    );
  });

  it.each([
    ['invalid-date', 600, 5],

    ['2026-12-01T10:00:00Z', -1, 5],

    ['2026-12-01T10:00:00Z', Infinity, 5],

    ['2026-12-01T10:00:00Z', Number.NaN, 5],

    ['2026-12-01T10:00:00Z', 600, -1],

    ['2026-12-01T10:00:00Z', 600, 121],

    ['2026-12-01T10:00:00Z', 600, Infinity],
  ] as const)(
    'rejects invalid departure parameters',
    (startsAt, duration, buffer) => {
      expect(() =>
        routing.calculateSuggestedDeparture(
          startsAt,

          duration,

          buffer,
        ),
      ).toThrow(
        routing.RoutingError,
      );
    },
  );
});
