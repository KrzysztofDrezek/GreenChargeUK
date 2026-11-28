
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
  searchChargers,
  findChargerById,
  getConnectorOptions,
  getOperatorOptions,
  getAccessOptions,
  findRoutingCandidates,
  countChargers,
} from '../repositories/charger.repository.js';

import {
  classifyChargerAccess,
} from '../services/charger-access.service.js';

import type {
  ChargerDetails,
  ChargerSearchItem,
} from '../repositories/charger.repository.js';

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

const CHARGER_ID =
  '37f965c9-c2f7-4e80-b135-6c233fa03cee';

const CONNECTOR_ID =
  'ea83838d-2b64-446b-bf0a-ec389cb6056f';

const UNKNOWN_ID =
  '11111111-1111-4111-8111-111111111111';

const BASE_URL = '/api/chargers';

const charger: ChargerDetails = {
  id: CHARGER_ID,
  externalId: 100001,
  name: 'Example Charging Station',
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

  lastSyncedAt: '2026-11-27T12:00:00.000Z',

  createdAt: '2026-11-27T12:00:00.000Z',

  connectors: [
    {
      id: CONNECTOR_ID,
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

const searchItem: ChargerSearchItem = {
  ...charger,
  distanceKm: null,
};

const nearbyItem: ChargerSearchItem = {
  ...charger,
  distanceKm: 2.5,
};

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(searchChargers).mockResolvedValue({
    chargers: [searchItem],
    total: 1,
    limit: 20,
    offset: 0,
  });

  vi.mocked(findChargerById).mockResolvedValue(
    charger,
  );

  vi.mocked(countChargers).mockResolvedValue(
    2399,
  );

  vi.mocked(getConnectorOptions).mockResolvedValue([
    {
      connectorType: 'CCS (Type 2)',
      stationCount: 500,
      maximumPowerKw: 350,
    },
  ]);

  vi.mocked(getOperatorOptions).mockResolvedValue([
    {
      operator: 'Example Operator',
      stationCount: 100,
    },
  ]);

  vi.mocked(getAccessOptions).mockResolvedValue([
    {
      category: 'public',
      stationCount: 1112,
    },
    {
      category: 'membership',
      stationCount: 1020,
    },
    {
      category: 'prior_notice',
      stationCount: 17,
    },
    {
      category: 'restricted',
      stationCount: 234,
    },
    {
      category: 'unknown',
      stationCount: 16,
    },
  ]);

  vi.mocked(findRoutingCandidates).mockResolvedValue([
    nearbyItem,
  ]);
});

// ============================================
// GET /api/chargers
// ============================================

describe('GET /api/chargers', () => {
  it('returns the standard success response', async () => {
    const response = await request(app)
      .get(BASE_URL);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      data: {
        chargers: [searchItem],
        total: 1,
        limit: 20,
        offset: 0,
      },
    });
  });

  it('uses default search parameters', async () => {
    await request(app).get(BASE_URL);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        countryCode: 'GB',
        limit: 20,
        offset: 0,
      }),
    );
  });

  it('converts pagination parameters to numbers', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({
        limit: '10',
        offset: '20',
      });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 10,
        offset: 20,
      }),
    );
  });

  it('passes text search and filters', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({
        search: 'Leeds',
        city: 'Leeds',
        operator: 'Example Operator',
        connectorType: 'CCS (Type 2)',
        minPowerKw: '150',
      });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        search: 'Leeds',
        city: 'Leeds',
        operator: 'Example Operator',
        connectorType: 'CCS (Type 2)',
        minPowerKw: 150,
      }),
    );
  });

  it('normalises country codes', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({
        countryCode: ' gb ',
      });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        countryCode: 'GB',
      }),
    );
  });

  it('accepts country codes for future expansion', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({
        countryCode: 'PL',
      });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        countryCode: 'PL',
      }),
    );
  });

  it('converts geographic parameters to numbers', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({
        latitude: '53.8008',
        longitude: '-1.5491',
        radiusKm: '20',
      });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        latitude: 53.8008,
        longitude: -1.5491,
        radiusKm: 20,
      }),
    );
  });

  it('returns an empty array when no stations match', async () => {
    vi.mocked(searchChargers).mockResolvedValueOnce({
      chargers: [],
      total: 0,
      limit: 20,
      offset: 0,
    });

    const response = await request(app)
      .get(BASE_URL)
      .query({
        search: 'No matching station',
      });

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      data: {
        chargers: [],
        total: 0,
        limit: 20,
        offset: 0,
      },
    });
  });

  it.each([
    'limit=0',
    'limit=101',
    'limit=-1',
    'limit=1.5',
    'limit=abc',
    'limit=',
    'limit=0x10',
    'offset=-1',
    'offset=1.5',
    'countryCode=GBR',
    'countryCode=1A',
    'minPowerKw=0',
    'minPowerKw=-50',
    'minPowerKw=10001',
    'latitude=91&longitude=0',
    'latitude=0&longitude=181',
    'latitude=53.8',
    'longitude=-1.5',
    'radiusKm=20',
    'latitude=53.8&longitude=-1.5&radiusKm=501',
    'latitude=53.8&longitude=-1.5&radiusKm=0',
    'search=',
    'limit=3&limit=5',
    'utm_source=chatgpt.com',
    'unsupported=true',
  ])('rejects invalid query: %s', async (query) => {
    const response = await request(app)
      .get(`${BASE_URL}?${query}`);

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'INVALID_CHARGER_QUERY',
    );

    expect(
      response.body.error.details.length,
    ).toBeGreaterThan(0);

    expect(searchChargers).not.toHaveBeenCalled();
  });

  it('returns 503 when the database is unavailable', async () => {
    vi.mocked(searchChargers).mockRejectedValueOnce(
      new Error('Database connection failed'),
    );

    const response = await request(app)
      .get(BASE_URL);

    expect(response.status).toBe(503);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'CHARGER_DATABASE_ERROR',
    );

    expect(response.text).not.toContain(
      'Database connection failed',
    );
  });

  it('includes access classification in search results', async () => {
    const response = await request(app)
      .get(BASE_URL);

    expect(response.status).toBe(200);

    expect(
      response.body.data.chargers[0].access,
    ).toEqual(
      classifyChargerAccess('Public'),
    );
  });

  it('does not hide restricted stations by default', async () => {
    const restrictedStation: ChargerSearchItem = {
      ...searchItem,
      usageType: 'Private - Restricted Access',
      access: classifyChargerAccess(
        'Private - Restricted Access',
      ),
    };

    vi.mocked(searchChargers).mockResolvedValueOnce({
      chargers: [restrictedStation],
      total: 1,
      limit: 20,
      offset: 0,
    });

    const response = await request(app)
      .get(BASE_URL);

    expect(response.status).toBe(200);

    expect(
      response.body.data.chargers[0].access.category,
    ).toBe('restricted');

    expect(
      response.body.data.chargers[0].access.bookingEligibility,
    ).toBe('confirmation_required');

    expect(searchChargers).toHaveBeenCalledWith(
      expect.not.objectContaining({
        accessCategories: expect.anything(),
      }),
    );
  });
});

