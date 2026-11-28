
import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  areValidCoordinates,
  calculateDistanceKm,
  isKnownTestStation,
  isSuspectedTestStation,
  hasValidAttribution,
  validateChargerImport,
} from './charger-quality.service.js';

import type {
  ChargerImportInput,
} from '../types/charger.types.js';

import type {
  ChargerAttribution,
  OpenChargeMapResult,
} from './open-charge-map.service.js';

function createCharger(
  overrides: Partial<ChargerImportInput> = {},
): ChargerImportInput {
  return {
    externalId: 100001,

    name: 'Example Charging Point',

    operator: 'Example Operator',

    address: 'Example Street',

    city: 'Leeds',

    postcode: 'LS1 1AA',

    countryCode: 'GB',

    latitude: 53.8008,

    longitude: -1.5491,

    numberOfPoints: 2,

    usageType: 'Public',

    usageCost: null,

    source: 'open_charge_map',

    connectors: [
      {
        connectorType: 'CCS (Type 2)',
        powerKw: 50,
        quantity: 2,
        currentType: 'DC',
      },
    ],

    ...overrides,
  };
}

function createAttribution(
  externalId = 100001,
  overrides: Partial<ChargerAttribution> = {},
): ChargerAttribution {
  return {
    externalId,

    providerId: 1,

    providerName: 'Open Charge Map Contributors',

    providerWebsite: 'https://openchargemap.org',

    license: 'CC BY 4.0',

    sourceUrl:
      `https://openchargemap.org/site/poi/details/${externalId}`,

    ...overrides,
  };
}

function createApiResult(
  chargers: ChargerImportInput[] = [
    createCharger(),
  ],
  attribution: ChargerAttribution[] =
    chargers.map(
      (charger) =>
        createAttribution(charger.externalId),
    ),
  skipped = 0,
): OpenChargeMapResult {
  return {
    countryCode: 'GB',

    chargers,

    attribution,

    received: chargers.length + skipped,

    accepted: chargers.length,

    skipped,

    fetchedAt: '2026-11-27T12:00:00.000Z',
  };
}

describe('areValidCoordinates', () => {
  it('accepts valid UK coordinates', () => {
    expect(
      areValidCoordinates(53.8008, -1.5491),
    ).toBe(true);
  });

  it('accepts geographic boundary coordinates', () => {
    expect(
      areValidCoordinates(90, 180),
    ).toBe(true);

    expect(
      areValidCoordinates(-90, -180),
    ).toBe(true);
  });

  it('accepts zero coordinates', () => {
    expect(
      areValidCoordinates(0, 0),
    ).toBe(true);
  });

  it('rejects invalid latitude', () => {
    expect(
      areValidCoordinates(91, 0),
    ).toBe(false);

    expect(
      areValidCoordinates(-91, 0),
    ).toBe(false);
  });

  it('rejects invalid longitude', () => {
    expect(
      areValidCoordinates(0, 181),
    ).toBe(false);

    expect(
      areValidCoordinates(0, -181),
    ).toBe(false);
  });

  it('rejects non-finite coordinates', () => {
    expect(
      areValidCoordinates(NaN, 0),
    ).toBe(false);

    expect(
      areValidCoordinates(0, Infinity),
    ).toBe(false);

    expect(
      areValidCoordinates(-Infinity, 0),
    ).toBe(false);
  });
});

describe('calculateDistanceKm', () => {
  it('returns zero for identical locations', () => {
    expect(
      calculateDistanceKm(
        53.8008,
        -1.5491,
        53.8008,
        -1.5491,
      ),
    ).toBe(0);
  });

  it('calculates distance between Leeds and London', () => {
    const distance = calculateDistanceKm(
      53.8008,
      -1.5491,
      51.5074,
      -0.1278,
    );

    expect(distance).toBeGreaterThan(265);

    expect(distance).toBeLessThan(280);
  });

  it('calculates distance between Leeds and Manchester', () => {
    const distance = calculateDistanceKm(
      53.8008,
      -1.5491,
      53.4808,
      -2.2426,
    );

    expect(distance).toBeGreaterThan(55);

    expect(distance).toBeLessThan(65);
  });

  it('returns the same distance in both directions', () => {
    const forward = calculateDistanceKm(
      53.8008,
      -1.5491,
      51.5074,
      -0.1278,
    );

    const backward = calculateDistanceKm(
      51.5074,
      -0.1278,
      53.8008,
      -1.5491,
    );

    expect(forward).toBeCloseTo(backward, 8);
  });

  it('calculates one degree of latitude', () => {
    expect(
      calculateDistanceKm(0, 0, 1, 0),
    ).toBeCloseTo(111.195, 2);
  });

  it('handles locations across the antimeridian', () => {
    const distance = calculateDistanceKm(
      0,
      179.9,
      0,
      -179.9,
    );

    expect(distance).toBeCloseTo(22.239, 2);
  });

  it('handles antipodal locations', () => {
    const distance = calculateDistanceKm(
      0,
      0,
      0,
      180,
    );

    expect(distance).toBeCloseTo(20015.114, 2);
  });

  it('rejects invalid coordinates', () => {
    expect(() =>
      calculateDistanceKm(
        91,
        0,
        53.8008,
        -1.5491,
      ),
    ).toThrow(RangeError);
  });
});

