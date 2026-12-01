
import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  calculateGeographicalDistance,
  projectLocationOntoRoute,
  normaliseConnectorType,
  getCompatibleConnectors,
  isChargerAccessAllowed,
  findJourneyChargerCandidates,
} from './journey-corridor.service.js';

import type {
  JourneyCorridorCharger,
} from './journey-corridor.service.js';

import type {
  JourneyRoadRoute,
  JourneyVehicle,
  JourneyPreferences,
  JourneyRouteCoordinate,
} from '../types/journey.types.js';

import {
  JOURNEY_LIMITS,
} from '../types/journey.types.js';

// ============================================
// TEST FIXTURES
// ============================================

const DEFAULT_VEHICLE: JourneyVehicle = {
  batteryCapacityKwh: 60,
  estimatedRangeKm: 400,
  startingSocPercentage: 80,
  minimumSocPercentage: 15,
  targetSocPercentage: 80,
  maximumChargingPowerKw: 150,
  connectorTypes: ['CCS(Type 2)'],
  chargingEfficiencyPercentage: 90,
};

const DEFAULT_PREFERENCES: JourneyPreferences = {
  optimisation: 'balanced',
  corridorRadiusKm: 10,
  minimumChargingPowerKw: 50,
  preferredOperators: [],
};

function createVehicle(
  overrides: Partial<JourneyVehicle> = {},
): JourneyVehicle {
  return {
    ...DEFAULT_VEHICLE,
    ...overrides,
  };
}

function createPreferences(
  overrides: Partial<JourneyPreferences> = {},
): JourneyPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    ...overrides,
  };
}

function createRoute(
  coordinates: JourneyRouteCoordinate[] = [
    [-1.5, 51],
    [-1.5, 52],
    [-1.5, 53],
    [-1.5, 54],
  ],
  distanceKm = 333.6,
): JourneyRoadRoute {
  return {
    provider: 'osrm',

    distanceMeters: distanceKm * 1000,
    distanceKm,

    durationSeconds: distanceKm * 40,
    durationMinutes: distanceKm * 40 / 60,

    geometry: {
      type: 'LineString',
      coordinates,
    },

    legs: [],

    liveTrafficIncluded: false,
  };
}

