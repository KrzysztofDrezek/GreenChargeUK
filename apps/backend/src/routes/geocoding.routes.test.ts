
import express from 'express';
import request from 'supertest';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import geocodingRoutes from './geocoding.routes.js';

import {
  geocodingService,
  GeocodingServiceError,
} from '../services/geocoding.service.js';

import type {
  GeocodingResponse,
} from '../types/geocoding.types.js';

// ============================================
// TEST APPLICATION
// ============================================

const app = express();

app.use(express.json());

app.use('/api/geocoding', geocodingRoutes);

// ============================================
// TEST DATA
// ============================================

const MOCK_RESPONSE: GeocodingResponse = {
  query: 'LS15 8ET',
  countryCode: 'GB',
  provider: 'postcodes_io',
  cached: false,
  fetchedAt: '2026-11-30T10:00:00.000Z',
  results: [
    {
      id: 'postcode:LS158ET',
      displayName: 'LS15 8ET, Leeds, England',
      latitude: 53.806,
      longitude: -1.437,
      countryCode: 'GB',
      postcode: 'LS15 8ET',
      city: null,
      street: null,
      houseNumber: null,
      locationType: 'postcode',
      provider: 'postcodes_io',
    },
  ],
};

const searchMock = vi.spyOn(
  geocodingService,
  'searchLocations',
);

// ============================================
// TEST SETUP
// ============================================

beforeEach(() => {
  searchMock.mockReset();
});

// ============================================
// SUCCESSFUL REQUESTS
// ============================================

describe('GET /api/geocoding/search', () => {
  it('returns successful postcode results', async () => {
    searchMock.mockResolvedValueOnce(MOCK_RESPONSE);

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({
        query: 'LS15 8ET',
        countryCode: 'GB',
      });

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      data: MOCK_RESPONSE,
    });

    expect(searchMock).toHaveBeenCalledWith({
      query: 'LS15 8ET',
      countryCode: 'GB',
      limit: 5,
    });
  });

  it('defaults to the United Kingdom', async () => {
    searchMock.mockResolvedValueOnce(MOCK_RESPONSE);

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({
        query: 'LS15 8ET',
      });

    expect(response.status).toBe(200);

    expect(searchMock).toHaveBeenCalledWith({
      query: 'LS15 8ET',
      countryCode: 'GB',
      limit: 5,
    });
  });

  it('normalises lowercase country codes', async () => {
    searchMock.mockResolvedValueOnce(MOCK_RESPONSE);

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({
        query: 'LS15 8ET',
        countryCode: 'gb',
      });

    expect(response.status).toBe(200);

    expect(searchMock).toHaveBeenCalledWith({
      query: 'LS15 8ET',
      countryCode: 'GB',
      limit: 5,
    });
  });

  it('accepts an international address', async () => {
    const result: GeocodingResponse = {
      ...MOCK_RESPONSE,
      query: 'Długa 15, Kraków',
      countryCode: 'PL',
      provider: 'nominatim',
      results: [],
    };

    searchMock.mockResolvedValueOnce(result);

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({
        query: 'Długa 15, Kraków',
        countryCode: 'PL',
        limit: 3,
      });

    expect(response.status).toBe(200);

    expect(searchMock).toHaveBeenCalledWith({
      query: 'Długa 15, Kraków',
      countryCode: 'PL',
      limit: 3,
    });
  });

  it('returns an empty list when no location matches', async () => {
    const result: GeocodingResponse = {
      ...MOCK_RESPONSE,
      results: [],
    };

    searchMock.mockResolvedValueOnce(result);

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({
        query: 'ZZ99 9ZZ',
      });

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      data: result,
    });
  });
});

// ============================================
// INPUT VALIDATION
// ============================================

