
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  apiClient,
  ApiClientError,
} from './api.client';

import {
  buildJourneyRequest,
  planJourney,
  planJourneyFromForm,
  validateJourneyForm,
  validateJourneyPreferences,
  validateJourneyRequest,
  validateJourneyVehicle,
} from './journey.api';

import {
  createDefaultJourneyForm,
  createDefaultJourneyVehicle,
  createDefaultJourneyPreferences,
  JOURNEY_API_TIMEOUT_MS,
  JOURNEY_LIMITS,
} from '../types/journey.types';

import type {
  JourneyFormValues,
  JourneyPlanRequest,
  JourneyVehicle,
  JourneyPreferences,
} from '../types/journey.types';

import type {
  SelectedLocation,
} from '../types/geocoding.types';

// ============================================
// TEST CONFIGURATION
// ============================================

const NOW = '2026-12-01T10:00:00.000Z';

const DEPARTURE = '2026-12-01T12:00:00.000Z';

const NOW_TIMESTAMP = Date.parse(NOW);

function createLocation(
  id: string,
  displayName: string,
  latitude: number,
  longitude: number,
): SelectedLocation {
  return {
    id,
    displayName,
    latitude,
    longitude,
    countryCode: 'GB',
    source: 'map',
    postcode: null,
    city: null,
    street: null,
    houseNumber: null,
    provider: null,
  };
}

function createValidForm(): JourneyFormValues {
  return {
    ...createDefaultJourneyForm(),

    origin: createLocation(
      'dover',
      'Dover',
      51.1279,
      1.3134,
    ),

    destination: createLocation(
      'newcastle',
      'Newcastle upon Tyne',
      54.9783,
      -1.6178,
    ),

    departureAt: DEPARTURE,

    vehicle: {
      ...createDefaultJourneyVehicle(),
      connectorTypes: ['CCS2'],
    },

    preferences:
      createDefaultJourneyPreferences(),
  };
}

function createValidRequest(): JourneyPlanRequest {
  return buildJourneyRequest(
    createValidForm(),
  );
}

