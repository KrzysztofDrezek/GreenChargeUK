
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  planJourney,
  selectJourneyChargingPath,
} from './journey-planner.service.js';

import type {
  JourneyPlannerDependencies,
} from './journey-planner.service.js';

import {
  createBatteryModel,
} from './journey-battery.service.js';

import {
  findJourneyChargerCandidates,
} from './journey-corridor.service.js';

import type {
  JourneyCorridorCharger,
} from './journey-corridor.service.js';

import type {
  JourneyCoordinates,
  JourneyLocation,
  JourneyPlanRequest,
  JourneyRoadRoute,
  JourneyRoadLeg,
  JourneyEnergyForecast,
} from '../types/journey.types.js';

// ============================================
// CONFIGURATION
// ============================================

const FIXED_NOW = '2026-12-01T08:00:00Z';
const DEPARTURE = '2026-12-01T10:00:00Z';

const KM_PER_LATITUDE_DEGREE = 111.2;
const DRIVING_SPEED_KMH = 80;
const BASE_LATITUDE = 50;
const BASE_LONGITUDE = -1.5;

// ============================================
// LOCATION FIXTURES
// ============================================

function coordinatesAt(
  distanceKm: number,
): JourneyCoordinates {
  return {
    latitude:
      BASE_LATITUDE +
      distanceKm / KM_PER_LATITUDE_DEGREE,

    longitude: BASE_LONGITUDE,
  };
}

function createLocation(
  id: string,
  distanceKm: number,
): JourneyLocation {
  return {
    id,
    displayName: id,

    ...coordinatesAt(distanceKm),

    countryCode: 'GB',
    source: 'geocoding',
  };
}

function createRequest(
  distanceKm = 440,
): JourneyPlanRequest {
  return {
    countryCode: 'GB',

    origin: createLocation('Origin', 0),

    destination:
      createLocation('Destination', distanceKm),

    waypoints: [],

    departureAt: DEPARTURE,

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

      minimumChargingPowerKw: 50,

      maximumDetourMinutes: 20,

      maximumGreenWaitingMinutes: 0,

      preferredOperators: [],

      allowMembershipChargers: false,

      allowPriorArrangementChargers: false,

      allowRestrictedChargers: false,
    },
  };
}

// ============================================
// CHARGER FIXTURES
// ============================================

function createCharger(
  id: string,
  distanceKm: number,

  overrides: Partial<JourneyCorridorCharger> = {},
): JourneyCorridorCharger {
  return {
    id,

    externalId: 1001,

    name: `Charging Station ${id}`,

    operator: 'Test Network',

    address: 'Test Road',

    city: 'Test City',

    postcode: null,

    countryCode: 'GB',

    ...coordinatesAt(distanceKm),

    numberOfPoints: 2,

    usageType: 'Public',

    usageCost: null,

    source: 'open_charge_map',

    lastSyncedAt: FIXED_NOW,
    createdAt: FIXED_NOW,

    access: {
      category: 'public',
    },

    connectors: [
      {
        id: `${id}-connector`,
        chargerId: id,

        connectorType: 'CCS(Type 2)',

        powerKw: 150,

        quantity: 2,

        currentType: 'DC',
      },
    ],

    ...overrides,
  };
}

// ============================================
// MOCK ROAD ROUTING
// ============================================

function createMockRoadRoute(
  points: readonly JourneyCoordinates[],
): JourneyRoadRoute {
  const legs: JourneyRoadLeg[] = [];

  let totalDistanceKm = 0;
  let totalDurationSeconds = 0;

  for (
    let index = 0;
    index < points.length - 1;
    index += 1
  ) {
    const origin = points[index];
    const destination = points[index + 1];

    if (!origin || !destination) {
      throw new Error('Invalid mock route.');
    }

    const distanceKm =
      Math.round(
        Math.abs(
          destination.latitude -
          origin.latitude,
        ) *
        KM_PER_LATITUDE_DEGREE *
        1000,
      ) / 1000;

    const durationSeconds =
      distanceKm / DRIVING_SPEED_KMH * 3600;

    totalDistanceKm += distanceKm;
    totalDurationSeconds += durationSeconds;

    legs.push({
      index,

      origin,
      destination,

      distanceKm,

      distanceMeters:
        distanceKm * 1000,

      durationSeconds,

      durationMinutes:
        durationSeconds / 60,
    });
  }

  return {
    provider: 'osrm',

    distanceKm: totalDistanceKm,

    distanceMeters:
      totalDistanceKm * 1000,

    durationSeconds:
      totalDurationSeconds,

    durationMinutes:
      totalDurationSeconds / 60,

    geometry: {
      type: 'LineString',

      coordinates: points.map((point) => [
        point.longitude,
        point.latitude,
      ]),
    },

    legs,

    liveTrafficIncluded: false,
  };
}

