
import request from 'supertest';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import app from '../app.js';

import {
  findChargerById,
  findRoutingCandidates,
} from '../repositories/charger.repository.js';

import type {
  ChargerSearchItem,
} from '../repositories/charger.repository.js';

import {
  getChargerTravelTimes,
  getDrivingRoute,
  RoutingError,
} from '../services/routing.service.js';

import type {
  RoutingResult,
  DrivingRoute,
} from '../services/routing.service.js';

import type * as RoutingService from '../services/routing.service.js';

import {
  classifyChargerAccess,
} from '../services/charger-access.service.js';

// ============================================
// MODULE MOCKS
// ============================================

vi.mock(
  '../repositories/charger.repository.js',
  () => ({
    searchChargers: vi.fn(),
    findChargerById: vi.fn(),
    getConnectorOptions: vi.fn(),
    getOperatorOptions: vi.fn(),
    getAccessOptions: vi.fn(),
    findRoutingCandidates: vi.fn(),
    countChargers: vi.fn(),
  }),
);

vi.mock(
  '../services/routing.service.js',
  async (importOriginal) => {
    const actual =
      await importOriginal<typeof RoutingService>();

    return {
      ...actual,

      getChargerTravelTimes: vi.fn(),

      getDrivingRoute: vi.fn(),
    };
  },
);

// ============================================
// TEST FIXTURES
// ============================================

const BASE_URL = '/api/chargers';

const CHARGER_ID =
  '37f965c9-c2f7-4e80-b135-6c233fa03cee';

const ORIGIN = {
  latitude: 53.8008,
  longitude: -1.5491,
};

const DESTINATION = {
  latitude: 53.81,
  longitude: -1.55,
};

const CHARGER: ChargerSearchItem = {
  id: CHARGER_ID,

  externalId: 100001,

  name: 'Example Charging Station',

  operator: 'Example Operator',

  address: 'Example Street',

  city: 'Leeds',

  postcode: 'LS1 1AA',

  countryCode: 'GB',

  latitude: DESTINATION.latitude,

  longitude: DESTINATION.longitude,

  numberOfPoints: 2,

  usageType: 'Public',

  usageCost: null,

  source: 'open_charge_map',

  lastSyncedAt: '2026-11-27T12:00:00.000Z',

  createdAt: '2026-11-27T12:00:00.000Z',

  distanceKm: 1.2,

  connectors: [
    {
      id: 'ea83838d-2b64-446b-bf0a-ec389cb6056f',

      chargerId: CHARGER_ID,

      connectorType: 'CCS (Type 2)',

      powerKw: 150,

      quantity: 2,

      currentType: 'DC',
    },
  ],

  access: classifyChargerAccess('Public'),

  attribution: {
    providerId: 1,

    providerName: 'Open Charge Map Contributors',

    providerWebsite: 'https://openchargemap.org',

    license: 'CC BY 4.0',

    sourceUrl:
      'https://openchargemap.org/site/poi/details/100001',
  },
};

const ROUTING_RESULT: RoutingResult = {
  status: 'complete',

  provider: 'osrm',

  distanceType: 'road',

  requestedCount: 1,

  routedCount: 1,

  sortBy: 'duration',

  calculatedAt: '2026-11-28T12:00:00.000Z',

  warning: null,

  chargers: [
    {
      ...CHARGER,

      travel: {
        status: 'available',

        durationSeconds: 300,

        durationMinutes: 5,

        distanceMeters: 2000,

        distanceKm: 2,
      },
    },
  ],
};

const DRIVING_ROUTE: DrivingRoute = {
  provider: 'osrm',

  durationSeconds: 300,

  durationMinutes: 5,

  distanceMeters: 2000,

  distanceKm: 2,

  geometry: {
    type: 'LineString',

    coordinates: [
      [
        ORIGIN.longitude,
        ORIGIN.latitude,
      ],

      [
        DESTINATION.longitude,
        DESTINATION.latitude,
      ],
    ],
  },
};

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(findRoutingCandidates)
    .mockResolvedValue([CHARGER]);

  vi.mocked(findChargerById)
    .mockResolvedValue(CHARGER);

  vi.mocked(getChargerTravelTimes)
    .mockResolvedValue(ROUTING_RESULT);

  vi.mocked(getDrivingRoute)
    .mockResolvedValue(DRIVING_ROUTE);
});