function createValidResponse() {
  const request = createValidRequest();

  const route = {
    provider: 'osrm',
    distanceMeters: 562000,
    distanceKm: 562,
    durationSeconds: 24000,
    durationMinutes: 400,

    geometry: {
      type: 'LineString',
      coordinates: [
        [1.3134, 51.1279],
        [-1.6178, 54.9783],
      ],
    },

    legs: [],
    liveTrafficIncluded: false,
  };

  return {
    status: 'complete',
    countryCode: 'GB',

    optimisationRequested:
      request.preferences.optimisation,

    optimisationApplied:
      request.preferences.optimisation,

    origin: request.origin,
    destination: request.destination,
    waypoints: [],
    vehicle: request.vehicle,

    batteryModel: {
      batteryCapacityKwh: 60,
      estimatedConsumptionKwhPerKm: 0.15,
    },

    originalRoute: route,
    plannedRoute: route,

    candidates: [],
    chargingStops: [],
    timeline: [],
    warnings: [],

    summary: {
      destinationReachable: true,
      reserveMaintained: true,
    },

    calculatedAt: NOW,

    simulatedReservations: true,
    liveTrafficIncluded: false,
    liveChargerAvailabilityIncluded: false,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ============================================
// VEHICLE VALIDATION
// ============================================

describe('Journey vehicle validation', () => {
  it('accepts a valid vehicle', () => {
    expect(
      validateJourneyVehicle(
        createDefaultJourneyVehicle(),
      ),
    ).toEqual([]);
  });

  const invalidVehicles: {
    name: string;
    changes: Partial<JourneyVehicle>;
    field: string;
  }[] = [
    {
      name: 'battery capacity below minimum',
      changes: { batteryCapacityKwh: 9 },
      field: 'vehicle.batteryCapacityKwh',
    },
    {
      name: 'battery capacity above maximum',
      changes: { batteryCapacityKwh: 301 },
      field: 'vehicle.batteryCapacityKwh',
    },
    {
      name: 'non-finite battery capacity',
      changes: { batteryCapacityKwh: NaN },
      field: 'vehicle.batteryCapacityKwh',
    },
    {
      name: 'range below minimum',
      changes: { estimatedRangeKm: 49 },
      field: 'vehicle.estimatedRangeKm',
    },
    {
      name: 'range above maximum',
      changes: { estimatedRangeKm: 1501 },
      field: 'vehicle.estimatedRangeKm',
    },
    {
      name: 'starting battery below minimum',
      changes: { startingSocPercentage: 0 },
      field: 'vehicle.startingSocPercentage',
    },
    {
      name: 'starting battery above maximum',
      changes: { startingSocPercentage: 101 },
      field: 'vehicle.startingSocPercentage',
    },
    {
      name: 'reserve below minimum',
      changes: { minimumSocPercentage: 4 },
      field: 'vehicle.minimumSocPercentage',
    },
    {
      name: 'reserve above maximum',
      changes: { minimumSocPercentage: 51 },
      field: 'vehicle.minimumSocPercentage',
    },
    {
      name: 'target below minimum',
      changes: { targetSocPercentage: 19 },
      field: 'vehicle.targetSocPercentage',
    },
    {
      name: 'target above maximum',
      changes: { targetSocPercentage: 101 },
      field: 'vehicle.targetSocPercentage',
    },
    {
      name: 'target equal to reserve',
      changes: {
        minimumSocPercentage: 30,
        targetSocPercentage: 30,
      },
      field: 'vehicle.targetSocPercentage',
    },
    {
      name: 'target below reserve',
      changes: {
        minimumSocPercentage: 40,
        targetSocPercentage: 30,
      },
      field: 'vehicle.targetSocPercentage',
    },
    {
      name: 'zero charging power',
      changes: { maximumChargingPowerKw: 0 },
      field: 'vehicle.maximumChargingPowerKw',
    },
    {
      name: 'excessive charging power',
      changes: { maximumChargingPowerKw: 501 },
      field: 'vehicle.maximumChargingPowerKw',
    },
    {
      name: 'efficiency below minimum',
      changes: { chargingEfficiencyPercentage: 69 },
      field: 'vehicle.chargingEfficiencyPercentage',
    },
    {
      name: 'efficiency above maximum',
      changes: { chargingEfficiencyPercentage: 101 },
      field: 'vehicle.chargingEfficiencyPercentage',
    },
    {
      name: 'missing connectors',
      changes: { connectorTypes: [] },
      field: 'vehicle.connectorTypes',
    },
    {
      name: 'blank connector',
      changes: { connectorTypes: [' '] },
      field: 'vehicle.connectorTypes',
    },
    {
      name: 'too many connectors',
      changes: {
        connectorTypes: Array.from(
          { length: 11 },
          (_, index) => `Connector ${index}`,
        ),
      },
      field: 'vehicle.connectorTypes',
    },
  ];

  it.each(invalidVehicles)(
    'rejects $name',
    ({ changes, field }) => {
      const issues = validateJourneyVehicle({
        ...createDefaultJourneyVehicle(),
        ...changes,
      });

      expect(
        issues.map((issue) => issue.field),
      ).toContain(field);
    },
  );

  it('accepts supported battery capacity boundaries', () => {
    for (const capacity of [
      JOURNEY_LIMITS.minimumBatteryCapacityKwh,
      JOURNEY_LIMITS.maximumBatteryCapacityKwh,
    ]) {
      expect(
        validateJourneyVehicle({
          ...createDefaultJourneyVehicle(),
          batteryCapacityKwh: capacity,
        }),
      ).toEqual([]);
    }
  });
});

// ============================================
// PREFERENCES VALIDATION
// ============================================

describe('Journey preferences validation', () => {
  it('accepts default preferences', () => {
    expect(
      validateJourneyPreferences(
        createDefaultJourneyPreferences(),
        createDefaultJourneyVehicle(),
      ),
    ).toEqual([]);
  });

  const invalidPreferences: {
    name: string;
    changes: Partial<JourneyPreferences>;
    field: string;
  }[] = [
    {
      name: 'corridor below minimum',
      changes: { corridorRadiusKm: 0 },
      field: 'preferences.corridorRadiusKm',
    },
    {
      name: 'corridor above maximum',
      changes: { corridorRadiusKm: 51 },
      field: 'preferences.corridorRadiusKm',
    },
    {
      name: 'negative detour',
      changes: { maximumDetourMinutes: -1 },
      field: 'preferences.maximumDetourMinutes',
    },
    {
      name: 'excessive detour',
      changes: { maximumDetourMinutes: 61 },
      field: 'preferences.maximumDetourMinutes',
    },
    {
      name: 'negative minimum charging power',
      changes: { minimumChargingPowerKw: -1 },
      field: 'preferences.minimumChargingPowerKw',
    },
    {
      name: 'charging power above vehicle limit',
      changes: { minimumChargingPowerKw: 151 },
      field: 'preferences.minimumChargingPowerKw',
    },
    {
      name: 'negative green waiting time',
      changes: { maximumGreenWaitingMinutes: -1 },
      field: 'preferences.maximumGreenWaitingMinutes',
    },
    {
      name: 'excessive green waiting time',
      changes: { maximumGreenWaitingMinutes: 181 },
      field: 'preferences.maximumGreenWaitingMinutes',
    },
    {
      name: 'preferred-only mode without operators',
      changes: {
        preferredOperatorsOnly: true,
        preferredOperators: [],
      },
      field: 'preferences.preferredOperators',
    },
    {
      name: 'blank preferred operator',
      changes: { preferredOperators: [' '] },
      field: 'preferences.preferredOperators',
    },
    {
      name: 'too many preferred operators',
      changes: {
        preferredOperators: Array.from(
          { length: 51 },
          (_, index) => `Operator ${index}`,
        ),
      },
      field: 'preferences.preferredOperators',
    },
  ];

  it.each(invalidPreferences)(
    'rejects $name',
    ({ changes, field }) => {
      const issues = validateJourneyPreferences(
        {
          ...createDefaultJourneyPreferences(),
          ...changes,
        },
        {
          ...createDefaultJourneyVehicle(),
          maximumChargingPowerKw: 150,
        },
      );

      expect(
        issues.map((issue) => issue.field),
      ).toContain(field);
    },
  );

  it('accepts preferred-only mode with an operator', () => {
    expect(
      validateJourneyPreferences(
        {
          ...createDefaultJourneyPreferences(),
          preferredOperatorsOnly: true,
          preferredOperators: ['IONITY'],
        },
        createDefaultJourneyVehicle(),
      ),
    ).toEqual([]);
  });
});

// ============================================
// REQUEST VALIDATION
// ============================================

describe('Journey request validation', () => {
  it('accepts a complete valid request', () => {
    expect(
      validateJourneyRequest(
        createValidRequest(),
        NOW_TIMESTAMP,
      ),
    ).toEqual([]);
  });

  it('rejects invalid origin coordinates', () => {
    const request = createValidRequest();

    request.origin.latitude = 91;

    expect(
      validateJourneyRequest(request)
        .map((issue) => issue.field),
    ).toContain('origin');
  });

  it('rejects invalid destination coordinates', () => {
    const request = createValidRequest();

    request.destination.longitude = -181;

    expect(
      validateJourneyRequest(request)
        .map((issue) => issue.field),
    ).toContain('destination');
  });

  it('rejects empty location identifiers', () => {
    const request = createValidRequest();

    request.origin.id = '';

    expect(
      validateJourneyRequest(request)
        .map((issue) => issue.field),
    ).toContain('origin.id');
  });

  it('rejects empty location names', () => {
    const request = createValidRequest();

    request.destination.displayName = ' ';

    expect(
      validateJourneyRequest(request)
        .map((issue) => issue.field),
    ).toContain('destination.displayName');
  });

  it('rejects locations outside the UK', () => {
    const request = createValidRequest();

    request.destination.countryCode = 'FR';

    expect(
      validateJourneyRequest(request)
        .map((issue) => issue.field),
    ).toContain('destination.countryCode');
  });

  it('accepts locations with unknown country', () => {
    const request = createValidRequest();

    request.origin.countryCode = null;

    expect(
      validateJourneyRequest(request),
    ).toEqual([]);
  });

  it('rejects duplicate location identifiers', () => {
    const request = createValidRequest();

    request.destination.id = request.origin.id;

    expect(
      validateJourneyRequest(request)
        .map((issue) => issue.field),
    ).toContain('locations');
  });

  it('rejects too many intermediate stops', () => {
    const request = createValidRequest();

    request.waypoints = Array.from(
      {
        length:
          JOURNEY_LIMITS.maximumWaypoints + 1,
      },
      (_, index) => ({
        ...request.origin,
        id: `waypoint-${index}`,
        stopDurationMinutes: 15,
      }),
    );

    expect(
      validateJourneyRequest(request)
        .map((issue) => issue.field),
    ).toContain('waypoints');
  });

  it.each([-1, 1.5, 721])(
    'rejects invalid stop duration: %s',
    (stopDurationMinutes) => {
      const request = createValidRequest();

      request.waypoints = [
        {
          ...request.origin,
          id: 'intermediate',
          stopDurationMinutes,
        },
      ];

      expect(
        validateJourneyRequest(request)
          .map((issue) => issue.field),
      ).toContain(
        'waypoints.0.stopDurationMinutes',
      );
    },
  );

  it.each([
    '',
    'invalid-date',
    '2026-12-01T12:00:00',
    '2026-12-01T09:59:00Z',
    '2028-01-01T12:00:00Z',
  ])(
    'rejects invalid departure: %s',
    (departureAt) => {
      const request = createValidRequest();

      request.departureAt = departureAt;

      expect(
        validateJourneyRequest(request)
          .map((issue) => issue.field),
      ).toContain('departureAt');
    },
  );

  it('accepts an ISO departure with timezone offset', () => {
    const request = createValidRequest();

    request.departureAt =
      '2026-12-01T13:00:00+01:00';

    expect(
      validateJourneyRequest(request),
    ).toEqual([]);
  });

  it('accepts the maximum departure horizon', () => {
    const request = createValidRequest();

    request.departureAt = new Date(
      NOW_TIMESTAMP +
        JOURNEY_LIMITS.maximumDepartureDaysAhead *
          86_400_000,
    ).toISOString();

    expect(
      validateJourneyRequest(request),
    ).toEqual([]);
  });
});

// ============================================
// FORM VALIDATION AND REQUEST BUILDING
// ============================================

describe('Journey form and request building', () => {
  it('builds a valid request', () => {
    const form = createValidForm();

    const request = buildJourneyRequest(form);

    expect(request.countryCode).toBe('GB');

    expect(request.origin.id).toBe('dover');

    expect(request.destination.id).toBe(
      'newcastle',
    );

    expect(request.departureAt).toBe(DEPARTURE);
  });

  it('accepts a valid form', () => {
    expect(
      validateJourneyForm(createValidForm()),
    ).toEqual([]);
  });

  it('rejects an unconfirmed origin', () => {
    const form = createValidForm();

    form.origin = null;

    expect(
      validateJourneyForm(form)
        .map((issue) => issue.field),
    ).toContain('origin');
  });

  it('rejects an unconfirmed destination', () => {
    const form = createValidForm();

    form.destination = null;

    expect(
      validateJourneyForm(form)
        .map((issue) => issue.field),
    ).toContain('destination');
  });

  it('rejects an unconfirmed waypoint', () => {
    const form = createValidForm();

    form.waypoints = [
      {
        id: 'waypoint-1',
        location: null,
        stopDurationMinutes: 15,
      },
    ];

    expect(
      validateJourneyForm(form)
        .map((issue) => issue.field),
    ).toContain('waypoints.0');
  });

  it('preserves confirmed waypoint duration', () => {
    const form = createValidForm();

    form.waypoints = [
      {
        id: 'waypoint-1',

        location: createLocation(
          'cambridge',
          'Cambridge',
          52.2053,
          0.1218,
        ),

        stopDurationMinutes: 45,
      },
    ];

    expect(
      buildJourneyRequest(form).waypoints,
    ).toEqual([
      expect.objectContaining({
        id: 'cambridge',
        stopDurationMinutes: 45,
      }),
    ]);
  });

  it('trims and deduplicates connector types', () => {
    const form = createValidForm();

    form.vehicle.connectorTypes = [
      ' CCS2 ',
      'CCS2',
      'Type2',
    ];

    expect(
      buildJourneyRequest(form)
        .vehicle.connectorTypes,
    ).toEqual(['CCS2', 'Type2']);
  });

  it('normalises preferred operators', () => {
    const form = createValidForm();

    form.preferences.preferredOperators = [
      ' IONITY ',
      'IONITY',
      ' ',
      'BP Pulse',
    ];

    expect(
      buildJourneyRequest(form)
        .preferences.preferredOperators,
    ).toEqual(['IONITY', 'BP Pulse']);
  });

  it('does not mutate the original form', () => {
    const form = createValidForm();

    form.vehicle.connectorTypes = [
      ' CCS2 ',
      'CCS2',
    ];

    const original = structuredClone(form);

    buildJourneyRequest(form);

    expect(form).toEqual(original);
  });

  it('throws a structured validation error', () => {
    const form = createValidForm();

    form.origin = null;

    expect(
      () => buildJourneyRequest(form),
    ).toThrow(ApiClientError);
  });
});

// ============================================
// API COMMUNICATION
// ============================================

describe('Journey planning API', () => {
  it('posts a valid request with the default timeout', async () => {
    const request = createValidRequest();

    const response = createValidResponse();

    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(response);

    await expect(
      planJourney(request),
    ).resolves.toEqual(response);

    expect(post).toHaveBeenCalledOnce();

    expect(post).toHaveBeenCalledWith(
      '/journey/plan',
      request,
      {
        signal: undefined,
        timeoutMs: JOURNEY_API_TIMEOUT_MS,
      },
    );
  });

  it('forwards the abort signal and custom timeout', async () => {
    const request = createValidRequest();

    const controller = new AbortController();

    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(createValidResponse());

    await planJourney(request, {
      signal: controller.signal,
      timeoutMs: 90_000,
    });

    expect(post).toHaveBeenCalledWith(
      '/journey/plan',
      request,
      {
        signal: controller.signal,
        timeoutMs: 90_000,
      },
    );
  });

  it('does not send invalid requests', async () => {
    const request = createValidRequest();

    request.vehicle.batteryCapacityKwh = 0;

    const post = vi.spyOn(apiClient, 'post');

    await expect(
      planJourney(request),
    ).rejects.toMatchObject({
      code: 'INVALID_JOURNEY_REQUEST',
      status: 400,
    });

    expect(post).not.toHaveBeenCalled();
  });

  it('preserves backend errors', async () => {
    const error = new ApiClientError(
      'ROUTING_UNAVAILABLE',
      'Routing service unavailable.',
      503,
    );

    vi.spyOn(apiClient, 'post')
      .mockRejectedValue(error);

    await expect(
      planJourney(createValidRequest()),
    ).rejects.toBe(error);
  });

  it('preserves rate-limit errors', async () => {
    const error = new ApiClientError(
      'ROUTING_BUSY',
      'Routing service is busy.',
      429,
    );

    vi.spyOn(apiClient, 'post')
      .mockRejectedValue(error);

    await expect(
      planJourney(createValidRequest()),
    ).rejects.toBe(error);
  });

  it('plans a journey directly from the form', async () => {
    const response = createValidResponse();

    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(response);

    await expect(
      planJourneyFromForm(createValidForm()),
    ).resolves.toEqual(response);

    expect(post).toHaveBeenCalledOnce();
  });

  it('does not send an invalid form', async () => {
    const form = createValidForm();

    form.destination = null;

    const post = vi.spyOn(apiClient, 'post');

    await expect(
      planJourneyFromForm(form),
    ).rejects.toMatchObject({
      code: 'INVALID_JOURNEY_REQUEST',
      status: 400,
    });

    expect(post).not.toHaveBeenCalled();
  });
});

// ============================================
// API RESPONSE VALIDATION
// ============================================

describe('Journey API response validation', () => {
  const invalidResponses: {
    name: string;
    create: () => unknown;
  }[] = [
    {
      name: 'null response',
      create: () => null,
    },
    {
      name: 'empty response',
      create: () => ({}),
    },
    {
      name: 'unknown journey status',
      create: () => ({
        ...createValidResponse(),
        status: 'unknown',
      }),
    },
    {
      name: 'unsupported country',
      create: () => ({
        ...createValidResponse(),
        countryCode: 'FR',
      }),
    },
    {
      name: 'missing planned route',
      create: () => ({
        ...createValidResponse(),
        plannedRoute: null,
      }),
    },
    {
      name: 'invalid original route',
      create: () => ({
        ...createValidResponse(),
        originalRoute: {},
      }),
    },
    {
      name: 'negative route distance',
      create: () => {
        const response = createValidResponse();

        return {
          ...response,
          originalRoute: {
            ...response.originalRoute,
            distanceKm: -1,
          },
        };
      },
    },
    {
      name: 'invalid road geometry',
      create: () => {
        const response = createValidResponse();

        return {
          ...response,
          originalRoute: {
            ...response.originalRoute,
            geometry: {
              type: 'LineString',
              coordinates: [],
            },
          },
        };
      },
    },
    {
      name: 'non-array charging stops',
      create: () => ({
        ...createValidResponse(),
        chargingStops: null,
      }),
    },
    {
      name: 'non-array timeline',
      create: () => ({
        ...createValidResponse(),
        timeline: null,
      }),
    },
    {
      name: 'incorrect reservation disclaimer',
      create: () => ({
        ...createValidResponse(),
        simulatedReservations: false,
      }),
    },
    {
      name: 'incorrect live traffic claim',
      create: () => ({
        ...createValidResponse(),
        liveTrafficIncluded: true,
      }),
    },
    {
      name: 'incorrect live availability claim',
      create: () => ({
        ...createValidResponse(),
        liveChargerAvailabilityIncluded: true,
      }),
    },
    {
      name: 'invalid calculation timestamp',
      create: () => ({
        ...createValidResponse(),
        calculatedAt: 'invalid-date',
      }),
    },
    {
      name: 'invalid journey summary',
      create: () => ({
        ...createValidResponse(),
        summary: {},
      }),
    },
  ];

  it.each(invalidResponses)(
    'rejects $name',
    async ({ create }) => {
      vi.spyOn(apiClient, 'post')
        .mockResolvedValue(create());

      await expect(
        planJourney(createValidRequest()),
      ).rejects.toMatchObject({
        code: 'INVALID_JOURNEY_RESPONSE',
        status: 502,
      });
    },
  );

  it('accepts a partial journey response', async () => {
    const response = {
      ...createValidResponse(),
      status: 'partial',
    };

    vi.spyOn(apiClient, 'post')
      .mockResolvedValue(response);

    await expect(
      planJourney(createValidRequest()),
    ).resolves.toEqual(response);
  });

  it('accepts an infeasible journey without a planned route', async () => {
    const response = {
      ...createValidResponse(),

      status: 'infeasible',

      plannedRoute: null,

      summary: {
        destinationReachable: false,
        reserveMaintained: false,
      },
    };

    vi.spyOn(apiClient, 'post')
      .mockResolvedValue(response);

    await expect(
      planJourney(createValidRequest()),
    ).resolves.toEqual(response);
  });
});