function createCharger(
  overrides: Partial<JourneyCorridorCharger> = {},
): JourneyCorridorCharger {
  const id = overrides.id ?? 'charger-001';

  return {
    id,
    externalId: 1001,

    name: 'Test Charging Station',
    operator: 'Test Operator',

    address: 'Test Road',
    city: 'Test City',
    postcode: null,

    countryCode: 'GB',

    latitude: 52,
    longitude: -1.5,

    numberOfPoints: 2,

    usageType: 'Public',
    usageCost: null,

    source: 'open_charge_map',

    createdAt: '2026-01-01T00:00:00Z',
    lastSyncedAt: '2026-01-01T00:00:00Z',

    access: {
      category: 'public',
    },

    connectors: [
      {
        id: `${id}-connector-001`,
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
// GEOGRAPHICAL DISTANCE
// ============================================

describe('Journey geographical distance', () => {
  it('returns zero for identical coordinates', () => {
    const point = {
      latitude: 53.8,
      longitude: -1.5,
    };

    expect(
      calculateGeographicalDistance(point, point),
    ).toBeCloseTo(0);
  });

  it('calculates distance between latitude degrees', () => {
    const result = calculateGeographicalDistance(
      {
        latitude: 51,
        longitude: -1.5,
      },
      {
        latitude: 52,
        longitude: -1.5,
      },
    );

    expect(result).toBeCloseTo(111.195, 2);
  });

  it('returns symmetrical distances', () => {
    const first = {
      latitude: 51.5,
      longitude: -0.12,
    };

    const second = {
      latitude: 53.8,
      longitude: -1.55,
    };

    expect(
      calculateGeographicalDistance(first, second),
    ).toBeCloseTo(
      calculateGeographicalDistance(second, first),
      8,
    );
  });

  it('accounts for longitude convergence', () => {
    const result = calculateGeographicalDistance(
      {
        latitude: 53,
        longitude: -1,
      },
      {
        latitude: 53,
        longitude: 0,
      },
    );

    expect(result).toBeGreaterThan(66);
    expect(result).toBeLessThan(68);
  });
});

// ============================================
// ROUTE PROJECTION
// ============================================

describe('Journey route projection', () => {
  const route = createRoute();

  it('projects a location directly on the route', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 52,
        longitude: -1.5,
      },
      route,
      10,
    );

    expect(result).not.toBeNull();

    expect(
      result?.distanceFromRouteKm,
    ).toBeCloseTo(0);

    expect(
      result?.distanceAlongRouteKm,
    ).toBeCloseTo(111.2, 1);
  });

  it('projects a location beside the route', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 52.5,
        longitude: -1.45,
      },
      route,
      10,
    );

    expect(result).not.toBeNull();

    expect(
      result?.distanceFromRouteKm,
    ).toBeGreaterThan(3);

    expect(
      result?.distanceFromRouteKm,
    ).toBeLessThan(4);

    expect(
      result?.distanceAlongRouteKm,
    ).toBeCloseTo(166.8, 0);
  });

  it('rejects locations outside the corridor', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 52,
        longitude: -0.5,
      },
      route,
      10,
    );

    expect(result).toBeNull();
  });

  it('projects the journey origin', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 51,
        longitude: -1.5,
      },
      route,
      10,
    );

    expect(
      result?.distanceAlongRouteKm,
    ).toBeCloseTo(0);
  });

  it('projects the journey destination', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 54,
        longitude: -1.5,
      },
      route,
      10,
    );

    expect(
      result?.distanceAlongRouteKm,
    ).toBeCloseTo(route.distanceKm);
  });

  it('scales geometric distance to road distance', () => {
    const customRoute = createRoute(
      [
        [-1.5, 51],
        [-1.5, 52],
      ],
      150,
    );

    const result = projectLocationOntoRoute(
      {
        latitude: 51.5,
        longitude: -1.5,
      },
      customRoute,
      10,
    );

    expect(
      result?.distanceAlongRouteKm,
    ).toBeCloseTo(75, 2);
  });

  it('handles repeated geometry coordinates', () => {
    const customRoute = createRoute([
      [-1.5, 51],
      [-1.5, 51],
      [-1.5, 52],
      [-1.5, 53],
      [-1.5, 54],
    ]);

    const result = projectLocationOntoRoute(
      {
        latitude: 52,
        longitude: -1.5,
      },
      customRoute,
    );

    expect(result).not.toBeNull();

    expect(
      result?.distanceAlongRouteKm,
    ).toBeCloseTo(111.2, 1);
  });

  it('returns null for empty route geometry', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 52,
        longitude: -1.5,
      },
      createRoute([], 0),
    );

    expect(result).toBeNull();
  });

  it('returns null for zero-length geometry', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 52,
        longitude: -1.5,
      },
      createRoute([
        [-1.5, 52],
        [-1.5, 52],
      ], 0),
    );

    expect(result).toBeNull();
  });

  it('rejects invalid location coordinates', () => {
    const result = projectLocationOntoRoute(
      {
        latitude: 100,
        longitude: -1.5,
      },
      route,
    );

    expect(result).toBeNull();
  });

  it('rejects negative projection radius', () => {
    expect(() =>
      projectLocationOntoRoute(
        {
          latitude: 52,
          longitude: -1.5,
        },
        route,
        -1,
      ),
    ).toThrow();
  });

  it('rejects invalid route distance', () => {
    expect(() =>
      projectLocationOntoRoute(
        {
          latitude: 52,
          longitude: -1.5,
        },
        createRoute(undefined, -10),
      ),
    ).toThrow();
  });
});

// ============================================
// CONNECTOR NORMALISATION
// ============================================

describe('Journey connector normalisation', () => {
  it.each([
    ['CCS', 'ccs2'],
    ['CCS(Type 2)', 'ccs2'],
    ['CCS Type 2', 'ccs2'],
    ['CCS2', 'ccs2'],
    ['Combo 2', 'ccs2'],
    ['CCS(Type 1)', 'ccs1'],
    ['Combo 1', 'ccs1'],
    ['Type 2', 'type2'],
    ['Type 2 (Socket Only)', 'type2'],
    ['Type 2 (Tethered Connector)', 'type2'],
    ['Type 2 Mennekes', 'type2'],
    ['Type 1 J1772', 'type1'],
    ['J1772', 'type1'],
    ['CHAdeMO', 'chademo'],
    ['  chademo  ', 'chademo'],
    ['Tesla NACS', 'nacs'],
    ['NACS', 'nacs'],
  ])(
    'normalises %s to %s',
    (input, expected) => {
      expect(
        normaliseConnectorType(input),
      ).toBe(expected);
    },
  );

  it('does not equate CCS1 with CCS2', () => {
    expect(
      normaliseConnectorType('CCS1'),
    ).not.toBe(
      normaliseConnectorType('CCS2'),
    );
  });

  it('does not equate CCS2 with Type 2 AC', () => {
    expect(
      normaliseConnectorType('CCS2'),
    ).not.toBe(
      normaliseConnectorType('Type 2'),
    );
  });

  it('preserves unknown normalised connector names', () => {
    expect(
      normaliseConnectorType('Custom Connector'),
    ).toBe('customconnector');
  });
});

