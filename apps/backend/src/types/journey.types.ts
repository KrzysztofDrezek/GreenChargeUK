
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

export type JourneyRouteCoordinate = [
  longitude: number,
  latitude: number,
];

// ============================================
// LOCATION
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

// ============================================
// ELECTRIC VEHICLE CONFIGURATION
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
// JOURNEY REQUEST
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
// ROUTE GEOMETRY
// ============================================

export interface JourneyRouteGeometry {
  type: 'LineString';

  coordinates: JourneyRouteCoordinate[];
}

export interface JourneyRoadLeg {
  index: number;

  origin: JourneyCoordinates;
  destination: JourneyCoordinates;

  distanceMeters: number;
  distanceKm: number;

  durationSeconds: number;
  durationMinutes: number;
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
// CHARGER ACCESS
// ============================================

export type JourneyChargerAccess =
  | 'public'
  | 'membership'
  | 'prior_notice'
  | 'restricted'
  | 'unknown';

export interface JourneyCompatibleConnector {
  connectorType: string;

  stationPowerKw: number;

  effectivePowerKw: number;
}

// ============================================
// ROUTE CHARGER CANDIDATE
// ============================================

export interface JourneyChargerCandidate
  extends JourneyCoordinates {
  chargerId: string;

  chargerName: string;

  operator: string | null;

  address: string | null;
  city: string | null;
  postcode: string | null;

  accessCategory: JourneyChargerAccess;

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
// BATTERY CALCULATIONS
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
// CHARGING ESTIMATE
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

  averageCleanEnergyPercentage: number | null;

  coveragePercentage: number;

  expectedIntervals: number;

  availableIntervals: number;

  fetchedAt: string | null;
}

// ============================================
// CHARGING STOP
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

  forecastCoveragePercentage: number | null;

  preferredOperatorStopCount: number;
}

// ============================================
// WARNINGS
// ============================================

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

  severity:
    | 'info'
    | 'warning'
    | 'critical';

  chargerId?: string;
}

// ============================================
// JOURNEY RESPONSE
// ============================================

export interface JourneyPlanResponse {
  status: JourneyStatus;

  countryCode: JourneyCountry;

  optimisationRequested: JourneyOptimisation;

  optimisationApplied: JourneyOptimisation;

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
// CONFIGURATION LIMITS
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
// DEFAULT VALUES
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
// OPTIMISATION OPTIONS
// ============================================

export const JOURNEY_OPTIMISATIONS = [
  'fastest',
  'greenest',
  'balanced',
  'preferred_operators',
] as const;

// ============================================
// ERROR CODES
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