const mockCalculateRoute = vi.fn(
  async (
    points: readonly JourneyCoordinates[],
  ): Promise<JourneyRoadRoute> =>
    createMockRoadRoute(points),
);

// ============================================
// MOCK ENERGY FORECAST
// ============================================

function createForecast(
  from: string,
  to: string,

  percentage: number | null = 65,
): JourneyEnergyForecast {
  const durationMs =
    Date.parse(to) - Date.parse(from);

  const intervalMs = 30 * 60 * 1000;

  const expectedIntervals = durationMs > 0
    ? Math.ceil(Date.parse(to) / intervalMs) -
      Math.floor(Date.parse(from) / intervalMs)
    : 0;

  const available =
    percentage !== null &&
    expectedIntervals > 0;

  return {
    status:
      available
        ? 'complete'
        : 'unavailable',

    from,
    to,

    averageCleanEnergyPercentage:
      available ? percentage : null,

    coveragePercentage:
      available ? 100 : 0,

    expectedIntervals,

    availableIntervals:
      available ? expectedIntervals : 0,

    fetchedAt:
      available ? FIXED_NOW : null,
  };
}

const mockEnergyForecast = vi.fn(
  async (
    from: string,
    to: string,
  ): Promise<JourneyEnergyForecast> =>
    createForecast(from, to),
);

const mockReservationAvailability = vi.fn(
  async (
    _chargerId: string,
    _from: string,
    _to: string,
  ): Promise<boolean> => true,
);

function createDependencies():
  JourneyPlannerDependencies {
  return {
    calculateRoute:
      mockCalculateRoute,

    getEnergyForecast:
      mockEnergyForecast,

    checkReservationAvailability:
      mockReservationAvailability,
  };
}

// ============================================
// TEST LIFECYCLE
// ============================================

beforeEach(() => {
  vi.useFakeTimers();

  vi.setSystemTime(
    new Date(FIXED_NOW),
  );

  mockCalculateRoute.mockReset();

  mockCalculateRoute.mockImplementation(
    async (points) =>
      createMockRoadRoute(points),
  );

  mockEnergyForecast.mockReset();

  mockEnergyForecast.mockImplementation(
    async (from, to) =>
      createForecast(from, to),
  );

  mockReservationAvailability.mockReset();

  mockReservationAvailability
    .mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ============================================
// DIRECT JOURNEY
// ============================================

describe('Journey planner direct journeys', () => {
  it('plans a journey without charging when range is sufficient', async () => {
    const result = await planJourney(
      createRequest(200),
      [],
      createDependencies(),
    );

    expect(result.status).toBe('complete');

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.summary.reserveMaintained,
    ).toBe(true);

    expect(result.chargingStops).toHaveLength(0);

    expect(
      result.summary.arrivalSocPercentage,
    ).toBeCloseTo(30);

    expect(
      result.summary.plannedDistanceKm,
    ).toBeCloseTo(200);

    expect(
      result.summary.estimatedDrivingEnergyKwh,
    ).toBeCloseTo(30);

    expect(mockCalculateRoute)
      .toHaveBeenCalledTimes(1);

    expect(mockEnergyForecast)
      .not.toHaveBeenCalled();
  });

  it('accepts a direct journey exactly at the reserve boundary', async () => {
    const result = await planJourney(
      createRequest(260),
      [],
      createDependencies(),
    );

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.summary.arrivalSocPercentage,
    ).toBeCloseTo(15);

    expect(
      result.summary.reserveMaintained,
    ).toBe(true);
  });

  it('includes departure and arrival timeline events', async () => {
    const result = await planJourney(
      createRequest(200),
      [],
      createDependencies(),
    );

    expect(
      result.timeline[0]?.type,
    ).toBe('departure');

    expect(
      result.timeline.at(-1)?.type,
    ).toBe('arrival');

    expect(
      result.timeline.some(
        (event) =>
          event.type === 'driving',
      ),
    ).toBe(true);
  });
});

// ============================================
// CHARGING PATH SELECTION
// ============================================