// ============================================
// CONNECTOR COMPATIBILITY
// ============================================

describe('Journey connector compatibility', () => {
  it('accepts a compatible connector', () => {
    const result = getCompatibleConnectors(
      createCharger(),
      DEFAULT_VEHICLE,
    );

    expect(result).toHaveLength(1);

    expect(result[0]).toMatchObject({
      connectorType: 'CCS(Type 2)',
      stationPowerKw: 150,
      effectivePowerKw: 150,
    });
  });

  it('recognises connector aliases', () => {
    const result = getCompatibleConnectors(
      createCharger(),
      createVehicle({
        connectorTypes: ['CCS2'],
      }),
    );

    expect(result).toHaveLength(1);
  });

  it('rejects incompatible connectors', () => {
    const result = getCompatibleConnectors(
      createCharger(),
      createVehicle({
        connectorTypes: ['CHAdeMO'],
      }),
    );

    expect(result).toHaveLength(0);
  });

  it('respects vehicle charging power limits', () => {
    const result = getCompatibleConnectors(
      createCharger(),
      createVehicle({
        maximumChargingPowerKw: 100,
      }),
    );

    expect(
      result[0]?.stationPowerKw,
    ).toBe(150);

    expect(
      result[0]?.effectivePowerKw,
    ).toBe(100);
  });

  it('excludes connectors with unknown power', () => {
    const charger = createCharger({
      connectors: [
        {
          id: 'connector-unknown',
          chargerId: 'charger-001',
          connectorType: 'CCS2',
          powerKw: null,
          quantity: 1,
          currentType: 'DC',
        },
      ],
    });

    expect(
      getCompatibleConnectors(charger, DEFAULT_VEHICLE),
    ).toHaveLength(0);
  });

  it('excludes connectors with invalid power', () => {
    const charger = createCharger({
      connectors: [0, -10, Infinity, NaN].map(
        (powerKw, index) => ({
          id: `invalid-${index}`,
          chargerId: 'charger-001',
          connectorType: 'CCS2',
          powerKw,
          quantity: 1,
          currentType: 'DC',
        }),
      ),
    });

    expect(
      getCompatibleConnectors(charger, DEFAULT_VEHICLE),
    ).toHaveLength(0);
  });

  it('keeps the strongest connector of each type', () => {
    const charger = createCharger({
      connectors: [
        {
          id: 'connector-1',
          chargerId: 'charger-001',
          connectorType: 'CCS2',
          powerKw: 50,
          quantity: 1,
          currentType: 'DC',
        },
        {
          id: 'connector-2',
          chargerId: 'charger-001',
          connectorType: 'CCS(Type 2)',
          powerKw: 350,
          quantity: 1,
          currentType: 'DC',
        },
      ],
    });

    const result = getCompatibleConnectors(
      charger,
      DEFAULT_VEHICLE,
    );

    expect(result).toHaveLength(1);

    expect(
      result[0]?.stationPowerKw,
    ).toBe(350);

    expect(
      result[0]?.effectivePowerKw,
    ).toBe(150);
  });

  it('supports multiple compatible connector types', () => {
    const charger = createCharger({
      connectors: [
        {
          id: 'connector-1',
          chargerId: 'charger-001',
          connectorType: 'Type 2',
          powerKw: 22,
          quantity: 1,
          currentType: 'AC',
        },
        {
          id: 'connector-2',
          chargerId: 'charger-001',
          connectorType: 'CCS2',
          powerKw: 150,
          quantity: 1,
          currentType: 'DC',
        },
      ],
    });

    const result = getCompatibleConnectors(
      charger,
      createVehicle({
        connectorTypes: ['CCS2', 'Type 2'],
      }),
    );

    expect(result).toHaveLength(2);

    expect(
      result[0]?.effectivePowerKw,
    ).toBe(150);

    expect(
      result[1]?.effectivePowerKw,
    ).toBe(22);
  });
});

// ============================================
// ACCESS REQUIREMENTS
// ============================================

