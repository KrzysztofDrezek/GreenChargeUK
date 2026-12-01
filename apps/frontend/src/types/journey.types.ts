
import type {
  ChargerAccessCategory,
} from './charger.types';

import type {
  SelectedLocation,
} from './geocoding.types';

// ============================================
// JOURNEY TYPES
// ============================================

export type JourneyCountry = 'GB';

export type JourneyLocationSource =
  | 'geocoding'
  | 'gps'
  | 'map';

export type JourneyOptimisation =
  | 'fastest'
  | 'greenest'
  | 'balanced'
  | 'preferred_operators';

export type JourneyStatus =
  | 'complete'
  | 'partial'
  | 'infeasible';

export type JourneyForecastStatus =
  | 'complete'
  | 'partial'
  | 'unavailable';

export type JourneyRequestStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

export type JourneyRouteCoordinate = [
  longitude: number,
  latitude: number,
];

// ============================================
// LOCATIONS
// ============================================

export interface JourneyCoordinates {
  latitude: number;

  longitude: number;
}

export interface JourneyLocation
  extends JourneyCoordinates {
  id: string;

  displayName: string;

  countryCode: string | null;

  source: JourneyLocationSource;
}

export interface JourneyWaypoint
  extends JourneyLocation {
  stopDurationMinutes?: number;
}

export interface JourneyWaypointInput {
  id: string;

  location: SelectedLocation | null;

  stopDurationMinutes: number;
}

// ============================================
// VEHICLE CONFIGURATION
// ============================================

export interface JourneyVehicle {
  batteryCapacityKwh: number;

  estimatedRangeKm: number;

  startingSocPercentage: number;

  minimumSocPercentage: number;

  targetSocPercentage: number;

  maximumChargingPowerKw: number;

  connectorTypes: string[];

  chargingEfficiencyPercentage?: number;
}

// ============================================
// JOURNEY PREFERENCES
// ============================================

export interface JourneyPreferences {
  optimisation: JourneyOptimisation;

  preferredOperators?: string[];

  preferredOperatorsOnly?: boolean;

  allowMembershipChargers?: boolean;

  allowPriorArrangementChargers?: boolean;

  allowRestrictedChargers?: boolean;

  corridorRadiusKm?: number;

  maximumDetourMinutes?: number;

  minimumChargingPowerKw?: number;

  maximumGreenWaitingMinutes?: number;
}

// ============================================
// API REQUEST
// ============================================

export interface JourneyPlanRequest {
  countryCode: JourneyCountry;

  origin: JourneyLocation;

  destination: JourneyLocation;

  waypoints?: JourneyWaypoint[];

  departureAt: string;

  vehicle: JourneyVehicle;

  preferences: JourneyPreferences;
}

// ============================================
// FRONTEND FORM STATE
// ============================================

export interface JourneyFormValues {
  countryCode: JourneyCountry;

  origin: SelectedLocation | null;

  destination: SelectedLocation | null;

  waypoints: JourneyWaypointInput[];

  departureAt: string;

  vehicle: JourneyVehicle;

  preferences: JourneyPreferences;
}

export interface JourneyValidationIssue {
  field: string;

  message: string;
}

// ============================================
// ROAD ROUTING
// ============================================

export interface JourneyRoadLeg {
  index: number;

  origin: JourneyCoordinates;

  destination: JourneyCoordinates;

  distanceMeters: number;

  distanceKm: number;

  durationSeconds: number;

  durationMinutes: number;
}

export interface JourneyRouteGeometry {
  type: 'LineString';

  coordinates: JourneyRouteCoordinate[];
}

export interface JourneyRoadRoute {
  provider: 'osrm';

  distanceMeters: number;

  distanceKm: number;

  durationSeconds: number;

  durationMinutes: number;

  geometry: JourneyRouteGeometry;

  legs: JourneyRoadLeg[];

  liveTrafficIncluded: false;
}

// ============================================
// COMPATIBLE CHARGERS
// ============================================

export interface JourneyCompatibleConnector {
  connectorType: string;