describe('Journey charging path selection', () => {
  it('selects no charging stops for a reachable destination', () => {
    const request = createRequest(200);

    const route = createMockRoadRoute([
      request.origin,
      request.destination,
    ]);

    const path = selectJourneyChargingPath(
      request,

      createBatteryModel(request.vehicle),

      route,

      [],
    );

    expect(path).toEqual([]);
  });

  it('returns null when no safe charging path exists', () => {
    const request = createRequest(440);

    const route = createMockRoadRoute([
      request.origin,
      request.destination,
    ]);

    const path = selectJourneyChargingPath(
      request,

      createBatteryModel(request.vehicle),

      route,

      [],
    );

    expect(path).toBeNull();
  });

  it('selects a reachable intermediate charger', () => {
    const request = createRequest(440);

    const route = createMockRoadRoute([
      request.origin,
      request.destination,
    ]);

    const candidates = findJourneyChargerCandidates(
      route,

      [
        createCharger('reachable', 200),
        createCharger('unreachable', 300),
      ],

      request.vehicle,
      request.preferences,
    );

    const path = selectJourneyChargingPath(
      request,

      createBatteryModel(request.vehicle),

      route,
      candidates,
    );

    expect(path).toHaveLength(1);

    expect(
      path?.[0]?.chargerId,
    ).toBe('reachable');
  });

  it('does not select excluded charging stations', () => {
    const request = createRequest(440);

    const route = createMockRoadRoute([
      request.origin,
      request.destination,
    ]);

    const candidates = findJourneyChargerCandidates(
      route,

      [
        createCharger('excluded', 200),
      ],

      request.vehicle,
      request.preferences,
    );

    const path = selectJourneyChargingPath(
      request,

      createBatteryModel(request.vehicle),

      route,
      candidates,

      new Set(['excluded']),
    );

    expect(path).toBeNull();
  });
});

// ============================================
// SINGLE CHARGING STOP
// ============================================

describe('Journey planner charging stops', () => {
  it('plans a journey requiring one charging stop', async () => {
    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(result.status).toBe('complete');

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(result.chargingStops).toHaveLength(1);

    const stop = result.chargingStops[0];

    expect(
      stop?.charger.chargerId,
    ).toBe('station-a');

    expect(
      stop?.batteryOnArrival.socPercentage,
    ).toBeCloseTo(30);

    expect(
      stop?.batteryOnDeparture.socPercentage,
    ).toBeCloseTo(80);

    expect(
      result.summary.arrivalSocPercentage,
    ).toBeCloseTo(20);

    expect(
      result.summary.chargingMinutes,
    ).toBe(14);

    expect(
      result.summary.reserveMaintained,
    ).toBe(true);
  });

  it('increases charging target when required for the next leg', async () => {
    const result = await planJourney(
      createRequest(500),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.chargingStops[0]
        ?.batteryOnDeparture.socPercentage,
    ).toBeCloseTo(90);

    expect(
      result.summary.arrivalSocPercentage,
    ).toBeCloseTo(15);
  });

  it('checks demo reservation availability', async () => {
    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      mockReservationAvailability,
    ).toHaveBeenCalledTimes(1);

    expect(
      result.chargingStops[0]
        ?.simulatedReservationAvailable,
    ).toBe(true);

    expect(
      result.chargingStops[0]
        ?.liveAvailabilityVerified,
    ).toBe(false);
  });

  it('handles unavailable demo reservations', async () => {
    mockReservationAvailability
      .mockResolvedValue(false);

    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      result.chargingStops[0]
        ?.simulatedReservationAvailable,
    ).toBe(false);

    expect(
      result.summary.destinationReachable,
    ).toBe(true);
  });

  it('handles reservation service failures', async () => {
    mockReservationAvailability
      .mockRejectedValue(
        new Error('Database unavailable'),
      );

    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      result.chargingStops[0]
        ?.simulatedReservationAvailable,
    ).toBe(false);
  });
});

// ============================================
// MULTIPLE CHARGING STOPS
// ============================================

describe('Journey planner long-distance travel', () => {
  it('plans multiple charging stops while preserving reserve', async () => {
    const result = await planJourney(
      createRequest(720),

      [
        createCharger('station-a', 220),
        createCharger('station-b', 460),
      ],

      createDependencies(),
    );

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.summary.reserveMaintained,
    ).toBe(true);

    expect(
      result.chargingStops.map(
        (stop) => stop.charger.chargerId,
      ),
    ).toEqual([
      'station-a',
      'station-b',
    ]);

    expect(
      result.summary.minimumObservedSocPercentage,
    ).toBeGreaterThanOrEqual(15 - 0.000001);

    expect(
      result.summary.arrivalSocPercentage,
    ).toBeCloseTo(15);
  });

  it('preserves intermediate waypoints and waiting time', async () => {
    const request = createRequest(440);

    request.waypoints = [
      {
        ...createLocation('Waypoint A', 100),

        stopDurationMinutes: 30,
      },
      {
        ...createLocation('Waypoint B', 300),

        stopDurationMinutes: 45,
      },
    ];

    const result = await planJourney(
      request,

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.summary.waypointMinutes,
    ).toBe(75);

    expect(
      result.timeline
        .filter(
          (event) =>
            event.type === 'waypoint',
        )
        .map((event) => event.title),
    ).toEqual([
      'Waypoint A',
      'Waypoint B',
    ]);

    expect(
      result.plannedRoute?.legs,
    ).toHaveLength(4);
  });
});

