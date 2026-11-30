
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  clearGeocodingCache,
  normaliseGeocodingQuery,
  normaliseUkPostcode,
  searchLocations,
} from './geocoding.service.js';

import type {
  GeocodingCountry,
} from '../types/geocoding.types.js';

// ============================================
// TEST FIXTURES
// ============================================

const POSTCODE_RESPONSE = {
  status: 200,
  result: {
    postcode: 'LS15 8ET',
    latitude: 53.806,
    longitude: -1.437,
    country: 'England',
    region: 'Yorkshire and The Humber',
    admin_district: 'Leeds',
    admin_ward: 'Cross Gates',
    parish: null,
  },
};

const NOMINATIM_RESPONSE = [
  {
    place_id: 123456,
    lat: '53.7974',
    lon: '-1.5438',
    display_name: 'Leeds, England, United Kingdom',
    type: 'administrative',
    addresstype: 'city',
    address: {
      city: 'Leeds',
      country: 'United Kingdom',
      country_code: 'gb',
    },
  },
];

const POLISH_ADDRESS_RESPONSE = [
  {
    place_id: 654321,
    lat: '50.0675',
    lon: '19.9382',
    display_name: 'Długa 15, Kraków, Polska',
    type: 'house',
    addresstype: 'building',
    address: {
      house_number: '15',
      road: 'Długa',
      city: 'Kraków',
      postcode: '31-147',
      country: 'Polska',
      country_code: 'pl',
    },
  },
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

const fetchMock = vi.fn<typeof fetch>();

let testTime = Date.now();

// ============================================
// TEST SETUP
// ============================================

beforeEach(() => {
  clearGeocodingCache();
  fetchMock.mockReset();

  vi.stubGlobal('fetch', fetchMock);

  testTime += 60_000;

  vi.spyOn(Date, 'now')
    .mockReturnValue(testTime);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearGeocodingCache();
});

// ============================================
// QUERY NORMALISATION
// ============================================

describe('Geocoding query normalisation', () => {
  it.each([
    ['ls158et', 'LS15 8ET'],
    ['LS15 8ET', 'LS15 8ET'],
    [' sw1a1aa ', 'SW1A 1AA'],
    ['EC1A1BB', 'EC1A 1BB'],
    ['W1A 0AX', 'W1A 0AX'],
    ['M11AE', 'M1 1AE'],
    ['B338TH', 'B33 8TH'],
    ['GIR0AA', 'GIR 0AA'],
  ])(
    'normalises postcode %s',
    (input, expected) => {
      expect(
        normaliseUkPostcode(input),
      ).toBe(expected);
    },
  );

  it.each([
    '',
    'Leeds',
    'Kraków',
    '12345',
    'LS15',
    'INVALID',
  ])(
    'rejects non-postcode value %s',
    (input) => {
      expect(
        normaliseUkPostcode(input),
      ).toBeNull();
    },
  );

  it('normalises whitespace', () => {
    expect(
      normaliseGeocodingQuery(
        '  Newcastle   upon   Tyne  ',
      ),
    ).toBe('Newcastle upon Tyne');
  });

  it('preserves international characters', () => {
    expect(
      normaliseGeocodingQuery(
        '  Długa 15, Kraków  ',
      ),
    ).toBe('Długa 15, Kraków');
  });
});

// ============================================
// INPUT VALIDATION
// ============================================

describe('Geocoding input validation', () => {
  it.each([
    '',
    ' ',
    'A',
    'A'.repeat(201),
  ])(
    'rejects an invalid query',
    async (query) => {
      await expect(
        searchLocations({
          query,
          countryCode: 'GB',
        }),
      ).rejects.toMatchObject({
        code: 'INVALID_GEOCODING_QUERY',
        statusCode: 400,
      });

      expect(fetchMock)
        .not.toHaveBeenCalled();
    },
  );

  it('rejects unsupported countries', async () => {
    await expect(
      searchLocations({
        query: 'London',
        countryCode: 'US' as GeocodingCountry,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_COUNTRY_CODE',
      statusCode: 400,
    });

    expect(fetchMock)
      .not.toHaveBeenCalled();
  });

  it.each([
    0,
    -1,
    11,
    2.5,
    Number.NaN,
  ])(
    'rejects invalid limit %s',
    async (limit) => {
      await expect(
        searchLocations({
          query: 'Leeds',
          countryCode: 'GB',
          limit,
        }),
      ).rejects.toMatchObject({
        code: 'INVALID_GEOCODING_QUERY',
        statusCode: 400,
      });

      expect(fetchMock)
        .not.toHaveBeenCalled();
    },
  );
});

// ============================================
// POSTCODES.IO
// ============================================

describe('Postcodes.io integration', () => {
  it('resolves a UK postcode', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(POSTCODE_RESPONSE),
    );

    const response = await searchLocations({
      query: 'ls158et',
      countryCode: 'GB',
    });

    expect(response.query)
      .toBe('LS15 8ET');

    expect(response.provider)
      .toBe('postcodes_io');

    expect(response.cached)
      .toBe(false);

    expect(response.results)
      .toHaveLength(1);

    expect(response.results[0])
      .toMatchObject({
        postcode: 'LS15 8ET',
        latitude: 53.806,
        longitude: -1.437,
        countryCode: 'GB',
        locationType: 'postcode',
      });

    expect(fetchMock)
      .toHaveBeenCalledTimes(1);

    const requestUrl = String(
      fetchMock.mock.calls[0]?.[0],
    );

    expect(requestUrl).toContain(
      'https://api.postcodes.io/postcodes/LS15%208ET',
    );
  });

  it('returns no results for an unknown postcode', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          status: 404,
          error: 'Postcode not found',
        },
        404,
      ),
    );

    const response = await searchLocations({
      query: 'ZZ99 9ZZ',
      countryCode: 'GB',
    });

    expect(response.results)
      .toEqual([]);
  });

  it('rejects invalid coordinates', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        ...POSTCODE_RESPONSE,
        result: {
          ...POSTCODE_RESPONSE.result,
          latitude: 120,
        },
      }),
    );

    await expect(
      searchLocations({
        query: 'LS15 8ET',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_PROVIDER_RESPONSE',
      statusCode: 502,
    });
  });
});