describe('isKnownTestStation', () => {
  it('rejects the known QA station', () => {
    expect(
      isKnownTestStation(510386),
    ).toBe(true);
  });

  it('does not reject an unrelated station ID', () => {
    expect(
      isKnownTestStation(100001),
    ).toBe(false);
  });
});

describe('isSuspectedTestStation', () => {
  it.each([
    'QA Test Station',
    'qa test station',
    'QA-Test-Station',
    'Test Station',
    'Dummy Station',
    'Fake Station',
    'Sample Station',
    '  QA Test Station  ',
  ])('identifies suspicious name: %s', (name) => {
    expect(
      isSuspectedTestStation(name),
    ).toBe(true);
  });

  it.each([
    'Lidl Bangor',
    'University of Leeds',
    'Q-Park Leeds Albion Street',
    'Test Valley Charging Hub',
    'Testwood Services',
    'Manchester Charging Station',
  ])('accepts ordinary name: %s', (name) => {
    expect(
      isSuspectedTestStation(name),
    ).toBe(false);
  });
});

describe('hasValidAttribution', () => {
  it('accepts complete attribution', () => {
    expect(
      hasValidAttribution(
        createAttribution(),
      ),
    ).toBe(true);
  });

  it('rejects missing attribution', () => {
    expect(
      hasValidAttribution(undefined),
    ).toBe(false);
  });

  it('rejects missing provider name', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          providerName: null,
        }),
      ),
    ).toBe(false);
  });

  it('rejects missing licence', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          license: null,
        }),
      ),
    ).toBe(false);
  });

  it('rejects whitespace-only licence', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          license: '   ',
        }),
      ),
    ).toBe(false);
  });

  it('rejects an invalid source URL', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          sourceUrl: 'invalid-url',
        }),
      ),
    ).toBe(false);
  });

  it('rejects an unrelated source domain', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          sourceUrl:
            'https://example.com/site/poi/details/100001',
        }),
      ),
    ).toBe(false);
  });

  it('rejects an insecure source URL', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          sourceUrl:
            'http://openchargemap.org/site/poi/details/100001',
        }),
      ),
    ).toBe(false);
  });

  it('rejects a mismatched station ID in the source URL', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          sourceUrl:
            'https://openchargemap.org/site/poi/details/999999',
        }),
      ),
    ).toBe(false);
  });

  it('accepts missing optional provider website', () => {
    expect(
      hasValidAttribution(
        createAttribution(100001, {
          providerWebsite: null,
        }),
      ),
    ).toBe(true);
  });
});

