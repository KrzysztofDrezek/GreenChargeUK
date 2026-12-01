
import express from 'express';
import request from 'supertest';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  createJourneyRouter,
  journeyPlanRequestSchema,
} from './journey.routes.js';

import type {
  JourneyRouteDependencies,
} from './journey.routes.js';

import {
  JourneyRoutingError,
} from '../services/journey-routing.service.js';

import type {
  JourneyPlanRequest,
  JourneyCoordinates,
  JourneyRoadRoute,
  JourneyRoadLeg,
} from '../types/journey.types.js';

import type {
  JourneyCorridorCharger,
} from '../services/journey-corridor.service.js';

// ============================================
// TEST CONFIGURATION
// ============================================

const HOUR_MS = 60 * 60 * 1000;

const BASE_LATITUDE = 51;
const BASE_LONGITUDE = -1.5;

const KM_PER_LATITUDE_DEGREE = 111.2;

const ENDPOINT = '/api/journey/plan';

// ============================================
// REQUEST FIXTURE
// ============================================

function createRequest(): JourneyPlanRequest {
  return {
    countryCode: 'GB',

    origin: {
      id: 'origin',

      displayName: 'Origin',

      latitude: BASE_LATITUDE,
      longitude: BASE_LONGITUDE,

      countryCode: 'GB',
      source: 'geocoding',
    },

    destination: {
      id: 'destination',

      displayName: 'Destination',

      latitude:
        BASE_LATITUDE +
        200 / KM_PER_LATITUDE_DEGREE,

      longitude: BASE_LONGITUDE,

      countryCode: 'GB',
      source: 'geocoding',
    },

    waypoints: [],

    departureAt:
      new Date(
        Date.now() + 2 * HOUR_MS,
      ).toISOString(),

    vehicle: {
      batteryCapacityKwh: 60,
      estimatedRangeKm: 400,

      startingSocPercentage: 80,
      minimumSocPercentage: 15,
      targetSocPercentage: 80,

      maximumChargingPowerKw: 150,

      connectorTypes: ['CCS2'],

      chargingEfficiencyPercentage: 90,
    },

    preferences: {
      optimisation: 'fastest',

      corridorRadiusKm: 10,

      maximumDetourMinutes: 20,

      minimumChargingPowerKw: 50,

      maximumGreenWaitingMinutes: 30,

      preferredOperators: [],
    },
  };
}

// ============================================
// MOCK ROUTING
// ============================================

function createRoadRoute(
  points: readonly JourneyCoordinates[],
): JourneyRoadRoute {
  const legs: JourneyRoadLeg[] = [];

  let distanceKm = 0;
  let durationSeconds = 0;

  for (
    let index = 0;
    index < points.length - 1;
    index += 1
  ) {
    const origin = points[index];

    const destination = points[index + 1];

    if (!origin || !destination) {
      throw new Error(
        'Invalid mock routing coordinates.',
      );
    }

    const legDistanceKm =
      Math.round(
        Math.abs(
          destination.latitude -
          origin.latitude,
        ) *
        KM_PER_LATITUDE_DEGREE *
        1000,
      ) / 1000;

    const legDurationSeconds =
      legDistanceKm / 80 * 3600;

    legs.push({
      index,

      origin,
      destination,

      distanceKm: legDistanceKm,

      distanceMeters:
        legDistanceKm * 1000,

      durationSeconds:
        legDurationSeconds,

      durationMinutes:
        legDurationSeconds / 60,
    });

    distanceKm += legDistanceKm;

    durationSeconds += legDurationSeconds;
  }

  return {
    provider: 'osrm',

    distanceKm,

    distanceMeters:
      distanceKm * 1000,

    durationSeconds,

    durationMinutes:
      durationSeconds / 60,

    geometry: {
      type: 'LineString',

      coordinates: points.map(
        (point) => [
          point.longitude,
          point.latitude,
        ],
      ),
    },

    legs,

    liveTrafficIncluded: false,
  };
}

// ============================================
// DEPENDENCY MOCKS
// ============================================

const loadChargersMock = vi.fn(
  async (): Promise<
    readonly JourneyCorridorCharger[]
  > => [],
);