  stationPowerKw: number;

  effectivePowerKw: number;
}

export interface JourneyChargerCandidate
  extends JourneyCoordinates {
  chargerId: string;

  chargerName: string;

  operator: string | null;

  address: string | null;

  city: string | null;

  postcode: string | null;

  accessCategory: ChargerAccessCategory;

  requiresAccessConfirmation: boolean;

  isPreferredOperator: boolean;

  compatibleConnectors:
    JourneyCompatibleConnector[];

  maximumCompatiblePowerKw: number;

  distanceAlongRouteKm: number;

  distanceFromRouteKm: number;

  routeSegmentIndex: number;

  estimatedDetourDistanceKm: number | null;

  estimatedDetourMinutes: number | null;

  reportedChargingCost: string | null;
}

// ============================================
// BATTERY MODEL
// ============================================

export interface JourneyBatteryModel {
  batteryCapacityKwh: number;

  estimatedConsumptionKwhPerKm: number;

  estimatedConsumptionKwhPer100Km: number;

  startingEnergyKwh: number;

  minimumEnergyKwh: number;

  targetEnergyKwh: number;

  chargingEfficiencyPercentage: number;
}

export interface JourneyBatteryState {
  energyKwh: number;

  socPercentage: number;

  estimatedRemainingRangeKm: number;

  reserveMaintained: boolean;
}

// ============================================
// CHARGING ESTIMATES
// ============================================

export interface JourneyChargingEstimate {
  arrivalSocPercentage: number;

  departureSocPercentage: number;

  energyAddedToBatteryKwh: number;

  estimatedGridEnergyKwh: number;

  chargerPowerKw: number;

  vehiclePowerLimitKw: number;

  effectiveChargingPowerKw: number;

  chargingEfficiencyPercentage: number;

  estimatedChargingMinutes: number;

  taperIncluded: boolean;
}

// ============================================
// ENERGY FORECAST
// ============================================

export interface JourneyEnergyForecast {
  status: JourneyForecastStatus;

  from: string;

  to: string;

  averageCleanEnergyPercentage:
    number | null;

  coveragePercentage: number;

  expectedIntervals: number;

  availableIntervals: number;

  fetchedAt: string | null;
}

// ============================================
// CHARGING STOPS
// ============================================

export interface JourneyChargingStop {
  index: number;

  charger: JourneyChargerCandidate;

  arrivalAt: string;

  chargingStartsAt: string;

  chargingEndsAt: string;

  departureAt: string;

  distanceFromPreviousStopKm: number;

  drivingMinutesFromPreviousStop: number;

  detourDistanceKm: number;

  detourMinutes: number;

  waitingMinutes: number;

  batteryOnArrival: JourneyBatteryState;

  batteryOnDeparture: JourneyBatteryState;

  charging: JourneyChargingEstimate;

  energyForecast: JourneyEnergyForecast;

  simulatedReservationAvailable: boolean;

  liveAvailabilityVerified: false;
}

// ============================================
// JOURNEY TIMELINE
// ============================================

export type JourneyTimelineEventType =
  | 'departure'
  | 'driving'
  | 'waypoint'
  | 'waiting'
  | 'charging'
  | 'arrival';

export interface JourneyTimelineEvent {
  id: string;

  type: JourneyTimelineEventType;

  title: string;

  startsAt: string;

  endsAt: string;

  durationMinutes: number;

  location: JourneyCoordinates | null;

  chargerId: string | null;

  distanceKm: number | null;

  batteryAtStart: JourneyBatteryState | null;

  batteryAtEnd: JourneyBatteryState | null;
}

// ============================================
// JOURNEY SUMMARY
// ============================================

export interface JourneySummary {
  departureAt: string;

  estimatedArrivalAt: string | null;

  originalDistanceKm: number;

  plannedDistanceKm: number | null;

  additionalDistanceKm: number;

  drivingMinutes: number;

  chargingMinutes: number;

  waitingMinutes: number;

  waypointMinutes: number;

