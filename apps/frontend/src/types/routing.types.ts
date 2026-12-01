
import type {
  Coordinates,
  ChargerSearchItem,
  ChargerAccessCategory,
} from './charger.types';

// ============================================
// ROUTING PROVIDERS
// ============================================

export type RoutingProvider = 'osrm';

export type RoutingStatus =
  | 'complete'
  | 'partial'
  | 'fallback'
  | 'empty';

export type TravelStatus =
  | 'available'
  | 'unreachable'
  | 'unavailable';

export type RoutingDistanceType =
  | 'road'
  | 'straight_line';

export type RoutingSortBy =
  | 'duration'
  | 'distance'
  | 'power';

// ============================================
// ROUTE GEOMETRY
// ============================================

// GeoJSON coordinates use longitude first.

export type RouteCoordinate = [
  longitude: number,
  latitude: number,
];

export interface RouteGeometry {
  type: 'LineString';

  coordinates: RouteCoordinate[];
}

// ============================================
// TRAVEL INFORMATION
// ============================================

export interface ChargerTravelInformation {
  status: TravelStatus;

  durationSeconds: number | null;
  durationMinutes: number | null;

  distanceMeters: number | null;
  distanceKm: number | null;
}

export interface RoutedCharger
  extends ChargerSearchItem {
  travel: ChargerTravelInformation;
}

// ============================================
// RECOMMENDED CHARGERS QUERY
// ============================================

export interface RecommendedChargersQuery
  extends Coordinates {
  countryCode?: string;

  radiusKm?: number;

  limit?: number;

  operator?: string;
  operators?: string[];

  accessCategories?: ChargerAccessCategory[];

  connectorType?: string;

  minPowerKw?: number;

  sortBy?: RoutingSortBy;
}

// ============================================
// RECOMMENDED CHARGERS RESPONSE
// ============================================

export interface RecommendedChargersResponse {
  countryCode: string;

  origin: Coordinates;

  radiusKm: number;

  candidateLimit: number;
  candidateCount: number;

  status: RoutingStatus;

  provider: RoutingProvider | null;

  distanceType: RoutingDistanceType;

  requestedCount: number;
  routedCount: number;

  sortBy: RoutingSortBy;

  calculatedAt: string;

  warning: string | null;

  chargers: RoutedCharger[];
}

// ============================================
// SINGLE CHARGER ROUTE QUERY
// ============================================

export interface ChargerRouteQuery
  extends Coordinates {
  chargerId: string;

  chargingStartsAt?: string;

  bufferMinutes?: number;
}

// ============================================
// SINGLE CHARGER ROUTE RESPONSE
// ============================================

export interface ChargerRouteResponse {
  chargerId: string;
  chargerName: string;

  origin: Coordinates;
  destination: Coordinates;

  provider: RoutingProvider;

  durationSeconds: number;
  durationMinutes: number;

  distanceMeters: number;
  distanceKm: number;

  geometry: RouteGeometry;

  chargingStartsAt: string | null;

  suggestedDepartureAt: string | null;

  departureTimePassed: boolean;

  bufferMinutes: number;

  calculatedAt: string;

  liveTrafficIncluded: false;
}

// ============================================
// ROUTING REQUEST STATE
// ============================================

export type RoutingRequestStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

// ============================================
// ROUTING CONFIGURATION
// ============================================

export const ROUTING_LIMITS = {
  defaultRadiusKm: 50,

  minimumRadiusKm: 1,
  maximumRadiusKm: 500,

  defaultCandidateLimit: 20,
  maximumCandidateLimit: 50,

  defaultBufferMinutes: 5,
  minimumBufferMinutes: 0,
  maximumBufferMinutes: 120,
} as const;

// ============================================
// SEARCH RADIUS OPTIONS
// ============================================

export const ROUTING_RADIUS_OPTIONS = [
  5,
  10,
  25,
  50,
  100,
  200,
  500,
] as const;

// ============================================
// DEPARTURE BUFFER OPTIONS
// ============================================

export const DEPARTURE_BUFFER_OPTIONS = [
  0,
  5,
  10,
  15,
  20,
  30,
  45,
  60,
  90,
  120,
] as const;

// ============================================
// ROUTING LABELS
// ============================================

export const ROUTING_SORT_LABELS:
  Record<RoutingSortBy, string> = {
    duration: 'Shortest driving time',
    distance: 'Shortest distance',
    power: 'Highest charging power',
  };

export const ROUTING_STATUS_LABELS:
  Record<RoutingStatus, string> = {
    complete: 'Road routes calculated',
    partial: 'Some road routes unavailable',
    fallback: 'Straight-line estimates',
    empty: 'No matching chargers',
  };

export const TRAVEL_STATUS_LABELS:
  Record<TravelStatus, string> = {
    available: 'Route available',
    unreachable: 'No road route found',
    unavailable: 'Travel information unavailable',
  };

export const ROUTING_DISTANCE_LABELS:
  Record<RoutingDistanceType, string> = {
    road: 'Driving distance',
    straight_line: 'Straight-line distance',
  };

// ============================================
// ROUTING PROVIDER ATTRIBUTION
// ============================================

export const ROUTING_PROVIDER_ATTRIBUTION = {
  name: 'Open Source Routing Machine',

  shortName: 'OSRM',

  website: 'https://project-osrm.org/',

  mapDataWebsite:
    'https://www.openstreetmap.org/copyright',

  attribution:
    'Routing by OSRM. Map data © OpenStreetMap contributors.',

  liveTrafficIncluded: false,
} as const;

// ============================================
// ROUTING INFORMATION
// ============================================

export const ROUTING_INFORMATION = {
  traffic:
    'Driving times are estimates and do not include live traffic conditions.',

  fallback:
    'Straight-line distances are not equivalent to actual driving distances.',

  availability:
    'Route availability does not indicate live charger availability.',

  privacy:
    'Location coordinates are sent to an external routing provider to calculate driving routes.',
} as const;