// ============================================
// RECOMMENDED CHARGERS
// ============================================

describe('GET /api/chargers/recommended', () => {
  it('returns recommended stations with driving estimates', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,

      data: {
        countryCode: 'GB',

        origin: ORIGIN,

        radiusKm: 50,

        candidateLimit: 20,

        candidateCount: 1,

        ...ROUTING_RESULT,
      },
    });
  });

  it('uses duration as the default sorting method', async () => {
    await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(getChargerTravelTimes)
      .toHaveBeenCalledWith(
        ORIGIN,

        [CHARGER],

        {
          sortBy: 'duration',
        },
      );
  });

  it.each([
    'duration',
    'distance',
    'power',
  ])('accepts routing sort field: %s', async (sortBy) => {
    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query({
        ...ORIGIN,
        sortBy,
      });

    expect(response.status).toBe(200);

    expect(getChargerTravelTimes)
      .toHaveBeenCalledWith(
        ORIGIN,

        [CHARGER],

        { sortBy },
      );
  });

  it('passes geographic filters to candidate selection', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query({
        ...ORIGIN,

        radiusKm: 25,

        limit: 10,
      });

    expect(response.status).toBe(200);

    expect(findRoutingCandidates)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: ORIGIN.latitude,

          longitude: ORIGIN.longitude,

          radiusKm: 25,

          limit: 10,
        }),
      );
  });

  it('supports multiple operators and access categories', async () => {
    const response = await request(app).get(
      `${BASE_URL}/recommended?latitude=53.8008&longitude=-1.5491&operators=BP%20Pulse&operators=ChargePoint&accessCategories=public&accessCategories=membership`,
    );

    expect(response.status).toBe(200);

    expect(findRoutingCandidates)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          operators: [
            'BP Pulse',
            'ChargePoint',
          ],

          accessCategories: [
            'public',
            'membership',
          ],
        }),
      );
  });

  it('supports connector and power filters', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query({
        ...ORIGIN,

        connectorType: 'CCS (Type 2)',

        minPowerKw: 150,
      });

    expect(response.status).toBe(200);

    expect(findRoutingCandidates)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          connectorType: 'CCS (Type 2)',

          minPowerKw: 150,
        }),
      );
  });

  it.each([
    '',
    'latitude=53.8',
    'longitude=-1.5',
    'latitude=91&longitude=0',
    'latitude=0&longitude=181',
    'latitude=53.8&longitude=-1.5&limit=51',
    'latitude=53.8&longitude=-1.5&radiusKm=0',
    'latitude=53.8&longitude=-1.5&sortBy=invalid',
    'latitude=53.8&longitude=-1.5&accessCategories=invalid',
  ])('rejects invalid recommendation query: %s', async (query) => {
    const response = await request(app)
      .get(`${BASE_URL}/recommended?${query}`);

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'INVALID_ROUTING_QUERY',
    );

    expect(findRoutingCandidates)
      .not.toHaveBeenCalled();

    expect(getChargerTravelTimes)
      .not.toHaveBeenCalled();
  });

  it('returns fallback results when OSRM is unavailable', async () => {
    vi.mocked(getChargerTravelTimes)
      .mockResolvedValueOnce({
        ...ROUTING_RESULT,

        status: 'fallback',

        provider: null,

        distanceType: 'straight_line',

        routedCount: 0,

        warning: 'Driving estimates unavailable.',

        chargers: [
          {
            ...CHARGER,

            travel: {
              status: 'unavailable',

              durationSeconds: null,

              durationMinutes: null,

              distanceMeters: null,

              distanceKm: null,
            },
          },
        ],
      });

    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(response.status).toBe(200);

    expect(response.body.data.status)
      .toBe('fallback');

    expect(response.body.data.distanceType)
      .toBe('straight_line');

    expect(
      response.body.data.chargers[0].travel.durationMinutes,
    ).toBeNull();
  });

  it('handles partially available driving estimates', async () => {
    vi.mocked(getChargerTravelTimes)
      .mockResolvedValueOnce({
        ...ROUTING_RESULT,

        status: 'partial',

        requestedCount: 2,

        warning: 'Some routes are unavailable.',
      });

    vi.mocked(findRoutingCandidates)
      .mockResolvedValueOnce([
        CHARGER,

        {
          ...CHARGER,

          id: '11111111-1111-4111-8111-111111111111',
        },
      ]);

    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(response.status).toBe(200);

    expect(response.body.data.status)
      .toBe('partial');

    expect(response.body.data.candidateCount)
      .toBe(2);

    expect(response.body.data.routedCount)
      .toBe(1);
  });

  it('handles an empty candidate list', async () => {
    vi.mocked(findRoutingCandidates)
      .mockResolvedValueOnce([]);

    vi.mocked(getChargerTravelTimes)
      .mockResolvedValueOnce({
        ...ROUTING_RESULT,

        status: 'empty',

        provider: null,

        distanceType: 'straight_line',

        requestedCount: 0,

        routedCount: 0,

        chargers: [],
      });

    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(response.status).toBe(200);

    expect(response.body.data.status)
      .toBe('empty');

    expect(response.body.data.chargers)
      .toEqual([]);
  });

  it('disables caching of recommendation responses', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });

  it('disables caching of validation errors', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/recommended`);

    expect(response.status).toBe(400);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });

  it('returns 503 when candidate retrieval fails', async () => {
    vi.mocked(findRoutingCandidates)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(response.status).toBe(503);

    expect(response.body.error.code)
      .toBe('CHARGER_DATABASE_ERROR');

    expect(getChargerTravelTimes)
      .not.toHaveBeenCalled();
  });

  it('does not interpret recommended as a charger ID', async () => {
    await request(app)
      .get(`${BASE_URL}/recommended`)
      .query(ORIGIN);

    expect(findChargerById)
      .not.toHaveBeenCalled();
  });
});

// ============================================
// INDIVIDUAL DRIVING ROUTE
// ============================================

describe('GET /api/chargers/:id/route', () => {
  const routeUrl =
    `${BASE_URL}/${CHARGER_ID}/route`;

  it('returns a route with GeoJSON geometry', async () => {
    const response = await request(app)
      .get(routeUrl)
      .query(ORIGIN);

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.data)
      .toMatchObject({
        chargerId: CHARGER_ID,

        chargerName: CHARGER.name,

        origin: ORIGIN,

        destination: DESTINATION,

        ...DRIVING_ROUTE,

        chargingStartsAt: null,

        suggestedDepartureAt: null,

        departureTimePassed: false,

        bufferMinutes: 5,

        liveTrafficIncluded: false,
      });
  });

  it('uses destination coordinates from the database', async () => {
    await request(app)
      .get(routeUrl)
      .query(ORIGIN);

    expect(findChargerById)
      .toHaveBeenCalledWith(CHARGER_ID);

    expect(getDrivingRoute)
      .toHaveBeenCalledWith(
        ORIGIN,

        DESTINATION,
      );
  });

  it('calculates the suggested departure time', async () => {
    const response = await request(app)
      .get(routeUrl)
      .query({
        ...ORIGIN,

        chargingStartsAt:
          '2099-12-01T10:00:00.000Z',
      });

    expect(response.status).toBe(200);

    expect(
      response.body.data.suggestedDepartureAt,
    ).toBe(
      '2099-12-01T09:50:00.000Z',
    );

    expect(
      response.body.data.departureTimePassed,
    ).toBe(false);
  });

  it('supports a custom departure buffer', async () => {
    const response = await request(app)
      .get(routeUrl)
      .query({
        ...ORIGIN,

        chargingStartsAt:
          '2099-12-01T10:00:00.000Z',

        bufferMinutes: 15,
      });

    expect(response.status).toBe(200);

    expect(
      response.body.data.suggestedDepartureAt,
    ).toBe(
      '2099-12-01T09:40:00.000Z',
    );

    expect(response.body.data.bufferMinutes)
      .toBe(15);
  });

  it('indicates when the suggested departure time has passed', async () => {
    const response = await request(app)
      .get(routeUrl)
      .query({
        ...ORIGIN,

        chargingStartsAt:
          '2020-01-01T10:00:00.000Z',
      });

    expect(response.status).toBe(200);

    expect(
      response.body.data.departureTimePassed,
    ).toBe(true);
  });

  it('supports timestamps with timezone offsets', async () => {
    const response = await request(app)
      .get(routeUrl)
      .query({
        ...ORIGIN,

        chargingStartsAt:
          '2099-07-01T10:00:00+01:00',
      });

    expect(response.status).toBe(200);

    expect(
      response.body.data.suggestedDepartureAt,
    ).toBe(
      '2099-07-01T08:50:00.000Z',
    );
  });

  it.each([
    '',
    'latitude=53.8',
    'longitude=-1.5',
    'latitude=91&longitude=0',
    'latitude=0&longitude=181',
    'latitude=53.8&longitude=-1.5&bufferMinutes=-1',
    'latitude=53.8&longitude=-1.5&bufferMinutes=121',
    'latitude=53.8&longitude=-1.5&bufferMinutes=1.5',
    'latitude=53.8&longitude=-1.5&chargingStartsAt=invalid',
    'latitude=53.8&longitude=-1.5&chargingStartsAt=2099-12-01',
    'latitude=53.8&longitude=-1.5&destinationLatitude=50',
  ])('rejects invalid route query: %s', async (query) => {
    const response = await request(app)
      .get(`${routeUrl}?${query}`);

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code)
      .toBe('INVALID_ROUTING_QUERY');

    expect(getDrivingRoute)
      .not.toHaveBeenCalled();

    expect(findChargerById)
      .not.toHaveBeenCalled();
  });

  it('rejects an invalid charger ID', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/invalid-id/route`)
      .query(ORIGIN);

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_CHARGER_ID');

    expect(getDrivingRoute)
      .not.toHaveBeenCalled();
  });

  it('returns 404 when the charger does not exist', async () => {
    vi.mocked(findChargerById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .get(routeUrl)
      .query(ORIGIN);

    expect(response.status).toBe(404);

    expect(response.body.error.code)
      .toBe('CHARGER_NOT_FOUND');

    expect(getDrivingRoute)
      .not.toHaveBeenCalled();
  });

  it.each([
    {
      code: 'ROUTE_NOT_FOUND',
      status: 404,
    },
    {
      code: 'ROUTING_UNAVAILABLE',
      status: 503,
    },
    {
      code: 'ROUTING_TIMEOUT',
      status: 504,
    },
    {
      code: 'ROUTING_HTTP_ERROR',
      status: 502,
    },
    {
      code: 'ROUTING_INVALID_RESPONSE',
      status: 502,
    },
  ] as const)(
    'handles routing error: $code',
    async ({ code, status }) => {
      vi.mocked(getDrivingRoute)
        .mockRejectedValueOnce(
          new RoutingError(
            code,

            'Routing request failed.',

            status,
          ),
        );

      const response = await request(app)
        .get(routeUrl)
        .query(ORIGIN);

      expect(response.status).toBe(status);

      expect(response.body.success).toBe(false);

      expect(response.body.error.code)
        .toBe(code);
    },
  );

  it('returns Retry-After when the routing service is busy', async () => {
    vi.mocked(getDrivingRoute)
      .mockRejectedValueOnce(
        new RoutingError(
          'ROUTING_BUSY',

          'The routing service is temporarily busy.',

          429,
        ),
      );

    const response = await request(app)
      .get(routeUrl)
      .query(ORIGIN);

    expect(response.status).toBe(429);

    expect(response.body.error.code)
      .toBe('ROUTING_BUSY');

    expect(response.headers['retry-after'])
      .toBe('2');
  });

  it('disables caching of individual driving routes', async () => {
    const response = await request(app)
      .get(routeUrl)
      .query(ORIGIN);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });

  it('disables caching of routing errors', async () => {
    const response = await request(app)
      .get(routeUrl);

    expect(response.status).toBe(400);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });
});