  totalJourneyMinutes: number | null;

  chargingStopCount: number;

  estimatedDrivingEnergyKwh: number;

  estimatedChargingEnergyKwh: number;

  estimatedGridEnergyKwh: number;

  startingSocPercentage: number;

  arrivalSocPercentage: number | null;

  minimumObservedSocPercentage: number;

  reserveMaintained: boolean;

  destinationReachable: boolean;

  averageChargingCleanEnergyPercentage:
    number | null;

  forecastCoveragePercentage:
    number | null;

  preferredOperatorStopCount: number;
}

// ============================================
// WARNINGS
// ============================================

export type JourneyWarningSeverity =
  | 'info'
  | 'warning'
  | 'critical';

export type JourneyWarningCode =
  | 'NO_COMPATIBLE_CHARGERS'
  | 'INSUFFICIENT_STARTING_CHARGE'
  | 'INSUFFICIENT_CHARGER_COVERAGE'
  | 'DESTINATION_NOT_REACHABLE'
  | 'BATTERY_RESERVE_NOT_MAINTAINED'
  | 'CHARGER_POWER_UNKNOWN'
  | 'ACCESS_CONFIRMATION_REQUIRED'
  | 'DETOUR_ESTIMATE_UNAVAILABLE'
  | 'ROUTE_PROVIDER_UNAVAILABLE'
  | 'ENERGY_FORECAST_PARTIAL'
  | 'ENERGY_FORECAST_UNAVAILABLE'
  | 'FORECAST_OUTSIDE_SUPPORTED_RANGE'
  | 'OPTIMISATION_FALLBACK'
  | 'PREFERRED_OPERATORS_UNAVAILABLE'
  | 'PRICE_NOT_VERIFIED'
  | 'LIVE_AVAILABILITY_NOT_VERIFIED'
  | 'LIVE_TRAFFIC_NOT_INCLUDED'
  | 'ESTIMATED_BATTERY_CONSUMPTION';

export interface JourneyWarning {
  code: JourneyWarningCode;

  message: string;

  severity: JourneyWarningSeverity;

  chargerId?: string;
}

// ============================================
// API RESPONSE
// ============================================

export interface JourneyPlanResponse {
  status: JourneyStatus;

  countryCode: JourneyCountry;

  optimisationRequested:
    JourneyOptimisation;

  optimisationApplied:
    JourneyOptimisation;

  origin: JourneyLocation;

  destination: JourneyLocation;

  waypoints: JourneyWaypoint[];

  vehicle: JourneyVehicle;

  batteryModel: JourneyBatteryModel;

  originalRoute: JourneyRoadRoute;

  plannedRoute: JourneyRoadRoute | null;

  candidates: JourneyChargerCandidate[];

  chargingStops: JourneyChargingStop[];

  timeline: JourneyTimelineEvent[];

  summary: JourneySummary;

  warnings: JourneyWarning[];

  calculatedAt: string;

  simulatedReservations: true;

  liveTrafficIncluded: false;

  liveChargerAvailabilityIncluded: false;
}

// ============================================
// API ERROR CODES
// ============================================

export type JourneyErrorCode =
  | 'INVALID_JOURNEY_REQUEST'
  | 'INVALID_JOURNEY_LOCATION'
  | 'INVALID_VEHICLE_CONFIGURATION'
  | 'INVALID_JOURNEY_PREFERENCES'
  | 'INVALID_DEPARTURE_TIME'
  | 'UNSUPPORTED_JOURNEY_COUNTRY'
  | 'TOO_MANY_WAYPOINTS'
  | 'ROUTE_TOO_LONG'
  | 'JOURNEY_ROUTE_NOT_FOUND'
  | 'JOURNEY_ROUTING_UNAVAILABLE'
  | 'JOURNEY_ROUTING_TIMEOUT'
  | 'JOURNEY_RATE_LIMITED'
  | 'JOURNEY_DATABASE_ERROR'
  | 'INVALID_ROUTING_RESPONSE'
  | 'JOURNEY_INTERNAL_ERROR';

