
export const GEOCODING_COUNTRIES = [
  'GB',
  'PL',
  'DE',
  'FR',
  'NL',
] as const;

export type GeocodingCountry =
  (typeof GEOCODING_COUNTRIES)[number];

export type GeocodingProvider =
  | 'postcodes_io'
  | 'nominatim';

export type LocationType =
  | 'postcode'
  | 'address'
  | 'city'
  | 'town'
  | 'village'
  | 'place'
  | 'unknown';

// ============================================
// SEARCH REQUEST
// ============================================

export interface GeocodingQuery {
  query: string;
  countryCode: GeocodingCountry;
  limit?: number;
}

// ============================================
// LOCATION RESULT
// ============================================

export interface GeocodingLocation {
  id: string;

  displayName: string;

  latitude: number;
  longitude: number;

  countryCode: GeocodingCountry;

  postcode: string | null;
  city: string | null;
  street: string | null;
  houseNumber: string | null;

  locationType: LocationType;

  provider: GeocodingProvider;
}

// ============================================
// API RESPONSE
// ============================================

export interface GeocodingResponse {
  query: string;

  countryCode: GeocodingCountry;

  results: GeocodingLocation[];

  provider: GeocodingProvider;

  cached: boolean;

  fetchedAt: string;
}

// ============================================
// POSTCODES.IO RESPONSE
// ============================================

export interface PostcodesIoResult {
  postcode: string;
  latitude: number;
  longitude: number;

  country: string;

  region: string | null;
  admin_district: string | null;
  admin_ward: string | null;
  parish: string | null;
}

export interface PostcodesIoResponse {
  status: number;
  result?: PostcodesIoResult | null;
  error?: string;
}

// ============================================
// NOMINATIM RESPONSE
// ============================================

export interface NominatimAddress {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  residential?: string;

  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  hamlet?: string;

  county?: string;
  state?: string;

  postcode?: string;

  country?: string;
  country_code?: string;
}

export interface NominatimResult {
  place_id: number;

  lat: string;
  lon: string;

  display_name: string;

  type: string;

  addresstype?: string;

  importance?: number;

  address?: NominatimAddress;
}

// ============================================
// GEOCODING CONFIGURATION
// ============================================

export const GEOCODING_LIMITS = {
  minimumQueryLength: 2,

  maximumQueryLength: 200,

  defaultResultsLimit: 5,

  maximumResultsLimit: 10,

  requestTimeoutMs: 10000,

  minimumNominatimIntervalMs: 1100,

  cacheTtlMs: 30 * 60 * 1000,

  maximumCacheEntries: 500,
} as const;

// ============================================
// GEOCODING ERROR CODES
// ============================================

export type GeocodingErrorCode =
  | 'INVALID_GEOCODING_QUERY'
  | 'INVALID_COUNTRY_CODE'
  | 'LOCATION_NOT_FOUND'
  | 'GEOCODING_PROVIDER_UNAVAILABLE'
  | 'GEOCODING_TIMEOUT'
  | 'GEOCODING_RATE_LIMITED'
  | 'INVALID_PROVIDER_RESPONSE';