const calculateRouteMock = vi.fn(
  async (
    points: readonly JourneyCoordinates[],
  ): Promise<JourneyRoadRoute> =>
    createRoadRoute(points),
);

function createDependencies(
  overrides: Partial<
    JourneyRouteDependencies
  > = {},
): JourneyRouteDependencies {
  return {
    loadChargers: loadChargersMock,

    calculateRoute: calculateRouteMock,

    ...overrides,
  };
}

// ============================================
// TEST APPLICATION
// ============================================

function createTestApp(
  overrides: Partial<
    JourneyRouteDependencies
  > = {},
) {
  const app = express();

  app.use(express.json());

  app.use(
    '/api/journey',

    createJourneyRouter(
      createDependencies(overrides),
    ),
  );

  return app;
}

// ============================================
// TEST LIFECYCLE
// ============================================

beforeEach(() => {
  loadChargersMock.mockReset();

  loadChargersMock.mockResolvedValue([]);

  calculateRouteMock.mockReset();

  calculateRouteMock.mockImplementation(
    async (points) =>
      createRoadRoute(points),
  );
});

// ============================================
// REQUEST SCHEMA
// ============================================

describe('Journey request schema', () => {
  it('accepts a valid journey request', () => {
    const result =
      journeyPlanRequestSchema.safeParse(
        createRequest(),
      );

    expect(result.success).toBe(true);
  });

  it('applies default journey preferences', () => {
    const input = {
      ...createRequest(),

      preferences: {},
    };

    const result =
      journeyPlanRequestSchema.safeParse(input);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(
        result.data.preferences.optimisation,
      ).toBe('balanced');

      expect(
        result.data.preferences.corridorRadiusKm,
      ).toBe(10);

      expect(
        result.data.preferences.allowMembershipChargers,
      ).toBe(false);
    }
  });

  it('removes duplicate connector types', () => {
    const input = createRequest();

    input.vehicle.connectorTypes = [
      'CCS2',
      'CCS2',
      'Type 2',
    ];

    const result =
      journeyPlanRequestSchema.safeParse(input);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(
        result.data.vehicle.connectorTypes,
      ).toEqual([
        'CCS2',
        'Type 2',
      ]);
    }
  });

  it('rejects duplicate location identifiers', () => {
    const input = createRequest();

    input.destination.id = input.origin.id;

    expect(
      journeyPlanRequestSchema.safeParse(input)
        .success,
    ).toBe(false);
  });

  it('accepts locations with unknown country codes', () => {
    const input = createRequest();

    input.origin.countryCode = null;
    input.origin.source = 'gps';

    expect(
      journeyPlanRequestSchema.safeParse(input)
        .success,
    ).toBe(true);
  });
});

// ============================================
// SUCCESSFUL API RESPONSES
// ============================================

describe('POST /api/journey/plan', () => {
  it('returns a complete journey without charging', async () => {
    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(createRequest());

    expect(response.status).toBe(200);

    expect(response.body).toMatchObject({
      success: true,

      data: {
        status: 'complete',

        countryCode: 'GB',

        chargingStops: [],

        summary: {
          destinationReachable: true,

          reserveMaintained: true,

          plannedDistanceKm: 200,

          chargingStopCount: 0,
        },
      },
    });

    expect(loadChargersMock)
      .toHaveBeenCalledTimes(1);

    expect(calculateRouteMock)
      .toHaveBeenCalledTimes(1);
  });

  it('returns an infeasible result as HTTP 200', async () => {
    const input = createRequest();

    input.destination.latitude =
      BASE_LATITUDE +
      500 / KM_PER_LATITUDE_DEGREE;

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(200);

    expect(response.body).toMatchObject({
      success: true,

      data: {
        status: 'infeasible',

        plannedRoute: null,

        summary: {
          destinationReachable: false,
        },
      },
    });
  });

  it('prevents HTTP caching of journey responses', async () => {
    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(createRequest());

    expect(
      response.headers['cache-control'],
    ).toBe('no-store');
  });

  it('clearly marks simulated reservations', async () => {
    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(createRequest());

    expect(response.body).toMatchObject({
      data: {
        simulatedReservations: true,

        liveTrafficIncluded: false,

        liveChargerAvailabilityIncluded: false,
      },
    });
  });
});

// ============================================
// INVALID API REQUESTS
// ============================================

