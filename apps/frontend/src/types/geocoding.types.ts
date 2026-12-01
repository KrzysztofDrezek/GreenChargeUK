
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

export type GeocodingStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'empty'
  | 'error';

// ============================================
// API CONTRACT
// ============================================

export interface GeocodingQuery {
  query: string;
  countryCode: GeocodingCountry;
  limit?: number;
}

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

export interface GeocodingResponse {
  query: string;
  countryCode: GeocodingCountry;

  results: GeocodingLocation[];

  provider: GeocodingProvider;
  cached: boolean;
  fetchedAt: string;
}

// ============================================
// SELECTED LOCATION
// ============================================

export type LocationSelectionSource =
  | 'geocoding'
  | 'gps'
  | 'map';

export interface SelectedLocation {
  id: string;
  displayName: string;

  latitude: number;
  longitude: number;

  countryCode: GeocodingCountry | null;

  source: LocationSelectionSource;

  postcode: string | null;
  city: string | null;
  street: string | null;
  houseNumber: string | null;

  provider: GeocodingProvider | null;
}

// ============================================
// COUNTRY CONFIGURATION
// ============================================

export interface GeocodingCountryOption {
  code: GeocodingCountry;
  name: string;
  nativeName: string;

  addressExample: string;
  postcodeExample: string;
  cityExample: string;
}

export const GEOCODING_COUNTRY_OPTIONS:
  readonly GeocodingCountryOption[] = [
    {
      code: 'GB',
      name: 'United Kingdom',
      nativeName: 'United Kingdom',
      addressExample: '10 Downing Street, London',
      postcodeExample: 'SW1A 1AA',
      cityExample: 'Newcastle upon Tyne',
    },
    {
      code: 'PL',
      name: 'Poland',
      nativeName: 'Polska',
      addressExample: 'Długa 15, Kraków',
      postcodeExample: '31-147',
      cityExample: 'Warszawa',
    },
    {
      code: 'DE',
      name: 'Germany',
      nativeName: 'Deutschland',
      addressExample: 'Alexanderplatz 1, Berlin',
      postcodeExample: '10178',
      cityExample: 'Berlin',
    },
    {
      code: 'FR',
      name: 'France',
      nativeName: 'France',
      addressExample: '5 Avenue Anatole France, Paris',
      postcodeExample: '75007',
      cityExample: 'Paris',
    },
    {
      code: 'NL',
      name: 'Netherlands',
      nativeName: 'Nederland',
      addressExample: 'Dam 1, Amsterdam',
      postcodeExample: '1012 JS',
      cityExample: 'Amsterdam',
    },
  ];

// ============================================
// SEARCH LIMITS
// ============================================

export const GEOCODING_LIMITS = {
  minimumQueryLength: 2,
  maximumQueryLength: 200,

  defaultResultsLimit: 5,
  maximumResultsLimit: 10,
} as const;

// ============================================
// LOCATION TYPE LABELS
// ============================================

export const LOCATION_TYPE_LABELS:
  Record<LocationType, string> = {
    postcode: 'Postcode',
    address: 'Address',
    city: 'City',
    town: 'Town',
    village: 'Village',
    place: 'Place',
    unknown: 'Location',
  };

// ============================================
// PROVIDER ATTRIBUTION
// ============================================

export interface GeocodingAttribution {
  name: string;
  website: string;
  attribution: string;
}

export const GEOCODING_PROVIDER_ATTRIBUTION:
  Record<GeocodingProvider, GeocodingAttribution> = {
    postcodes_io: {
      name: 'Postcodes.io',
      website: 'https://postcodes.io/',
      attribution: 'Postcode data provided by Postcodes.io',
    },

    nominatim: {
      name: 'OpenStreetMap Nominatim',
      website: 'https://www.openstreetmap.org/copyright',
      attribution: '© OpenStreetMap contributors',
    },
  };

// ============================================
// ERROR CODES
// ============================================

export type GeocodingErrorCode =
  | 'INVALID_GEOCODING_QUERY'
  | 'INVALID_COUNTRY_CODE'
  | 'LOCATION_NOT_FOUND'
  | 'GEOCODING_PROVIDER_UNAVAILABLE'
  | 'GEOCODING_TIMEOUT'
  | 'GEOCODING_RATE_LIMITED'
  | 'INVALID_PROVIDER_RESPONSE'
  | 'GEOCODING_INTERNAL_ERROR';