// ============================================
// INFEASIBLE JOURNEYS
// ============================================

describe('Journey planner infeasible journeys', () => {
  it('rejects a journey without sufficient charging coverage', async () => {
    const result = await planJourney(
      createRequest(440),

      [],

      createDependencies(),
    );

    expect(result.status).toBe('infeasible');

    expect(
      result.summary.destinationReachable,
    ).toBe(false);

    expect(result.plannedRoute).toBeNull();

    expect(
      result.warnings.some(
        (warning) =>
          warning.code ===
          'DESTINATION_NOT_REACHABLE',
      ),
    ).toBe(true);
  });

  it('rejects starting battery below the required reserve', async () => {
    const request = createRequest(100);

    request.vehicle.startingSocPercentage = 10;

    const result = await planJourney(
      request,

      [],

      createDependencies(),
    );

    expect(result.status).toBe('infeasible');

    expect(
      result.warnings.some(
        (warning) =>
          warning.code ===
          'INSUFFICIENT_STARTING_CHARGE',
      ),
    ).toBe(true);
  });

  it('rejects incompatible charging connectors', async () => {
    const request = createRequest(440);

    request.vehicle.connectorTypes = ['CHAdeMO'];

    const result = await planJourney(
      request,

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(result.status).toBe('infeasible');

    expect(result.candidates).toHaveLength(0);
  });

  it('rejects restricted chargers unless enabled', async () => {
    const result = await planJourney(
      createRequest(440),

      [
        createCharger(
          'restricted-station',

          200,

          {
            access: {
              category: 'restricted',
            },
          },
        ),
      ],

      createDependencies(),
    );

    expect(result.status).toBe('infeasible');
  });

  it('rejects departure dates in the past', async () => {
    const request = createRequest(100);

    request.departureAt =
      '2026-11-30T10:00:00Z';

    await expect(
      planJourney(
        request,
        [],
        createDependencies(),
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_DEPARTURE_TIME',
    });
  });
});

// ============================================
// REAL ROAD DISTANCE VERIFICATION
// ============================================

describe('Journey planner road verification', () => {
  it('rejects a charger when actual road distance exceeds range', async () => {
    mockCalculateRoute.mockImplementation(
      async (points) => {
        const route =
          createMockRoadRoute(points);

        if (points.length === 3) {
          const firstLeg = route.legs[0];

          if (firstLeg) {
            const originalDistance =
              firstLeg.distanceKm;

            firstLeg.distanceKm = 280;

            firstLeg.distanceMeters =
              280_000;

            firstLeg.durationMinutes = 210;

            firstLeg.durationSeconds =
              12_600;

            route.distanceKm +=
              280 - originalDistance;

            route.distanceMeters =
              route.distanceKm * 1000;
          }
        }

        return route;
      },
    );

    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(result.status).toBe('infeasible');

    expect(
      result.summary.destinationReachable,
    ).toBe(false);
  });

  it('tries another charger after road verification fails', async () => {
    const request = createRequest(440);

    const firstCharger =
      createCharger('station-a', 200);

    const secondCharger =
      createCharger('station-b', 220);

    mockCalculateRoute.mockImplementation(
      async (points) => {
        const route =
          createMockRoadRoute(points);

        if (
          points.length === 3 &&
          Math.abs(
            (points[1]?.latitude ?? 0) -
            firstCharger.latitude,
          ) < 0.000001
        ) {
          const firstLeg = route.legs[0];

          if (firstLeg) {
            firstLeg.distanceKm = 280;
            firstLeg.distanceMeters = 280_000;
          }
        }

        return route;
      },
    );

    const result = await planJourney(
      request,

      [
        firstCharger,
        secondCharger,
      ],

      createDependencies(),
    );

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.chargingStops[0]
        ?.charger.chargerId,
    ).toBe('station-b');
  });

  it('reports verified zero detour for a charger on the route', async () => {
    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      result.chargingStops[0]
        ?.detourDistanceKm,
    ).toBeCloseTo(0);

    expect(
      result.chargingStops[0]
        ?.detourMinutes,
    ).toBeCloseTo(0);
  });

  it('marks unavailable independent detour verification as partial', async () => {
    mockCalculateRoute
      .mockResolvedValueOnce(
        createMockRoadRoute([
          coordinatesAt(0),
          coordinatesAt(440),
        ]),
      )
      .mockResolvedValueOnce(
        createMockRoadRoute([
          coordinatesAt(0),
          coordinatesAt(200),
          coordinatesAt(440),
        ]),
      )
      .mockRejectedValueOnce(
        new Error('Detour provider unavailable'),
      );

    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(result.status).toBe('partial');

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.warnings.some(
        (warning) =>
          warning.code ===
          'DETOUR_ESTIMATE_UNAVAILABLE',
      ),
    ).toBe(true);
  });
});