// ============================================
// GET /api/chargers/filters
// ============================================

describe('GET /api/chargers/filters', () => {
  it('returns available connector, operator and access filters', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/filters`);

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.data).toEqual({
      countryCode: 'GB',
      stationCount: 2399,

      connectorTypes: [
        {
          connectorType: 'CCS (Type 2)',
          stationCount: 500,
          maximumPowerKw: 350,
        },
      ],

      operators: [
        {
          operator: 'Example Operator',
          stationCount: 100,
        },
      ],

      accessCategories: [
        {
          category: 'public',
          stationCount: 1112,
        },
        {
          category: 'membership',
          stationCount: 1020,
        },
        {
          category: 'prior_notice',
          stationCount: 17,
        },
        {
          category: 'restricted',
          stationCount: 234,
        },
        {
          category: 'unknown',
          stationCount: 16,
        },
      ],
    });
  });

  it('passes the requested country to the repository', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/filters`)
      .query({
        countryCode: 'de',
      });

    expect(response.status).toBe(200);

    expect(countChargers)
      .toHaveBeenCalledWith('DE');

    expect(getConnectorOptions)
      .toHaveBeenCalledWith('DE');

    expect(getOperatorOptions)
      .toHaveBeenCalledWith('DE');

    expect(getAccessOptions)
      .toHaveBeenCalledWith('DE');
  });

  it('rejects an invalid country code', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/filters`)
      .query({
        countryCode: 'GBR',
      });

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'INVALID_COUNTRY_CODE',
    );

    expect(countChargers)
      .not.toHaveBeenCalled();
  });

  it('rejects unsupported filter parameters', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/filters`)
      .query({
        limit: 10,
      });

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'INVALID_CHARGER_QUERY',
    );
  });

  it('returns 503 when filter retrieval fails', async () => {
    vi.mocked(getConnectorOptions)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .get(`${BASE_URL}/filters`);

    expect(response.status).toBe(503);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'CHARGER_DATABASE_ERROR',
    );
  });

  it('does not interpret filters as a charger ID', async () => {
    await request(app)
      .get(`${BASE_URL}/filters`);

    expect(findChargerById)
      .not.toHaveBeenCalled();
  });
});

// ============================================
// GET /api/chargers/nearby
// ============================================