describe('Journey API request validation', () => {
  it('rejects an empty request body', async () => {
    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send({});

    expect(response.status).toBe(400);

    expect(response.body).toMatchObject({
      success: false,

      error: {
        code: 'INVALID_JOURNEY_REQUEST',

        details: expect.any(Array),
      },
    });

    expect(loadChargersMock)
      .not.toHaveBeenCalled();

    expect(calculateRouteMock)
      .not.toHaveBeenCalled();
  });

  it.each([
    0,
    -10,
    301,
  ])(
    'rejects battery capacity %s',
    async (capacity) => {
      const input = createRequest();

      input.vehicle.batteryCapacityKwh =
        capacity;

      const response = await request(
        createTestApp(),
      )
        .post(ENDPOINT)
        .send(input);

      expect(response.status).toBe(400);

      expect(loadChargersMock)
        .not.toHaveBeenCalled();
    },
  );

  it('rejects invalid starting charge', async () => {
    const input = createRequest();

    input.vehicle.startingSocPercentage = 110;

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects target charge below minimum reserve', async () => {
    const input = createRequest();

    input.vehicle.minimumSocPercentage = 40;

    input.vehicle.targetSocPercentage = 30;

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);

    expect(response.body).toMatchObject({
      error: {
        details: expect.arrayContaining([
          expect.objectContaining({
            field:
              'vehicle.targetSocPercentage',
          }),
        ]),
      },
    });
  });

  it('rejects an empty connector selection', async () => {
    const input = createRequest();

    input.vehicle.connectorTypes = [];

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects invalid geographic coordinates', async () => {
    const input = createRequest();

    input.origin.latitude = 100;

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects unsupported countries', async () => {
    const input = {
      ...createRequest(),

      countryCode: 'FR',
    };

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects departure dates in the past', async () => {
    const input = createRequest();

    input.departureAt =
      new Date(
        Date.now() - HOUR_MS,
      ).toISOString();

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects departure dates without a timezone', async () => {
    const input = createRequest();

    input.departureAt =
      input.departureAt.replace(/Z$/, '');

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects departure dates beyond the supported range', async () => {
    const input = createRequest();

    input.departureAt =
      new Date(
        Date.now() +
        400 * 24 * HOUR_MS,
      ).toISOString();

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects more than five intermediate waypoints', async () => {
    const input = createRequest();

    input.waypoints = Array.from(
      { length: 6 },

      (_, index) => ({
        ...input.origin,

        id: `waypoint-${index}`,

        stopDurationMinutes: 10,
      }),
    );

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects unsupported optimisation modes', async () => {
    const input = {
      ...createRequest(),

      preferences: {
        optimisation: 'cheapest',
      },
    };

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects preferred-only mode without operators', async () => {
    const input = createRequest();

    input.preferences.preferredOperatorsOnly =
      true;

    input.preferences.preferredOperators = [];

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects charging power above the vehicle limit', async () => {
    const input = createRequest();

    input.preferences.minimumChargingPowerKw =
      350;

    input.vehicle.maximumChargingPowerKw =
      150;

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects excessive corridor radius', async () => {
    const input = createRequest();

    input.preferences.corridorRadiusKm = 100;

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });

  it('rejects excessive green waiting time', async () => {
    const input = createRequest();

    input.preferences.maximumGreenWaitingMinutes =
      300;

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(input);

    expect(response.status).toBe(400);
  });
});

// ============================================
// DATABASE AND PROVIDER ERRORS
// ============================================