// ============================================
// NOMINATIM
// ============================================

describe('Nominatim integration', () => {
  it('resolves a UK city', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(NOMINATIM_RESPONSE),
    );

    const response = await searchLocations({
      query: 'Leeds',
      countryCode: 'GB',
      limit: 5,
    });

    expect(response.provider)
      .toBe('nominatim');

    expect(response.results[0])
      .toMatchObject({
        city: 'Leeds',
        countryCode: 'GB',
        latitude: 53.7974,
        longitude: -1.5438,
        locationType: 'city',
      });

    const url = new URL(
      String(fetchMock.mock.calls[0]?.[0]),
    );

    expect(url.hostname)
      .toBe('nominatim.openstreetmap.org');

    expect(url.searchParams.get('q'))
      .toBe('Leeds');

    expect(url.searchParams.get('countrycodes'))
      .toBe('gb');

    expect(url.searchParams.get('limit'))
      .toBe('5');
  });

  it('resolves a Polish street address', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(POLISH_ADDRESS_RESPONSE),
    );

    const response = await searchLocations({
      query: 'Długa 15, Kraków',
      countryCode: 'PL',
    });

    expect(response.results[0])
      .toMatchObject({
        city: 'Kraków',
        street: 'Długa',
        houseNumber: '15',
        postcode: '31-147',
        countryCode: 'PL',
        locationType: 'address',
      });
  });

  it('handles an empty search response', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([]),
    );

    const response = await searchLocations({
      query: 'Unknown location',
      countryCode: 'GB',
    });

    expect(response.results)
      .toEqual([]);
  });

  it('rejects invalid provider response format', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        unexpected: true,
      }),
    );

    await expect(
      searchLocations({
        query: 'Leeds',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_PROVIDER_RESPONSE',
      statusCode: 502,
    });
  });

  it('rejects results from an incorrect country', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(POLISH_ADDRESS_RESPONSE),
    );

    await expect(
      searchLocations({
        query: 'Leeds',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_PROVIDER_RESPONSE',
    });
  });
});

// ============================================
// CACHE AND REQUEST DEDUPLICATION
// ============================================

describe('Geocoding cache', () => {
  it('reuses cached postcode results', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(POSTCODE_RESPONSE),
    );

    const first = await searchLocations({
      query: 'ls158et',
      countryCode: 'GB',
    });

    const second = await searchLocations({
      query: 'LS15 8ET',
      countryCode: 'GB',
    });

    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);

    expect(second.results)
      .toEqual(first.results);

    expect(fetchMock)
      .toHaveBeenCalledTimes(1);
  });

  it('deduplicates concurrent identical requests', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(POSTCODE_RESPONSE),
    );

    const query = {
      query: 'LS15 8ET',
      countryCode: 'GB' as const,
    };

    const [first, second] =
      await Promise.all([
        searchLocations(query),
        searchLocations(query),
      ]);

    expect(first.results)
      .toEqual(second.results);

    expect(fetchMock)
      .toHaveBeenCalledTimes(1);
  });

  it('does not expose mutable cached references', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(POSTCODE_RESPONSE),
    );

    const query = {
      query: 'LS15 8ET',
      countryCode: 'GB' as const,
    };

    const first =
      await searchLocations(query);

    first.results.length = 0;

    const second =
      await searchLocations(query);

    expect(second.results)
      .toHaveLength(1);
  });
});

// ============================================
// ERROR HANDLING
// ============================================

describe('Geocoding error handling', () => {
  it('handles provider network errors', async () => {
    fetchMock.mockRejectedValueOnce(
      new Error('Network unavailable'),
    );

    await expect(
      searchLocations({
        query: 'LS15 8ET',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'GEOCODING_PROVIDER_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('handles provider HTTP 503', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({}, 503),
    );

    await expect(
      searchLocations({
        query: 'LS15 8ET',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'GEOCODING_PROVIDER_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('handles provider rate limiting', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: {
          'Retry-After': '5',
        },
      }),
    );

    await expect(
      searchLocations({
        query: 'LS15 8ET',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'GEOCODING_RATE_LIMITED',
      statusCode: 429,
      retryAfter: 5,
    });
  });

  it('enforces the Nominatim request interval', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(NOMINATIM_RESPONSE),
    );

    await searchLocations({
      query: 'Leeds',
      countryCode: 'GB',
    });

    await expect(
      searchLocations({
        query: 'Manchester',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'GEOCODING_RATE_LIMITED',
      statusCode: 429,
    });

    expect(fetchMock)
      .toHaveBeenCalledTimes(1);
  });

  it('handles malformed JSON', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('Invalid JSON', {
        status: 200,
      }),
    );

    await expect(
      searchLocations({
        query: 'LS15 8ET',
        countryCode: 'GB',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_PROVIDER_RESPONSE',
      statusCode: 502,
    });
  });
});