describe('Journey charger access', () => {
  it('allows public chargers by default', () => {
    expect(
      isChargerAccessAllowed(
        'public',
        DEFAULT_PREFERENCES,
      ),
    ).toBe(true);
  });

  it('excludes membership chargers by default', () => {
    expect(
      isChargerAccessAllowed(
        'membership',
        DEFAULT_PREFERENCES,
      ),
    ).toBe(false);
  });

  it('allows explicitly enabled membership chargers', () => {
    expect(
      isChargerAccessAllowed(
        'membership',
        createPreferences({
          allowMembershipChargers: true,
        }),
      ),
    ).toBe(true);
  });

  it('excludes prior arrangement chargers by default', () => {
    expect(
      isChargerAccessAllowed(
        'prior_notice',
        DEFAULT_PREFERENCES,
      ),
    ).toBe(false);
  });

  it('allows explicitly enabled prior arrangement chargers', () => {
    expect(
      isChargerAccessAllowed(
        'prior_notice',
        createPreferences({
          allowPriorArrangementChargers: true,
        }),
      ),
    ).toBe(true);
  });

  it('excludes restricted chargers by default', () => {
    expect(
      isChargerAccessAllowed(
        'restricted',
        DEFAULT_PREFERENCES,
      ),
    ).toBe(false);
  });

  it('allows restricted chargers only when explicitly enabled', () => {
    expect(
      isChargerAccessAllowed(
        'restricted',
        createPreferences({
          allowRestrictedChargers: true,
        }),
      ),
    ).toBe(true);
  });

  it('always excludes unknown access', () => {
    expect(
      isChargerAccessAllowed(
        'unknown',
        createPreferences({
          allowMembershipChargers: true,
          allowPriorArrangementChargers: true,
          allowRestrictedChargers: true,
        }),
      ),
    ).toBe(false);
  });
});

// ============================================
// JOURNEY CANDIDATES
// ============================================