// ============================================
// ENERGY OPTIMISATION
// ============================================

describe('Journey planner energy optimisation', () => {
  it('includes real forecast percentages in the journey summary', async () => {
    const result = await planJourney(
      createRequest(440),

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      result.summary
        .averageChargingCleanEnergyPercentage,
    ).toBeCloseTo(65);

    expect(
      result.summary.forecastCoveragePercentage,
    ).toBeCloseTo(100);
  });

  it('falls back when energy forecasts are unavailable', async () => {
    const request = createRequest(440);

    request.preferences.optimisation =
      'greenest';

    mockEnergyForecast.mockImplementation(
      async (from, to) =>
        createForecast(from, to, null),
    );

    const result = await planJourney(
      request,

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(result.status).toBe('partial');

    expect(
      result.optimisationRequested,
    ).toBe('greenest');

    expect(
      result.optimisationApplied,
    ).toBe('fastest');

    expect(
      result.summary
        .averageChargingCleanEnergyPercentage,
    ).toBeNull();

    expect(
      result.warnings.some(
        (warning) =>
          warning.code ===
          'OPTIMISATION_FALLBACK',
      ),
    ).toBe(true);
  });

  it('selects a cleaner charging window when waiting is allowed', async () => {
    const request = createRequest(440);

    request.preferences.optimisation =
      'greenest';

    request.preferences
      .maximumGreenWaitingMinutes = 30;

    mockEnergyForecast.mockImplementation(
      async (from, to) => {
        const percentage =
          Date.parse(from) >=
          Date.parse('2026-12-01T13:00:00Z')
            ? 90
            : 30;

        return createForecast(
          from,
          to,
          percentage,
        );
      },
    );

    const result = await planJourney(
      request,

      [
        createCharger('station-a', 200),
      ],

      createDependencies(),
    );

    expect(
      result.summary.waitingMinutes,
    ).toBe(30);

    expect(
      result.summary
        .averageChargingCleanEnergyPercentage,
    ).toBeCloseTo(90);

    expect(
      result.timeline.some(
        (event) =>
          event.type === 'waiting',
      ),
    ).toBe(true);
  });
});

// ============================================
// ACCESS AND SAFETY INFORMATION
// ============================================

describe('Journey planner access information', () => {
  it('warns about membership access requirements', async () => {
    const request = createRequest(440);

    request.preferences.allowMembershipChargers =
      true;

    const result = await planJourney(
      request,

      [
        createCharger(
          'membership-station',

          200,

          {
            access: {
              category: 'membership',
            },
          },
        ),
      ],

      createDependencies(),
    );

    expect(
      result.summary.destinationReachable,
    ).toBe(true);

    expect(
      result.warnings.some(
        (warning) =>
          warning.code ===
          'ACCESS_CONFIRMATION_REQUIRED',
      ),
    ).toBe(true);
  });

  it('clearly identifies simulated reservations and estimates', async () => {
    const result = await planJourney(
      createRequest(100),

      [],

      createDependencies(),
    );

    expect(
      result.simulatedReservations,
    ).toBe(true);

    expect(
      result.liveTrafficIncluded,
    ).toBe(false);

    expect(
      result.liveChargerAvailabilityIncluded,
    ).toBe(false);

    expect(
      result.warnings.map(
        (warning) => warning.code,
      ),
    ).toEqual(
      expect.arrayContaining([
        'LIVE_AVAILABILITY_NOT_VERIFIED',
        'LIVE_TRAFFIC_NOT_INCLUDED',
        'ESTIMATED_BATTERY_CONSUMPTION',
      ]),
    );
  });
});