describe('Geocoding API validation', () => {
  it.each([
    '',
    ' ',
  ])('rejects an empty query', async (query) => {
    const response = await request(app)
      .get('/api/geocoding/search')
      .query({ query });

    expect(response.status).toBe(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'INVALID_GEOCODING_QUERY',
      },
    });

    expect(searchMock).not.toHaveBeenCalled();
  });

  it('rejects a missing query', async () => {
    const response = await request(app)
      .get('/api/geocoding/search');

    expect(response.status).toBe(400);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it('rejects repeated query parameters', async () => {
    const response = await request(app)
      .get('/api/geocoding/search?query=Leeds&query=London');

    expect(response.status).toBe(400);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it.each([
    'US',
    'XX',
    '',
  ])('rejects unsupported country %s', async (countryCode) => {
    const response = await request(app)
      .get('/api/geocoding/search')
      .query({
        query: 'Leeds',
        countryCode,
      });

    expect(response.status).toBe(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'INVALID_COUNTRY_CODE',
      },
    });

    expect(searchMock).not.toHaveBeenCalled();
  });

  it.each([
    '0',
    '-1',
    '11',
    '2.5',
    'invalid',
  ])('rejects invalid limit %s', async (limit) => {
    const response = await request(app)
      .get('/api/geocoding/search')
      .query({
        query: 'Leeds',
        limit,
      });

    expect(response.status).toBe(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'INVALID_GEOCODING_QUERY',
      },
    });

    expect(searchMock).not.toHaveBeenCalled();
  });
});

// ============================================
// PROVIDER ERROR HANDLING
// ============================================

describe('Geocoding API error handling', () => {
  it('returns HTTP 503 when a provider is unavailable', async () => {
    searchMock.mockRejectedValueOnce(
      new GeocodingServiceError(
        'GEOCODING_PROVIDER_UNAVAILABLE',
        'Location provider unavailable.',
        503,
      ),
    );

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({ query: 'Leeds' });

    expect(response.status).toBe(503);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'GEOCODING_PROVIDER_UNAVAILABLE',
        message: 'Location provider unavailable.',
      },
    });
  });

  it('returns HTTP 504 for a provider timeout', async () => {
    searchMock.mockRejectedValueOnce(
      new GeocodingServiceError(
        'GEOCODING_TIMEOUT',
        'Location search timed out.',
        504,
      ),
    );

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({ query: 'Leeds' });

    expect(response.status).toBe(504);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'GEOCODING_TIMEOUT',
      },
    });
  });

  it('returns HTTP 429 with Retry-After', async () => {
    searchMock.mockRejectedValueOnce(
      new GeocodingServiceError(
        'GEOCODING_RATE_LIMITED',
        'Location search is busy.',
        429,
        5,
      ),
    );

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({ query: 'Leeds' });

    expect(response.status).toBe(429);

    expect(response.headers['retry-after'])
      .toBe('5');

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'GEOCODING_RATE_LIMITED',
      },
    });
  });

  it('hides unexpected internal error details', async () => {
    const logSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    try {
      searchMock.mockRejectedValueOnce(
        new Error('Private internal information'),
      );

      const response = await request(app)
        .get('/api/geocoding/search')
        .query({ query: 'Leeds' });

      expect(response.status).toBe(500);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'GEOCODING_INTERNAL_ERROR',
          message:
            'An unexpected location search error occurred.',
        },
      });

      expect(response.text).not.toContain(
        'Private internal information',
      );
    } finally {
      logSpy.mockRestore();
    }
  });
});

// ============================================
// HTTP CACHE CONTROL
// ============================================

describe('Geocoding API privacy headers', () => {
  it('prevents HTTP caching of successful results', async () => {
    searchMock.mockResolvedValueOnce(MOCK_RESPONSE);

    const response = await request(app)
      .get('/api/geocoding/search')
      .query({ query: 'LS15 8ET' });

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });

  it('prevents HTTP caching of invalid requests', async () => {
    const response = await request(app)
      .get('/api/geocoding/search');

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });
});