// ============================================
// SUPPORTED LIMITS
// ============================================

export const JOURNEY_LIMITS = {
  maximumWaypoints: 5,

  maximumWaypointDurationMinutes: 720,

  minimumBatteryCapacityKwh: 10,

  maximumBatteryCapacityKwh: 300,

  minimumEstimatedRangeKm: 50,

  maximumEstimatedRangeKm: 1500,

  minimumStartingSocPercentage: 1,

  maximumStartingSocPercentage: 100,

  minimumReservePercentage: 5,

  maximumReservePercentage: 50,

  minimumTargetSocPercentage: 20,

  maximumTargetSocPercentage: 100,

  minimumVehicleChargingPowerKw: 1,

  maximumVehicleChargingPowerKw: 500,

  minimumChargingEfficiencyPercentage: 70,

  maximumChargingEfficiencyPercentage: 100,

  minimumCorridorRadiusKm: 1,

  maximumCorridorRadiusKm: 50,

  minimumDetourMinutes: 0,

  maximumDetourMinutes: 60,

  maximumGreenWaitingMinutes: 180,

  maximumRouteDistanceKm: 2000,

  maximumChargingStops: 20,

  maximumConnectorTypes: 10,

  maximumCandidates: 250,

  maximumDepartureDaysAhead: 365,
} as const;

// ============================================
// DEFAULT CONFIGURATION
// ============================================

export const JOURNEY_DEFAULTS = {
  batteryCapacityKwh: 60,

  estimatedRangeKm: 400,

  startingSocPercentage: 80,

  minimumSocPercentage: 15,

  targetSocPercentage: 80,

  maximumChargingPowerKw: 150,

  chargingEfficiencyPercentage: 90,

  corridorRadiusKm: 10,

  maximumDetourMinutes: 20,

  minimumChargingPowerKw: 50,

  maximumGreenWaitingMinutes: 30,

  chargingTaperThresholdPercentage: 80,

  chargingTaperPowerFactor: 0.5,

  optimisation: 'balanced',

  preferredOperatorsOnly: false,

  allowMembershipChargers: false,

  allowPriorArrangementChargers: false,

  allowRestrictedChargers: false,
} as const;

// ============================================
// FRONTEND OPTIONS
// ============================================

export const JOURNEY_OPTIMISATIONS = [
  'fastest',
  'greenest',
  'balanced',
  'preferred_operators',
] as const satisfies
  readonly JourneyOptimisation[];

export const JOURNEY_OPTIMISATION_LABELS:
  Record<JourneyOptimisation, string> = {
    fastest: 'Fastest journey',

    greenest: 'Greenest charging',

    balanced: 'Balanced journey',

    preferred_operators:
      'Preferred charging operators',
  };

export const JOURNEY_OPTIMISATION_DESCRIPTIONS:
  Record<JourneyOptimisation, string> = {
    fastest:
      'Prioritise shorter estimated travel and charging times.',

    greenest:
      'Prioritise charging periods with a higher forecast share of clean energy.',

    balanced:
      'Balance travel time, charging time and forecast clean energy.',

    preferred_operators:
      'Prioritise compatible chargers operated by your preferred networks.',
  };

export const JOURNEY_STATUS_LABELS:
  Record<JourneyStatus, string> = {
    complete: 'Journey planned',

    partial: 'Journey planned with limitations',

    infeasible: 'Journey not feasible',
  };

export const JOURNEY_CONNECTOR_OPTIONS = [
  {
    value: 'CCS2',
    label: 'CCS Type 2',
  },
  {
    value: 'CCS1',
    label: 'CCS Type 1',
  },
  {
    value: 'CHAdeMO',
    label: 'CHAdeMO',
  },
  {
    value: 'Type 2',
    label: 'Type 2',
  },
  {
    value: 'Type 1',
    label: 'Type 1 (J1772)',
  },
  {
    value: 'NACS',
    label: 'NACS',
  },
] as const;

