
import type {
  ChargerAccessCategory,
} from '../services/charger-access.service.js';

export const CHARGER_DATA_SOURCE = 'open_charge_map' as const;

export const CHARGER_COUNTRY_CODE = 'GB';

export const CHARGER_IMPORT_LIMIT = 100;

export const KM_PER_MILE = 1.609344;

export const CHARGER_SORT_FIELDS = [
  'name',
  'operator',
  'distance',
  'power',
] as const;

export const CHARGER_SORT_DIRECTIONS = [
  'asc',
  'desc',
] as const;

export type ChargerDataSource =
  typeof CHARGER_DATA_SOURCE;

export type CountryCode = string;

export type DistanceUnit = 'km' | 'mi';

export type ChargerSortField =
  typeof CHARGER_SORT_FIELDS[number];

export type ChargerSortDirection =
  typeof CHARGER_SORT_DIRECTIONS[number];

// ============================================
// CHARGER CONNECTORS
// ============================================

export interface ChargerConnectorInput {
  connectorType: string;

  powerKw: number | null;

  quantity: number | null;

  currentType: string | null;
}

export interface ChargerConnector
  extends ChargerConnectorInput {
  id: string;

  chargerId: string;
}

// ============================================
// CHARGER IMPORT MODEL
// ============================================

export interface ChargerImportInput {
  externalId: number;

  name: string;

  operator: string | null;

  address: string | null;

  city: string | null;

  postcode: string | null;

  countryCode: CountryCode;

  latitude: number;

  longitude: number;

  numberOfPoints: number | null;

  usageType: string | null;

  usageCost: string | null;

  source: ChargerDataSource;

  connectors: ChargerConnectorInput[];
}

// ============================================
// CHARGER DATABASE MODEL
// ============================================

export interface Charger
  extends Omit<ChargerImportInput, 'connectors'> {
  id: string;

  lastSyncedAt: string;

  createdAt: string;

  connectors: ChargerConnector[];
}

export interface ChargerWithDistance
  extends Charger {
  distanceKm: number | null;
}

// ============================================
// SHARED CHARGER FILTERS
// ============================================

export interface ChargerFilters {
  countryCode?: CountryCode;

  operator?: string;

  operators?: string[];

  accessCategories?: ChargerAccessCategory[];

  connectorType?: string;

  minPowerKw?: number;
}

// ============================================
// CHARGER SEARCH
// ============================================

export interface ChargerSearchQuery
  extends ChargerFilters {
  search?: string;

  city?: string;

  latitude?: number;

  longitude?: number;

  radiusKm?: number;

  sortBy?: ChargerSortField;

  sortDirection?: ChargerSortDirection;

  limit?: number;

  offset?: number;
}

export interface ChargerSearchResult {
  chargers: ChargerWithDistance[];

  total: number;

  limit: number;

  offset: number;
}

// ============================================
// CHARGER IMPORT OPTIONS
// ============================================

export interface ChargerImportOptions {
  countryCode?: CountryCode;

  limit?: number;

  latitude?: number;

  longitude?: number;

  radiusKm?: number;
}

export interface ChargerImportResult {
  source: ChargerDataSource;

  countryCode: CountryCode;

  received: number;

  accepted: number;

  skipped: number;

  inserted: number;

  updated: number;

  connectorsImported: number;

  importedAt: string;
}

// ============================================
// USER CHARGING PREFERENCES
// ============================================

export interface ChargerPreferences {
  preferredOperators: string[];

  prioritisePreferredOperators: boolean;
}