describe('Journey API error handling', () => {
  it('returns HTTP 503 when the catalogue is unavailable', async () => {
    loadChargersMock.mockRejectedValue(
      new Error('Database unavailable'),
    );

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(createRequest());

    expect(response.status).toBe(503);

    expect(response.body).toMatchObject({
      success: false,

      error: {
        code: 'JOURNEY_DATABASE_ERROR',
      },
    });

    expect(calculateRouteMock)
      .not.toHaveBeenCalled();
  });

  it('returns HTTP 422 when no road route exists', async () => {
    calculateRouteMock.mockRejectedValue(
      new JourneyRoutingError(
        'JOURNEY_ROUTE_NOT_FOUND',
        'No road route found.',
        422,
      ),
    );

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(createRequest());

    expect(response.status).toBe(422);

    expect(response.body).toMatchObject({
      success: false,

      error: {
        code: 'JOURNEY_ROUTE_NOT_FOUND',
      },
    });
  });

  it('returns HTTP 504 for routing provider timeouts', async () => {
    calculateRouteMock.mockRejectedValue(
      new JourneyRoutingError(
        'JOURNEY_ROUTING_TIMEOUT',
        'Routing provider timeout.',
        504,
      ),
    );

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(createRequest());

    expect(response.status).toBe(504);
  });

  it('preserves the routing provider retry header', async () => {
    calculateRouteMock.mockRejectedValue(
      new JourneyRoutingError(
        'JOURNEY_RATE_LIMITED',
        'Routing provider busy.',
        429,
        2,
      ),
    );

    const response = await request(
      createTestApp(),
    )
      .post(ENDPOINT)
      .send(createRequest());

    expect(response.status).toBe(429);

    expect(
      response.headers['retry-after'],
    ).toBe('2');
  });

  it('does not expose unexpected internal error details', async () => {
    calculateRouteMock.mockRejectedValue(
      new Error(
        'Sensitive internal database configuration',
      ),
    );

    const consoleSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    try {
      const response = await request(
        createTestApp(),
      )
        .post(ENDPOINT)
        .send(createRequest());

      expect(response.status).toBe(500);

      expect(response.body).toMatchObject({
        success: false,

        error: {
          code: 'JOURNEY_INTERNAL_ERROR',
        },
      });

      expect(response.text).not.toContain(
        'Sensitive internal database configuration',
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

// ============================================
// CONCURRENT REQUEST PROTECTION
// ============================================

describe('Journey API concurrency protection', () => {
  it('rejects a second active journey request', async () => {
    let signalStarted:
      () => void = () => undefined;

    let releaseCatalogue:
      () => void = () => undefined;

    const started = new Promise<void>(
      (resolve) => {
        signalStarted = resolve;
      },
    );

    const blockedCatalogue = new Promise<
      readonly JourneyCorridorCharger[]
    >(
      (resolve) => {
        releaseCatalogue = () => resolve([]);
      },
    );

    const app = createTestApp({
      loadChargers: async () => {
        signalStarted();

        return blockedCatalogue;
      },
    });

    const firstRequest = request(app)
      .post(ENDPOINT)
      .send(createRequest())
      .then((response) => response);

    try {
      await started;

      const secondResponse = await request(app)
        .post(ENDPOINT)
        .send(createRequest());

      expect(secondResponse.status).toBe(429);

      expect(secondResponse.body).toMatchObject({
        success: false,

        error: {
          code: 'JOURNEY_RATE_LIMITED',
        },
      });

      expect(
        secondResponse.headers['retry-after'],
      ).toBe('5');
    } finally {
      releaseCatalogue();

      await firstRequest;
    }
  });

  it('accepts another request after completion', async () => {
    const app = createTestApp();

    const first = await request(app)
      .post(ENDPOINT)
      .send(createRequest());

    const second = await request(app)
      .post(ENDPOINT)
      .send(createRequest());

    expect(first.status).toBe(200);

    expect(second.status).toBe(200);

    expect(loadChargersMock)
      .toHaveBeenCalledTimes(2);
  });

  it('releases the planning slot after a database failure', async () => {
    loadChargersMock
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      )
      .mockResolvedValueOnce([]);

    const app = createTestApp();

    const first = await request(app)
      .post(ENDPOINT)
      .send(createRequest());

    const second = await request(app)
      .post(ENDPOINT)
      .send(createRequest());

    expect(first.status).toBe(503);

    expect(second.status).toBe(200);
  });

  it('releases the planning slot after a routing failure', async () => {
    calculateRouteMock.mockRejectedValueOnce(
      new JourneyRoutingError(
        'JOURNEY_ROUTING_UNAVAILABLE',
        'Routing unavailable.',
        503,
      ),
    );

    const app = createTestApp();

    const first = await request(app)
      .post(ENDPOINT)
      .send(createRequest());

    const second = await request(app)
      .post(ENDPOINT)
      .send(createRequest());

    expect(first.status).toBe(503);

    expect(second.status).toBe(200);
  });
});