export const JOURNEY_CORRIDOR_OPTIONS = [
  1,
  5,
  10,
  15,
  20,
  30,
  50,
] as const;

export const JOURNEY_DETOUR_OPTIONS = [
  0,
  5,
  10,
  15,
  20,
  30,
  45,
  60,
] as const;

export const JOURNEY_POWER_OPTIONS = [
  0,
  7,
  11,
  22,
  50,
  75,
  100,
  150,
  175,
  250,
  300,
  350,
  500,
] as const;

export const JOURNEY_GREEN_WAITING_OPTIONS = [
  0,
  15,
  30,
  45,
  60,
  90,
  120,
  180,
] as const;

// ============================================
// FRONTEND REQUEST TIMEOUT
// ============================================

export const JOURNEY_API_TIMEOUT_MS =
  120_000;

// ============================================
// DEFAULT STATE FACTORIES
// ============================================

export function createDefaultJourneyVehicle():
  JourneyVehicle {
  return {
    batteryCapacityKwh:
      JOURNEY_DEFAULTS.batteryCapacityKwh,

    estimatedRangeKm:
      JOURNEY_DEFAULTS.estimatedRangeKm,

    startingSocPercentage:
      JOURNEY_DEFAULTS.startingSocPercentage,

    minimumSocPercentage:
      JOURNEY_DEFAULTS.minimumSocPercentage,

    targetSocPercentage:
      JOURNEY_DEFAULTS.targetSocPercentage,

    maximumChargingPowerKw:
      JOURNEY_DEFAULTS.maximumChargingPowerKw,

    connectorTypes: ['CCS2'],

    chargingEfficiencyPercentage:
      JOURNEY_DEFAULTS.chargingEfficiencyPercentage,
  };
}

export function createDefaultJourneyPreferences(
  preferredOperators: readonly string[] = [],
): JourneyPreferences {
  return {
    optimisation:
      JOURNEY_DEFAULTS.optimisation,

    preferredOperators: [
      ...preferredOperators,
    ],

    preferredOperatorsOnly:
      JOURNEY_DEFAULTS.preferredOperatorsOnly,

    allowMembershipChargers:
      JOURNEY_DEFAULTS.allowMembershipChargers,

    allowPriorArrangementChargers:
      JOURNEY_DEFAULTS.allowPriorArrangementChargers,

    allowRestrictedChargers:
      JOURNEY_DEFAULTS.allowRestrictedChargers,

    corridorRadiusKm:
      JOURNEY_DEFAULTS.corridorRadiusKm,

    maximumDetourMinutes:
      JOURNEY_DEFAULTS.maximumDetourMinutes,

    minimumChargingPowerKw:
      JOURNEY_DEFAULTS.minimumChargingPowerKw,

    maximumGreenWaitingMinutes:
      JOURNEY_DEFAULTS.maximumGreenWaitingMinutes,
  };
}

export function createDefaultJourneyDeparture():
  string {
  const departure =
    new Date(Date.now() + 30 * 60 * 1000);

  departure.setUTCSeconds(0, 0);

  const minutes = departure.getUTCMinutes();

  const roundedMinutes =
    Math.ceil(minutes / 5) * 5;

  departure.setUTCMinutes(roundedMinutes);

  return departure.toISOString();
}

export function createDefaultJourneyForm(
  preferredOperators: readonly string[] = [],
): JourneyFormValues {
  return {
    countryCode: 'GB',

    origin: null,

    destination: null,

    waypoints: [],

    departureAt:
      createDefaultJourneyDeparture(),

    vehicle:
      createDefaultJourneyVehicle(),

    preferences:
      createDefaultJourneyPreferences(
        preferredOperators,
      ),
  };
}

// ============================================
// LOCATION CONVERSION
// ============================================

export function toJourneyLocation(
  location: SelectedLocation,
): JourneyLocation {
  return {
    id: location.id,

    displayName: location.displayName,

    latitude: location.latitude,

    longitude: location.longitude,

    countryCode: location.countryCode,

    source: location.source,
  };
}
