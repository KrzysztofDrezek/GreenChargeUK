
import {
  apiClient,
  ApiClientError,
} from './api.client';

import {
  GEOCODING_COUNTRIES,
  GEOCODING_LIMITS,
} from '../types/geocoding.types';

import type {
  GeocodingQuery,
  GeocodingLocation,
  GeocodingResponse,
  SelectedLocation,
} from '../types/geocoding.types';

// ============================================
// REQUEST OPTIONS
// ============================================

export interface GeocodingRequestOptions {
  signal?: AbortSignal;
}

// ============================================
// QUERY NORMALISATION
// ============================================

function normaliseQuery(query: string): string {
  return query
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
}

// ============================================
// QUERY VALIDATION
// ============================================

function validateQuery(
  input: GeocodingQuery,
): Required<GeocodingQuery> {
  const query = normaliseQuery(input.query);

  if (
    query.length <
      GEOCODING_LIMITS.minimumQueryLength ||
    query.length >
      GEOCODING_LIMITS.maximumQueryLength
  ) {
    throw new ApiClientError(
      'INVALID_GEOCODING_QUERY',
      'Enter an address between 2 and 200 characters.',
      400,
    );
  }

  const hasControlCharacters =
    Array.from(query).some((character) => {
      const code = character.charCodeAt(0);

      return code < 32 || code === 127;
    });

  if (hasControlCharacters) {
    throw new ApiClientError(
      'INVALID_GEOCODING_QUERY',
      'The address contains invalid characters.',
      400,
    );
  }

  if (
    !GEOCODING_COUNTRIES.includes(
      input.countryCode,
    )
  ) {
    throw new ApiClientError(
      'INVALID_COUNTRY_CODE',
      'The selected country is not supported.',
      400,
    );
  }

  const limit =
    input.limit ??
    GEOCODING_LIMITS.defaultResultsLimit;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > GEOCODING_LIMITS.maximumResultsLimit
  ) {
    throw new ApiClientError(
      'INVALID_GEOCODING_QUERY',
      'Result limit must be between 1 and 10.',
      400,
    );
  }

  return {
    query,
    countryCode: input.countryCode,
    limit,
  };
}

// ============================================
// COORDINATE VALIDATION
// ============================================

export function isValidLocationCoordinates(
  latitude: number,
  longitude: number,
): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

// ============================================
// API RESPONSE VALIDATION
// ============================================

function validateResponse(
  response: GeocodingResponse,
  query: Required<GeocodingQuery>,
): GeocodingResponse {
  if (
    !response ||
    !Array.isArray(response.results) ||
    response.countryCode !== query.countryCode ||
    (
      response.provider !== 'postcodes_io' &&
      response.provider !== 'nominatim'
    )
  ) {
    throw new ApiClientError(
      'INVALID_PROVIDER_RESPONSE',
      'The server returned invalid location data.',
      502,
    );
  }

  const results = response.results.filter(
    (location) =>
      location &&
      typeof location.id === 'string' &&
      typeof location.displayName === 'string' &&
      location.displayName.trim().length > 0 &&
      location.countryCode === query.countryCode &&
      location.provider === response.provider &&
      isValidLocationCoordinates(
        location.latitude,
        location.longitude,
      ),
  );

  if (
    response.results.length > 0 &&
    results.length === 0
  ) {
    throw new ApiClientError(
      'INVALID_PROVIDER_RESPONSE',
      'No valid location data was returned.',
      502,
    );
  }

  return {
    ...response,
    results: results.slice(0, query.limit),
  };
}

// ============================================
// SEARCH LOCATIONS
// ============================================

export async function searchLocations(
  input: GeocodingQuery,
  options: GeocodingRequestOptions = {},
): Promise<GeocodingResponse> {
  const query = validateQuery(input);

  const response =
    await apiClient.get<GeocodingResponse>(
      '/geocoding/search',
      {
        query: {
          query: query.query,
          countryCode: query.countryCode,
          limit: query.limit,
        },

        ...(options.signal
          ? { signal: options.signal }
          : {}),
      },
    );

  return validateResponse(response, query);
}

// ============================================
// LOCATION CONVERSION
// ============================================

export function toSelectedLocation(
  location: GeocodingLocation,
): SelectedLocation {
  if (
    !isValidLocationCoordinates(
      location.latitude,
      location.longitude,
    )
  ) {
    throw new ApiClientError(
      'INVALID_PROVIDER_RESPONSE',
      'The selected location has invalid coordinates.',
      502,
    );
  }

  return {
    id: location.id,
    displayName: location.displayName,

    latitude: location.latitude,
    longitude: location.longitude,

    countryCode: location.countryCode,
    source: 'geocoding',

    postcode: location.postcode,
    city: location.city,
    street: location.street,
    houseNumber: location.houseNumber,

    provider: location.provider,
  };
}

// ============================================
// PUBLIC API
// ============================================

export const geocodingApi = {
  searchLocations,
  toSelectedLocation,
};