describe('GET /api/chargers/nearby', () => {
  it('returns nearby charging station candidates', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
      });

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,

      data: {
        countryCode: 'GB',

        origin: {
          latitude: 53.8008,
          longitude: -1.5491,
        },

        radiusKm: 50,
        candidateLimit: 20,
        candidateCount: 1,
        distanceType: 'straight_line',
        chargers: [nearbyItem],
      },
    });
  });

  it('uses default routing candidate parameters', async () => {
    await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
      });

    expect(findRoutingCandidates)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          countryCode: 'GB',
          radiusKm: 50,
          limit: 20,
        }),
      );
  });

  it('accepts custom candidate limits and filters', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
        radiusKm: 25,
        limit: 40,
        minPowerKw: 150,
        connectorType: 'CCS (Type 2)',
      });

    expect(response.status).toBe(200);

    expect(findRoutingCandidates)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          radiusKm: 25,
          limit: 40,
          minPowerKw: 150,
          connectorType: 'CCS (Type 2)',
        }),
      );
  });

  it('disables caching of geographic results', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
      });

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });

  it('disables caching of geographic validation errors', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/nearby`);

    expect(response.status).toBe(400);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });

  it.each([
    '',
    'latitude=53.8',
    'longitude=-1.5',
    'latitude=91&longitude=0',
    'latitude=0&longitude=181',
    'latitude=53.8&longitude=-1.5&limit=51',
    'latitude=53.8&longitude=-1.5&limit=0',
    'latitude=53.8&longitude=-1.5&radiusKm=0',
    'latitude=53.8&longitude=-1.5&radiusKm=501',
    'latitude=53.8&longitude=-1.5&offset=10',
  ])('rejects invalid routing query: %s', async (query) => {
    const response = await request(app)
      .get(`${BASE_URL}/nearby?${query}`);

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'INVALID_ROUTING_QUERY',
    );

    expect(findRoutingCandidates)
      .not.toHaveBeenCalled();
  });

  it('handles an empty candidate list', async () => {
    vi.mocked(findRoutingCandidates)
      .mockResolvedValueOnce([]);

    const response = await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
      });

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.data.candidateCount)
      .toBe(0);

    expect(response.body.data.chargers)
      .toEqual([]);
  });

  it('returns 503 when candidate retrieval fails', async () => {
    vi.mocked(findRoutingCandidates)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
      });

    expect(response.status).toBe(503);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'CHARGER_DATABASE_ERROR',
    );
  });

  it('does not interpret nearby as a charger ID', async () => {
    await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
      });

    expect(findChargerById)
      .not.toHaveBeenCalled();
  });
});

// ============================================
// GET /api/chargers/:id
// ============================================

describe('GET /api/chargers/:id', () => {
  it('returns individual charging station details', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${CHARGER_ID}`);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      data: charger,
    });

    expect(findChargerById)
      .toHaveBeenCalledWith(CHARGER_ID);
  });

  it('includes connector information', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${CHARGER_ID}`);

    expect(response.body.data.connectors)
      .toEqual(charger.connectors);
  });

  it('includes original data attribution', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${CHARGER_ID}`);

    expect(response.body.data.attribution)
      .toEqual(charger.attribution);
  });

  it('rejects invalid charger identifiers', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/invalid-id`);

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'INVALID_CHARGER_ID',
    );

    expect(findChargerById)
      .not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown station', async () => {
    vi.mocked(findChargerById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .get(`${BASE_URL}/${UNKNOWN_ID}`);

    expect(response.status).toBe(404);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'CHARGER_NOT_FOUND',
    );
  });

  it('returns 503 when station retrieval fails', async () => {
    vi.mocked(findChargerById)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .get(`${BASE_URL}/${CHARGER_ID}`);

    expect(response.status).toBe(503);

    expect(response.body.success).toBe(false);

    expect(response.body.error.code).toBe(
      'CHARGER_DATABASE_ERROR',
    );
  });

  it('includes access classification in station details', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${CHARGER_ID}`);

    expect(response.status).toBe(200);

    expect(response.body.data.access)
      .toEqual(
        classifyChargerAccess('Public'),
      );
  });
});

// ============================================
// READ-ONLY CATALOGUE
// ============================================

describe('Charger catalogue security', () => {
  it.each([
    'post',
    'patch',
    'delete',
  ] as const)(
    'does not expose the %s catalogue operation',
    async (method) => {
      const response = await request(app)[method](BASE_URL);

      expect(response.status).toBe(404);

      expect(response.body.success).toBe(false);

      expect(response.body.error.code).toBe(
        'ROUTE_NOT_FOUND',
      );
    },
  );
});

// ============================================
// EXTENDED CHARGER FILTERS
// ============================================