describe('Journey charger candidates', () => {
  const route = createRoute();

  it('finds a compatible public charger', () => {
    const result = findJourneyChargerCandidates(
      route,
      [createCharger()],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(result).toHaveLength(1);

    expect(result[0]).toMatchObject({
      chargerId: 'charger-001',
      accessCategory: 'public',
      requiresAccessConfirmation: false,
      maximumCompatiblePowerKw: 150,
      estimatedDetourDistanceKm: null,
      estimatedDetourMinutes: null,
    });
  });

  it('excludes chargers outside the route corridor', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          longitude: 0,
        }),
      ],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(result).toHaveLength(0);
  });

  it('excludes chargers from unsupported countries', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          countryCode: 'FR',
        }),
      ],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(result).toHaveLength(0);
  });

  it('excludes chargers without access information', () => {
    const {
      access,
      ...charger
    } = createCharger();

    expect(access?.category).toBe('public');

    const result = findJourneyChargerCandidates(
      route,
      [charger],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(result).toHaveLength(0);
  });

  it('excludes incompatible chargers', () => {
    const result = findJourneyChargerCandidates(
      route,
      [createCharger()],
      createVehicle({
        connectorTypes: ['CHAdeMO'],
      }),
      DEFAULT_PREFERENCES,
    );

    expect(result).toHaveLength(0);
  });

  it('filters by effective charging power', () => {
    const result = findJourneyChargerCandidates(
      route,
      [createCharger()],
      createVehicle({
        maximumChargingPowerKw: 40,
      }),
      createPreferences({
        minimumChargingPowerKw: 50,
      }),
    );

    expect(result).toHaveLength(0);
  });

  it('accepts chargers exactly at the power threshold', () => {
    const result = findJourneyChargerCandidates(
      route,
      [createCharger()],
      createVehicle({
        maximumChargingPowerKw: 50,
      }),
      createPreferences({
        minimumChargingPowerKw: 50,
      }),
    );

    expect(result).toHaveLength(1);
  });

  it('requires confirmation for membership access', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          access: {
            category: 'membership',
          },
        }),
      ],
      DEFAULT_VEHICLE,
      createPreferences({
        allowMembershipChargers: true,
      }),
    );

    expect(result).toHaveLength(1);

    expect(
      result[0]?.requiresAccessConfirmation,
    ).toBe(true);
  });

  it('recognises preferred operators case-insensitively', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          operator: '  Test   Operator ',
        }),
      ],
      DEFAULT_VEHICLE,
      createPreferences({
        preferredOperators: ['test operator'],
      }),
    );

    expect(
      result[0]?.isPreferredOperator,
    ).toBe(true);
  });

  it('filters to preferred operators when requested', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          id: 'preferred',
          operator: 'Preferred Network',
        }),
        createCharger({
          id: 'other',
          operator: 'Other Network',
        }),
      ],
      DEFAULT_VEHICLE,
      createPreferences({
        preferredOperators: ['Preferred Network'],
        preferredOperatorsOnly: true,
      }),
    );

    expect(result).toHaveLength(1);

    expect(
      result[0]?.chargerId,
    ).toBe('preferred');
  });

  it('returns no candidates for empty preferred-only selection', () => {
    const result = findJourneyChargerCandidates(
      route,
      [createCharger()],
      DEFAULT_VEHICLE,
      createPreferences({
        preferredOperators: [],
        preferredOperatorsOnly: true,
      }),
    );

    expect(result).toHaveLength(0);
  });

  it('does not treat unknown operators as preferred', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          operator: null,
        }),
      ],
      DEFAULT_VEHICLE,
      createPreferences({
        preferredOperators: ['Test Operator'],
      }),
    );

    expect(
      result[0]?.isPreferredOperator,
    ).toBe(false);
  });

  it('removes duplicate charger identifiers', () => {
    const charger = createCharger();

    const result = findJourneyChargerCandidates(
      route,
      [charger, charger, charger],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(result).toHaveLength(1);
  });

  it('sorts candidates in journey order', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          id: 'third',
          latitude: 53.5,
        }),
        createCharger({
          id: 'first',
          latitude: 51.5,
        }),
        createCharger({
          id: 'second',
          latitude: 52.5,
        }),
      ],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(
      result.map((candidate) => candidate.chargerId),
    ).toEqual([
      'first',
      'second',
      'third',
    ]);
  });

  it('preserves reported charging cost without inventing prices', () => {
    const result = findJourneyChargerCandidates(
      route,
      [
        createCharger({
          usageCost: '£0.65/kWh',
        }),
      ],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(
      result[0]?.reportedChargingCost,
    ).toBe('£0.65/kWh');
  });

  it('returns no candidates for an empty catalogue', () => {
    expect(
      findJourneyChargerCandidates(
        route,
        [],
        DEFAULT_VEHICLE,
        DEFAULT_PREFERENCES,
      ),
    ).toEqual([]);
  });

  it('rejects invalid corridor radius', () => {
    expect(() =>
      findJourneyChargerCandidates(
        route,
        [],
        DEFAULT_VEHICLE,
        createPreferences({
          corridorRadiusKm: 100,
        }),
      ),
    ).toThrow();
  });

  it('rejects negative minimum charging power', () => {
    expect(() =>
      findJourneyChargerCandidates(
        route,
        [],
        DEFAULT_VEHICLE,
        createPreferences({
          minimumChargingPowerKw: -10,
        }),
      ),
    ).toThrow();
  });
});

// ============================================
// LARGE CATALOGUE AND ROUTE COVERAGE
// ============================================

describe('Journey candidate geographical coverage', () => {
  it('limits candidates while preserving route coverage', () => {
    const route = createRoute();

    const denseArea = Array.from(
      { length: 300 },
      (_, index) =>
        createCharger({
          id: `dense-${index}`,
          latitude: 51.5 + index * 0.00001,
        }),
    );

    const distantStations = [
      createCharger({
        id: 'middle',
        latitude: 52.5,
      }),
      createCharger({
        id: 'late',
        latitude: 53.8,
      }),
    ];

    const result = findJourneyChargerCandidates(
      route,
      [...denseArea, ...distantStations],
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(result).toHaveLength(
      JOURNEY_LIMITS.maximumCandidates,
    );

    const ids = result.map(
      (candidate) => candidate.chargerId,
    );

    expect(ids).toContain('middle');
    expect(ids).toContain('late');

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('produces deterministic candidate ordering', () => {
    const route = createRoute();

    const chargers = [
      createCharger({
        id: 'charger-c',
      }),
      createCharger({
        id: 'charger-a',
      }),
      createCharger({
        id: 'charger-b',
      }),
    ];

    const first = findJourneyChargerCandidates(
      route,
      chargers,
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    const second = findJourneyChargerCandidates(
      route,
      [...chargers].reverse(),
      DEFAULT_VEHICLE,
      DEFAULT_PREFERENCES,
    );

    expect(
      first.map((candidate) => candidate.chargerId),
    ).toEqual(
      second.map((candidate) => candidate.chargerId),
    );
  });
});
