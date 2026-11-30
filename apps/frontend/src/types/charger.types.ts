
import type {
  SupportedCountry,
} from './settings.types';

// ============================================
// GREENCHARGE UK
// Charger API Types
// ============================================

// ============================================
// ACCESS CATEGORIES
// ============================================

export const CHARGER_ACCESS_CATEGORIES = [
  'public',
  'membership',
  'prior_notice',
  'restricted',
  'unknown',
] as const;

export type ChargerAccessCategory =
  (typeof CHARGER_ACCESS_CATEGORIES)[number];

export type BookingEligibility =
  | 'allowed'
  | 'confirmation_required'
  | 'unavailable';

export type ChargerAccessRequirement =
  | 'none'
  | 'membership'
  | 'prior_arrangement'
  | 'authorisation'
  | 'unknown';

// ============================================
// CHARGER ACCESS
// ============================================

export interface ChargerAccess {
  category: ChargerAccessCategory;

  type: string;

  originalUsageType: string | null;

  isPublic: boolean | null;

  membershipRequired: boolean;

  priorNoticeRequired: boolean;

  paymentAtLocation: boolean;

  bookingEligibility: BookingEligibility;

  accessRequirement: ChargerAccessRequirement;
}

// ============================================
// GEOGRAPHICAL COORDINATES
// ============================================

export interface Coordinates {
  latitude: number;
  longitude: number;
}

// ============================================
// CONNECTOR DETAILS
// ============================================

export interface ChargerConnector {
  id: string;

  chargerId: string;

  connectorType: string;

  powerKw: number | null;

  quantity: number | null;

  currentType: string | null;
}

// ============================================
// DATA SOURCE ATTRIBUTION
// ============================================

export interface ChargerAttribution {
  providerId: number | null;

  providerName: string | null;

  providerWebsite: string | null;

  license: string | null;

  sourceUrl: string | null;
}

// ============================================
// CHARGER DETAILS
// ============================================

export interface ChargerDetails
  extends Coordinates {
  id: string;

  externalId: number;

  name: string;

  operator: string | null;

  address: string | null;

  city: string | null;

  postcode: string | null;

  countryCode: string;

  numberOfPoints: number | null;

  usageType: string | null;

  usageCost: string | null;

  source: 'open_charge_map';

  lastSyncedAt: string;

  createdAt: string;

  connectors: ChargerConnector[];

  attribution: ChargerAttribution;

  access?: ChargerAccess;
}

// ============================================
// CHARGER SEARCH RESULT
// ============================================

export interface ChargerSearchItem
  extends ChargerDetails {
  distanceKm: number | null;
}

// ============================================
// SORTING
// ============================================

export const CHARGER_SORT_OPTIONS = [
  'name',
  'operator',
  'distance',
  'power',
] as const;

export type ChargerSortBy =
  (typeof CHARGER_SORT_OPTIONS)[number];

export type SortDirection =
  | 'asc'
  | 'desc';

// ============================================
// SEARCH PARAMETERS
// ============================================

export interface ChargerSearchQuery {
  countryCode?: SupportedCountry;

  search?: string;

  city?: string;

  latitude?: number;

  longitude?: number;

  radiusKm?: number;

  operator?: string;

  operators?: readonly string[];

  accessCategories?:
    readonly ChargerAccessCategory[];

  connectorType?: string;

  minPowerKw?: number;

  sortBy?: ChargerSortBy;

  sortDirection?: SortDirection;

  limit?: number;

  offset?: number;
}

// ============================================
// PAGINATED CHARGER RESPONSE
// ============================================

export interface ChargerSearchResponse {
  chargers: ChargerSearchItem[];

  total: number;

  limit: number;

  offset: number;
}

// ============================================
// FILTER OPTIONS
// ============================================

export interface ChargerConnectorFilter {
  connectorType: string;

  stationCount: number;

  maximumPowerKw: number | null;
}

export interface ChargerOperatorFilter {
  operator: string;

  stationCount: number;
}

export interface ChargerAccessFilter {
  category: ChargerAccessCategory;

  stationCount: number;
}

export interface ChargerFiltersResponse {
  countryCode: string;

  stationCount: number;

  connectorTypes: ChargerConnectorFilter[];

  operators: ChargerOperatorFilter[];

  accessCategories: ChargerAccessFilter[];
}

// ============================================
// NEARBY CHARGERS
// ============================================

export interface NearbyChargersQuery
  extends Coordinates {
  countryCode?: SupportedCountry;

  radiusKm?: number;

  limit?: number;

  operators?: readonly string[];

  accessCategories?:
    readonly ChargerAccessCategory[];

  connectorType?: string;

  minPowerKw?: number;
}

export interface NearbyChargersResponse {
  countryCode: string;

  origin: Coordinates;

  radiusKm: number;

  candidateLimit: number;

  candidateCount: number;

  distanceType: 'straight_line';

  chargers: ChargerSearchItem[];
}

// ============================================
// ACCESS CATEGORY LABELS
// ============================================

export const CHARGER_ACCESS_LABELS:
  Readonly<Record<ChargerAccessCategory, string>> = {
    public: 'Public',

    membership: 'Members only',

    prior_notice: 'Prior arrangement',

    restricted: 'Restricted',

    unknown: 'Unknown access',
  };

// ============================================
// ACCESS CATEGORY COLOURS
// ============================================

export const CHARGER_ACCESS_COLOURS:
  Readonly<Record<ChargerAccessCategory, string>> = {
    public: 'var(--access-public)',

    membership: 'var(--access-membership)',

    prior_notice: 'var(--access-prior-notice)',

    restricted: 'var(--access-restricted)',

    unknown: 'var(--access-unknown)',
  };

// ============================================
// ACCESS CATEGORY SYMBOLS
// ============================================

export const CHARGER_ACCESS_SYMBOLS:
  Readonly<Record<ChargerAccessCategory, string>> = {
    public: '●',

    membership: '■',

    prior_notice: '◆',

    restricted: '×',

    unknown: '?',
  };

// ============================================
// BOOKING ELIGIBILITY LABELS
// ============================================

export const BOOKING_ELIGIBILITY_LABELS:
  Readonly<Record<BookingEligibility, string>> = {
    allowed: 'Reservation allowed',

    confirmation_required:
      'Access confirmation required',

    unavailable: 'Reservation unavailable',
  };

// ============================================
// PAGINATION CONFIGURATION
// ============================================

export const CHARGER_PAGINATION = {
  defaultPageSize: 20,

  maximumPageSize: 100,

  nearbyDefaultLimit: 20,

  nearbyMaximumLimit: 50,

  defaultRadiusKm: 50,

  maximumRadiusKm: 500,
} as const;