describe('Extended charger filters', () => {
  it('accepts multiple operators', async () => {
    const response = await request(app).get(
      `${BASE_URL}?operators=BP%20Pulse&operators=ChargePoint`,
    );

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        operators: ['BP Pulse', 'ChargePoint'],
      }),
    );
  });

  it('accepts a single operator as an array', async () => {
    const response = await request(app).get(
      `${BASE_URL}?operators=ChargePoint`,
    );

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        operators: ['ChargePoint'],
      }),
    );
  });

  it('removes duplicate operators', async () => {
    const response = await request(app).get(
      `${BASE_URL}?operators=ChargePoint&operators=chargepoint`,
    );

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        operators: ['ChargePoint'],
      }),
    );
  });

  it('accepts multiple access categories', async () => {
    const response = await request(app).get(
      `${BASE_URL}?accessCategories=public&accessCategories=membership`,
    );

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        accessCategories: ['public', 'membership'],
      }),
    );
  });

  it('accepts an empty operator selection', async () => {
    const response = await request(app).get(
      `${BASE_URL}?operators=`,
    );

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        operators: [],
      }),
    );
  });

  it('accepts an empty access category selection', async () => {
    const response = await request(app).get(
      `${BASE_URL}?accessCategories=`,
    );

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        accessCategories: [],
      }),
    );
  });

  it('accepts combined operator and access filters', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({
        operators: 'ChargePoint',
        accessCategories: 'public',
        minPowerKw: 150,
        sortBy: 'power',
        sortDirection: 'desc',
      });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        operators: ['ChargePoint'],
        accessCategories: ['public'],
        minPowerKw: 150,
        sortBy: 'power',
        sortDirection: 'desc',
      }),
    );
  });

  it.each([
    'accessCategories=invalid',
    'accessCategories=private',
    'sortBy=invalid',
    'sortDirection=invalid',
    'sortBy=distance',
    'operator=BP&operators=ChargePoint',
    'operators=BP&operators=',
  ])('rejects invalid extended query: %s', async (query) => {
    const response = await request(app).get(
      `${BASE_URL}?${query}`,
    );

    expect(response.status).toBe(400);

    expect(response.body.error.code).toBe(
      'INVALID_CHARGER_QUERY',
    );

    expect(searchChargers)
      .not.toHaveBeenCalled();
  });

  it.each([
    'name',
    'operator',
    'power',
  ])('accepts sorting by %s', async (sortBy) => {
    const response = await request(app)
      .get(BASE_URL)
      .query({ sortBy });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        sortBy,
      }),
    );
  });

  it('accepts distance sorting with coordinates', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({
        sortBy: 'distance',
        latitude: 53.8008,
        longitude: -1.5491,
      });

    expect(response.status).toBe(200);

    expect(searchChargers).toHaveBeenCalledWith(
      expect.objectContaining({
        sortBy: 'distance',
        latitude: 53.8008,
        longitude: -1.5491,
      }),
    );
  });

  it('passes extended filters to routing candidates', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
        operators: 'ChargePoint',
        accessCategories: 'membership',
      });

    expect(response.status).toBe(200);

    expect(findRoutingCandidates)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          operators: ['ChargePoint'],
          accessCategories: ['membership'],
        }),
      );
  });

  it('rejects invalid routing access categories', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/nearby`)
      .query({
        latitude: 53.8008,
        longitude: -1.5491,
        accessCategories: 'invalid',
      });

    expect(response.status).toBe(400);

    expect(response.body.error.code).toBe(
      'INVALID_ROUTING_QUERY',
    );

    expect(findRoutingCandidates)
      .not.toHaveBeenCalled();
  });

  it('retrieves access counts for the selected country', async () => {
    await request(app)
      .get(`${BASE_URL}/filters`)
      .query({
        countryCode: 'PL',
      });

    expect(getAccessOptions)
      .toHaveBeenCalledWith('PL');
  });

  it('returns zero counts for missing access categories', async () => {
    vi.mocked(getAccessOptions)
      .mockResolvedValueOnce([]);

    const response = await request(app)
      .get(`${BASE_URL}/filters`);

    expect(response.status).toBe(200);

    expect(response.body.data.accessCategories)
      .toEqual([
        {
          category: 'public',
          stationCount: 0,
        },
        {
          category: 'membership',
          stationCount: 0,
        },
        {
          category: 'prior_notice',
          stationCount: 0,
        },
        {
          category: 'restricted',
          stationCount: 0,
        },
        {
          category: 'unknown',
          stationCount: 0,
        },
      ]);
  });

  it('handles failure to retrieve access counts', async () => {
    vi.mocked(getAccessOptions)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .get(`${BASE_URL}/filters`);

    expect(response.status).toBe(503);

    expect(response.body.error.code).toBe(
      'CHARGER_DATABASE_ERROR',
    );
  });
});