describe('validateChargerImport', () => {
  it('accepts a valid charging station', () => {
    const result = validateChargerImport(
      createApiResult(),
    );

    expect(result.received).toBe(1);

    expect(result.accepted).toBe(1);

    expect(result.rejected).toBe(0);

    expect(result.chargers).toHaveLength(1);
  });

  it('rejects the known test station', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          externalId: 510386,
        }),
      ]),
    );

    expect(result.accepted).toBe(0);

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('KNOWN_TEST_RECORD');
  });

  it('rejects suspicious station names', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          name: 'Dummy Station',
        }),
      ]),
    );

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('SUSPECTED_TEST_RECORD');
  });

  it('rejects invalid station coordinates', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          latitude: 100,
        }),
      ]),
    );

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('INVALID_COORDINATES');
  });

  it('rejects stations from a different country', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          countryCode: 'FR',
        }),
      ]),
      {
        countryCode: 'GB',
      },
    );

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('COUNTRY_MISMATCH');
  });

  it('normalises the requested country code', () => {
    const result = validateChargerImport(
      createApiResult(),
      {
        countryCode: ' gb ',
      },
    );

    expect(result.accepted).toBe(1);
  });

  it('accepts stations within the search radius', () => {
    const result = validateChargerImport(
      createApiResult(),
      {
        latitude: 53.8008,
        longitude: -1.5491,
        radiusKm: 20,
      },
    );

    expect(result.accepted).toBe(1);

    expect(
      result.chargers[0]?.distanceKm,
    ).toBe(0);
  });

  it('rejects stations outside the search radius', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          latitude: 51.5074,
          longitude: -0.1278,
        }),
      ]),
      {
        latitude: 53.8008,
        longitude: -1.5491,
        radiusKm: 20,
      },
    );

    expect(result.rejected).toBe(1);

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('OUTSIDE_SEARCH_RADIUS');

    expect(
      result.rejectedChargers[0]?.distanceKm,
    ).toBeGreaterThan(20);
  });

  it('accepts a station within the 50 metre tolerance', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          latitude: 0.1801,
          longitude: 0,
        }),
      ]),
      {
        latitude: 0,
        longitude: 0,
        radiusKm: 20,
      },
    );

    expect(result.accepted).toBe(1);
  });

  it('rejects a station beyond the radius tolerance', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          latitude: 0.181,
          longitude: 0,
        }),
      ]),
      {
        latitude: 0,
        longitude: 0,
        radiusKm: 20,
      },
    );

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('OUTSIDE_SEARCH_RADIUS');
  });

  it('returns null distance without search coordinates', () => {
    const result = validateChargerImport(
      createApiResult(),
    );

    expect(
      result.chargers[0]?.distanceKm,
    ).toBeNull();
  });

  it('rejects stations without attribution', () => {
    const result = validateChargerImport(
      createApiResult(
        [createCharger()],
        [],
      ),
    );

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('MISSING_ATTRIBUTION');
  });

  it('rejects attribution with missing licence information', () => {
    const result = validateChargerImport(
      createApiResult(
        [createCharger()],
        [
          createAttribution(100001, {
            license: null,
          }),
        ],
      ),
    );

    expect(
      result.rejectedChargers[0]?.reason,
    ).toBe('MISSING_ATTRIBUTION');
  });

  it('accepts unknown charging costs', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          usageCost: null,
        }),
      ]),
    );

    expect(result.accepted).toBe(1);
  });

  it('accepts unknown operators', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          operator: null,
        }),
      ]),
    );

    expect(result.accepted).toBe(1);
  });

  it('accepts stations without connector information', () => {
    const result = validateChargerImport(
      createApiResult([
        createCharger({
          connectors: [],
        }),
      ]),
    );

    expect(result.accepted).toBe(1);

    expect(
      result.chargers[0]?.charger.connectors,
    ).toHaveLength(0);
  });

  it('preserves identically described connectors', () => {
    const connector = {
      connectorType: 'Type 2',
      powerKw: 7,
      quantity: null,
      currentType: 'AC',
    };

    const result = validateChargerImport(
      createApiResult([
        createCharger({
          connectors: [
            connector,
            { ...connector },
          ],
        }),
      ]),
    );

    expect(
      result.chargers[0]?.charger.connectors,
    ).toHaveLength(2);
  });

  it('preserves original station attribution', () => {
    const attribution = createAttribution(
      100001,
      {
        providerId: 18,

        providerName:
          'UK National Charge Point Registry',

        license:
          'Open Government Licence v2.0',
      },
    );

    const result = validateChargerImport(
      createApiResult(
        [createCharger()],
        [attribution],
      ),
    );

    expect(
      result.chargers[0]?.attribution,
    ).toEqual(attribution);
  });

  it('reports records skipped by the API parser', () => {
    const result = validateChargerImport(
      createApiResult(
        [createCharger()],
        undefined,
        2,
      ),
    );

    expect(result.received).toBe(3);

    expect(result.accepted).toBe(1);

    expect(result.skippedByApiParser).toBe(2);
  });

  it('reports mixed accepted and rejected records', () => {
    const result = validateChargerImport(
      createApiResult(
        [
          createCharger(),
          createCharger({
            externalId: 510386,
          }),
          createCharger({
            externalId: 100003,
            countryCode: 'DE',
          }),
        ],
        undefined,
        2,
      ),
    );

    expect(result.received).toBe(5);

    expect(result.accepted).toBe(1);

    expect(result.rejected).toBe(2);

    expect(result.skippedByApiParser).toBe(2);

    expect(
      result.rejectedChargers.map(
        (charger) => charger.reason,
      ),
    ).toEqual([
      'KNOWN_TEST_RECORD',
      'COUNTRY_MISMATCH',
    ]);
  });

  it('handles an empty API response', () => {
    const result = validateChargerImport(
      createApiResult([], []),
    );

    expect(result.received).toBe(0);

    expect(result.accepted).toBe(0);

    expect(result.rejected).toBe(0);

    expect(result.chargers).toEqual([]);

    expect(result.rejectedChargers).toEqual([]);
  });

  it('returns a valid quality check timestamp', () => {
    const result = validateChargerImport(
      createApiResult(),
    );

    expect(
      Number.isNaN(
        Date.parse(result.checkedAt),
      ),
    ).toBe(false);
  });
});
