
import {
  GEOCODING_COUNTRIES,
  GEOCODING_LIMITS,
} from '../types/geocoding.types.js';

import type {
  GeocodingCountry,
  GeocodingProvider,
  GeocodingQuery,
  GeocodingLocation,
  GeocodingResponse,
  GeocodingErrorCode,
  LocationType,
  PostcodesIoResponse,
  NominatimResult,
} from '../types/geocoding.types.js';

// ============================================
// CONFIGURATION
// ============================================

const POSTCODES_API_URL =
  'https://api.postcodes.io';

const NOMINATIM_API_URL =
  'https://nominatim.openstreetmap.org';

const USER_AGENT =
  'GreenChargeUK/1.0 (EV charging planner; https://greenchargeuk-backend.onrender.com)';

const UK_POSTCODE_PATTERN =
  /^(GIR0AA|[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2})$/i;

interface CacheEntry {
  response: GeocodingResponse;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

const pendingRequests = new Map<
  string,
  Promise<GeocodingResponse>
>();

let lastNominatimRequest = 0;
let nominatimRequestActive = false;

// ============================================
// SERVICE ERROR
// ============================================

export class GeocodingServiceError extends Error {
  constructor(
    public readonly code: GeocodingErrorCode,
    message: string,
    public readonly statusCode: number,
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'GeocodingServiceError';
  }
}

// ============================================
// QUERY NORMALISATION
// ============================================

export function normaliseGeocodingQuery(
  query: string,
): string {
  return query
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normaliseUkPostcode(
  query: string,
): string | null {
  const compact = query
    .replace(/\s+/g, '')
    .toUpperCase();

  if (!UK_POSTCODE_PATTERN.test(compact)) {
    return null;
  }

  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

function validateQuery(
  input: GeocodingQuery,
): Required<GeocodingQuery> {
  if (
    !input ||
    typeof input.query !== 'string'
  ) {
    throw new GeocodingServiceError(
      'INVALID_GEOCODING_QUERY',
      'A valid address or postcode is required.',
      400,
    );
  }

  const query = normaliseGeocodingQuery(
    input.query,
  );

  if (
    query.length <
      GEOCODING_LIMITS.minimumQueryLength ||
    query.length >
      GEOCODING_LIMITS.maximumQueryLength ||
    Array.from(query).some((character) => {
  const code = character.charCodeAt(0);
  return code < 32 || code === 127;
})
  ) {
    throw new GeocodingServiceError(
      'INVALID_GEOCODING_QUERY',
      'Enter an address between 2 and 200 characters.',
      400,
    );
  }

  if (
    !GEOCODING_COUNTRIES.includes(
      input.countryCode,
    )
  ) {
    throw new GeocodingServiceError(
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
    throw new GeocodingServiceError(
      'INVALID_GEOCODING_QUERY',
      'Result limit must be between 1 and 10.',
      400,
    );
  }

  return {
    query:
      input.countryCode === 'GB'
        ? normaliseUkPostcode(query) ?? query
        : query,

    countryCode: input.countryCode,
    limit,
  };
}

// ============================================
// COORDINATE VALIDATION
// ============================================

function validCoordinates(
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
// MEMORY CACHE
// ============================================

function createCacheKey(
  input: Required<GeocodingQuery>,
): string {
  return JSON.stringify([
    input.countryCode,
    input.query.toLowerCase(),
    input.limit,
  ]);
}

function getCachedResponse(
  key: string,
): GeocodingResponse | null {
  const entry = cache.get(key);

  if (!entry) {
    return null;
  }

  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }

  // Move recently used entry to the end.

  cache.delete(key);
  cache.set(key, entry);

  return {
    ...structuredClone(entry.response),
    cached: true,
  };
}

function cacheResponse(
  key: string,
  response: GeocodingResponse,
): void {
  const now = Date.now();

  for (const [entryKey, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(entryKey);
    }
  }

  while (
    cache.size >=
    GEOCODING_LIMITS.maximumCacheEntries
  ) {
    const oldestKey =
      cache.keys().next().value;

    if (oldestKey === undefined) {
      break;
    }

    cache.delete(oldestKey);
  }

  cache.set(key, {
    response: structuredClone(response),
    expiresAt:
      now + GEOCODING_LIMITS.cacheTtlMs,
  });
}

// ============================================
// HTTP PROVIDER REQUEST
// ============================================

async function fetchProvider(
  url: URL,
  allowNotFound = false,
): Promise<unknown> {
  const signal = AbortSignal.timeout(
    GEOCODING_LIMITS.requestTimeoutMs,
  );

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal,
      redirect: 'error',

      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
    });

    if (
      response.status === 404 &&
      allowNotFound
    ) {
      return null;
    }

    if (response.status === 429) {
      const retryAfter = Number(
        response.headers.get('Retry-After'),
      );

      throw new GeocodingServiceError(
        'GEOCODING_RATE_LIMITED',
        'Location search is temporarily busy. Please try again.',
        429,
        Number.isFinite(retryAfter) &&
          retryAfter > 0
          ? Math.ceil(retryAfter)
          : 2,
      );
    }

    if (!response.ok) {
      throw new GeocodingServiceError(
        'GEOCODING_PROVIDER_UNAVAILABLE',
        'The location provider is temporarily unavailable.',
        503,
      );
    }

    try {
      return await response.json();
    } catch {
      if (signal.aborted) {
        throw new GeocodingServiceError(
          'GEOCODING_TIMEOUT',
          'Location search timed out.',
          504,
        );
      }

      throw new GeocodingServiceError(
        'INVALID_PROVIDER_RESPONSE',
        'The location provider returned invalid data.',
        502,
      );
    }
  } catch (error) {
    if (error instanceof GeocodingServiceError) {
      throw error;
    }

    if (signal.aborted) {
      throw new GeocodingServiceError(
        'GEOCODING_TIMEOUT',
        'Location search timed out.',
        504,
      );
    }

    throw new GeocodingServiceError(
      'GEOCODING_PROVIDER_UNAVAILABLE',
      'Unable to connect to the location provider.',
      503,
    );
  }
}

// ============================================
// POSTCODES.IO
// ============================================

async function searchUkPostcode(
  postcode: string,
): Promise<GeocodingLocation[]> {
  const url = new URL(
    `/postcodes/${encodeURIComponent(postcode)}`,
    POSTCODES_API_URL,
  );

  const payload = await fetchProvider(url, true);

  if (payload === null) {
    return [];
  }

  const data = payload as PostcodesIoResponse;

  if (
    data.status !== 200 ||
    !data.result ||
    typeof data.result.postcode !== 'string' ||
    !validCoordinates(
      data.result.latitude,
      data.result.longitude,
    )
  ) {
    throw new GeocodingServiceError(
      'INVALID_PROVIDER_RESPONSE',
      'Invalid postcode provider response.',
      502,
    );
  }

  const result = data.result;

  const displayName = [
    result.postcode,
    result.admin_district,
    result.country,
  ].filter(Boolean).join(', ');

  return [{
    id: `postcode:${result.postcode.replace(/\s+/g, '')}`,
    displayName,
    latitude: result.latitude,
    longitude: result.longitude,
    countryCode: 'GB',
    postcode: result.postcode,
    city: null,
    street: null,
    houseNumber: null,
    locationType: 'postcode',
    provider: 'postcodes_io',
  }];
}

// ============================================
// NOMINATIM RATE LIMIT
// ============================================

function acquireNominatimRequest(): void {
  const elapsed =
    Date.now() - lastNominatimRequest;

  if (
    nominatimRequestActive ||
    elapsed <
      GEOCODING_LIMITS.minimumNominatimIntervalMs
  ) {
    throw new GeocodingServiceError(
      'GEOCODING_RATE_LIMITED',
      'Location search is busy. Please try again shortly.',
      429,
      Math.max(
        2,
        Math.ceil(
          (
            GEOCODING_LIMITS.minimumNominatimIntervalMs -
            elapsed
          ) / 1000,
        ),
      ),
    );
  }

  nominatimRequestActive = true;
  lastNominatimRequest = Date.now();
}

// ============================================
// LOCATION TYPE
// ============================================

function resolveLocationType(
  result: NominatimResult,
): LocationType {
  if (result.address?.house_number) {
    return 'address';
  }

  const type =
    result.addresstype ?? result.type;

  switch (type) {
    case 'postcode':
      return 'postcode';

    case 'house':
    case 'building':
    case 'road':
    case 'residential':
      return 'address';

    case 'city':
      return 'city';

    case 'town':
      return 'town';

    case 'village':
    case 'hamlet':
      return 'village';

    default:
      return 'place';
  }
}

// ============================================
// NOMINATIM RESULT MAPPING
// ============================================

function mapNominatimResult(
  result: NominatimResult,
  countryCode: GeocodingCountry,
): GeocodingLocation | null {
  if (
    !result ||
    typeof result !== 'object' ||
    typeof result.lat !== 'string' ||
    typeof result.lon !== 'string' ||
    typeof result.display_name !== 'string' ||
    !Number.isFinite(result.place_id) ||
    result.address?.country_code?.toUpperCase() !==
      countryCode
  ) {
    return null;
  }

  if (
    result.lat.trim() === '' ||
    result.lon.trim() === ''
  ) {
    return null;
  }

  const latitude = Number(result.lat);
  const longitude = Number(result.lon);

  if (
    !validCoordinates(latitude, longitude)
  ) {
    return null;
  }

  const address = result.address;

  return {
    id: `nominatim:${result.place_id}`,

    displayName: result.display_name,

    latitude,
    longitude,
    countryCode,

    postcode: address?.postcode ?? null,

    city:
      address?.city ??
      address?.town ??
      address?.village ??
      address?.municipality ??
      address?.hamlet ??
      null,

    street:
      address?.road ??
      address?.pedestrian ??
      address?.residential ??
      null,

    houseNumber:
      address?.house_number ?? null,

    locationType:
      resolveLocationType(result),

    provider: 'nominatim',
  };
}

// ============================================
// NOMINATIM ADDRESS SEARCH
// ============================================

async function searchNominatim(
  input: Required<GeocodingQuery>,
): Promise<GeocodingLocation[]> {
  acquireNominatimRequest();

  try {
    const url = new URL(
      '/search',
      NOMINATIM_API_URL,
    );

    url.searchParams.set('q', input.query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('dedupe', '1');

    url.searchParams.set(
      'countrycodes',
      input.countryCode.toLowerCase(),
    );

    url.searchParams.set(
      'limit',
      String(input.limit),
    );

    const payload = await fetchProvider(url);

    if (!Array.isArray(payload)) {
      throw new GeocodingServiceError(
        'INVALID_PROVIDER_RESPONSE',
        'Invalid address provider response.',
        502,
      );
    }

    const results = payload
      .map((item: NominatimResult) =>
        mapNominatimResult(
          item,
          input.countryCode,
        ),
      )
      .filter(
        (item): item is GeocodingLocation =>
          item !== null,
      );

    if (
      payload.length > 0 &&
      results.length === 0
    ) {
      throw new GeocodingServiceError(
        'INVALID_PROVIDER_RESPONSE',
        'The provider returned no valid location data.',
        502,
      );
    }

    return results;
  } finally {
    nominatimRequestActive = false;
  }
}

// ============================================
// PROVIDER SELECTION
// ============================================

async function executeSearch(
  input: Required<GeocodingQuery>,
): Promise<GeocodingResponse> {
  const postcode =
    input.countryCode === 'GB'
      ? normaliseUkPostcode(input.query)
      : null;

  const provider: GeocodingProvider =
    postcode
      ? 'postcodes_io'
      : 'nominatim';

  const results =
    postcode
      ? await searchUkPostcode(postcode)
      : await searchNominatim(input);

  return {
    query: input.query,
    countryCode: input.countryCode,
    results,
    provider,
    cached: false,
    fetchedAt: new Date().toISOString(),
  };
}

// ============================================
// PUBLIC GEOCODING SERVICE
// ============================================

export async function searchLocations(
  input: GeocodingQuery,
): Promise<GeocodingResponse> {
  const validatedInput = validateQuery(input);

  const key = createCacheKey(
    validatedInput,
  );

  const cachedResponse =
    getCachedResponse(key);

  if (cachedResponse) {
    return cachedResponse;
  }

  const pending = pendingRequests.get(key);

  if (pending) {
    return structuredClone(await pending);
  }

  const request = executeSearch(
    validatedInput,
  );

  pendingRequests.set(key, request);

  try {
    const response = await request;

    cacheResponse(key, response);

    return response;
  } finally {
    pendingRequests.delete(key);
  }
}

// ============================================
// TEST AND MAINTENANCE UTILITIES
// ============================================

export function clearGeocodingCache(): void {
  cache.clear();
}

export const geocodingService = {
  searchLocations,
  normaliseUkPostcode,
  clearCache: clearGeocodingCache,
};
