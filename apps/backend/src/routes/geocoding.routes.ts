
import { Router } from 'express';

import type {
  Request,
  Response,
} from 'express';

import {
  geocodingService,
  GeocodingServiceError,
} from '../services/geocoding.service.js';

import {
  GEOCODING_COUNTRIES,
  GEOCODING_LIMITS,
} from '../types/geocoding.types.js';

import type {
  GeocodingCountry,
} from '../types/geocoding.types.js';

// ============================================
// GREENCHARGE UK
// Geocoding API Routes
// ============================================

const router = Router();

// ============================================
// QUERY VALIDATION
// ============================================

function parseCountry(
  value: unknown,
): GeocodingCountry {
  if (value === undefined) {
    return 'GB';
  }

  if (typeof value !== 'string') {
    throw new GeocodingServiceError(
      'INVALID_COUNTRY_CODE',
      'Invalid country code.',
      400,
    );
  }

  const countryCode =
    value.trim().toUpperCase();

  const supportedCountry =
    GEOCODING_COUNTRIES.find(
      (country) => country === countryCode,
    );

  if (!supportedCountry) {
    throw new GeocodingServiceError(
      'INVALID_COUNTRY_CODE',
      'The selected country is not supported.',
      400,
    );
  }

  return supportedCountry;
}

function parseLimit(
  value: unknown,
): number {
  if (value === undefined) {
    return GEOCODING_LIMITS.defaultResultsLimit;
  }

  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value)
  ) {
    throw new GeocodingServiceError(
      'INVALID_GEOCODING_QUERY',
      'Result limit must be an integer.',
      400,
    );
  }

  const limit = Number(value);

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > GEOCODING_LIMITS.maximumResultsLimit
  ) {
    throw new GeocodingServiceError(
      'INVALID_GEOCODING_QUERY',
      'Result limit must be between 1 and 10.',
      400,
    );
  }

  return limit;
}

// ============================================
// GET /api/geocoding/search
// ============================================

router.get(
  '/search',
  async (
    request: Request,
    response: Response,
  ): Promise<void> => {
    // Location queries may contain private addresses.
    // Prevent browser and intermediary HTTP caching.

    response.setHeader(
      'Cache-Control',
      'no-store',
    );

    try {
      const query = request.query.query;

      if (
        typeof query !== 'string' ||
        query.trim().length === 0
      ) {
        throw new GeocodingServiceError(
          'INVALID_GEOCODING_QUERY',
          'Enter an address, city or postcode.',
          400,
        );
      }

      const countryCode = parseCountry(
        request.query.countryCode,
      );

      const limit = parseLimit(
        request.query.limit,
      );

      const result =
        await geocodingService.searchLocations({
          query,
          countryCode,
          limit,
        });

      response.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      if (
        error instanceof GeocodingServiceError
      ) {
        if (error.retryAfter !== undefined) {
          response.setHeader(
            'Retry-After',
            String(error.retryAfter),
          );
        }

        response.status(error.statusCode).json({
          success: false,

          error: {
            code: error.code,
            message: error.message,
          },
        });

        return;
      }

      // Do not expose private addresses or
      // upstream provider details in error logs.

      console.error(
        '[Geocoding] Unexpected service error.',
      );

      response.status(500).json({
        success: false,

        error: {
          code: 'GEOCODING_INTERNAL_ERROR',

          message:
            'An unexpected location search error occurred.',
        },
      });
    }
  },
);

export default router;
