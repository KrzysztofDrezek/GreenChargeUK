
import {
  apiClient,
  ApiClientError,
} from './api.client';

import {
  JOURNEY_API_TIMEOUT_MS,
  JOURNEY_LIMITS,
  JOURNEY_DEFAULTS,
  JOURNEY_OPTIMISATIONS,
  toJourneyLocation,
} from '../types/journey.types';

import type {
  JourneyFormValues,
  JourneyLocation,
  JourneyPlanRequest,
  JourneyPlanResponse,
  JourneyValidationIssue,
  JourneyVehicle,
  JourneyPreferences,
} from '../types/journey.types';

// ============================================
// REQUEST OPTIONS
// ============================================

export interface JourneyRequestOptions {
  signal?: AbortSignal;

  timeoutMs?: number;
}

// ============================================
// NUMERIC VALIDATION
// ============================================

function isNumberInRange(
  value: number,
  minimum: number,
  maximum: number,
): boolean {
  return (
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function addNumericIssue(
  issues: JourneyValidationIssue[],

  field: string,

  value: number,

  minimum: number,

  maximum: number,

  label: string,
): void {
  if (
    !isNumberInRange(
      value,
      minimum,
      maximum,
    )
  ) {
    issues.push({
      field,

      message:
        `${label} must be between ${minimum} and ${maximum}.`,
    });
  }
}

// ============================================
// LOCATION VALIDATION
// ============================================

function validateLocation(
  location: JourneyLocation,

  field: string,

  issues: JourneyValidationIssue[],
): void {
  if (
    !location.id.trim() ||
    location.id.length > 200
  ) {
    issues.push({
      field: `${field}.id`,

      message: 'Invalid location identifier.',
    });
  }

  if (
    !location.displayName.trim() ||
    location.displayName.length > 300
  ) {
    issues.push({
      field: `${field}.displayName`,

      message: 'Invalid location name.',
    });
  }

  if (
    !isNumberInRange(
      location.latitude,
      -90,
      90,
    ) ||
    !isNumberInRange(
      location.longitude,
      -180,
      180,
    )
  ) {
    issues.push({
      field,

      message:
        'The location contains invalid coordinates.',
    });
  }

  if (
    location.countryCode !== null &&
    location.countryCode !== 'GB'
  ) {
    issues.push({
      field: `${field}.countryCode`,

      message:
        'Journey planning currently supports UK locations only.',
    });
  }

  if (
    ![
      'geocoding',
      'gps',
      'map',
    ].includes(location.source)
  ) {
    issues.push({
      field: `${field}.source`,

      message: 'Invalid location source.',
    });
  }
}

// ============================================
// VEHICLE VALIDATION
// ============================================

export function validateJourneyVehicle(
  vehicle: JourneyVehicle,
): JourneyValidationIssue[] {
  const issues: JourneyValidationIssue[] = [];

  addNumericIssue(
    issues,

    'vehicle.batteryCapacityKwh',

    vehicle.batteryCapacityKwh,

    JOURNEY_LIMITS.minimumBatteryCapacityKwh,

    JOURNEY_LIMITS.maximumBatteryCapacityKwh,

    'Battery capacity',
  );

  addNumericIssue(
    issues,

    'vehicle.estimatedRangeKm',

    vehicle.estimatedRangeKm,

    JOURNEY_LIMITS.minimumEstimatedRangeKm,

    JOURNEY_LIMITS.maximumEstimatedRangeKm,

    'Estimated vehicle range',
  );

  addNumericIssue(
    issues,

    'vehicle.startingSocPercentage',

    vehicle.startingSocPercentage,

    JOURNEY_LIMITS.minimumStartingSocPercentage,

    JOURNEY_LIMITS.maximumStartingSocPercentage,

    'Starting battery level',
  );

  addNumericIssue(
    issues,

    'vehicle.minimumSocPercentage',

    vehicle.minimumSocPercentage,

    JOURNEY_LIMITS.minimumReservePercentage,

    JOURNEY_LIMITS.maximumReservePercentage,

    'Minimum battery reserve',
  );

  addNumericIssue(
    issues,

    'vehicle.targetSocPercentage',

    vehicle.targetSocPercentage,

    JOURNEY_LIMITS.minimumTargetSocPercentage,

    JOURNEY_LIMITS.maximumTargetSocPercentage,

    'Target battery level',
  );

  addNumericIssue(
    issues,

    'vehicle.maximumChargingPowerKw',

    vehicle.maximumChargingPowerKw,

    JOURNEY_LIMITS.minimumVehicleChargingPowerKw,

    JOURNEY_LIMITS.maximumVehicleChargingPowerKw,

    'Maximum charging power',
  );

  addNumericIssue(
    issues,

    'vehicle.chargingEfficiencyPercentage',

    vehicle.chargingEfficiencyPercentage ??
      JOURNEY_DEFAULTS.chargingEfficiencyPercentage,

    JOURNEY_LIMITS.minimumChargingEfficiencyPercentage,

    JOURNEY_LIMITS.maximumChargingEfficiencyPercentage,

    'Charging efficiency',
  );

  if (
    vehicle.targetSocPercentage <=
    vehicle.minimumSocPercentage
  ) {
    issues.push({
      field: 'vehicle.targetSocPercentage',

      message:
        'The target battery level must be higher than the minimum reserve.',
    });
  }

  if (
    vehicle.connectorTypes.length === 0 ||
    vehicle.connectorTypes.length >
      JOURNEY_LIMITS.maximumConnectorTypes
  ) {
    issues.push({
      field: 'vehicle.connectorTypes',

      message:
        'Select at least one compatible connector type.',
    });
  }

  if (
    vehicle.connectorTypes.some(
      (connector) =>
        !connector.trim() ||
        connector.length > 100,
    )
  ) {
    issues.push({
      field: 'vehicle.connectorTypes',

      message:
        'One or more connector types are invalid.',
    });
  }

  return issues;
}

// ============================================
// PREFERENCES VALIDATION
// ============================================

export function validateJourneyPreferences(
  preferences: JourneyPreferences,

  vehicle: JourneyVehicle,
): JourneyValidationIssue[] {
  const issues: JourneyValidationIssue[] = [];

  if (
    !JOURNEY_OPTIMISATIONS.includes(
      preferences.optimisation,
    )
  ) {
    issues.push({
      field: 'preferences.optimisation',

      message:
        'Select a supported journey optimisation mode.',
    });
  }

  addNumericIssue(
    issues,

    'preferences.corridorRadiusKm',

    preferences.corridorRadiusKm ??
      JOURNEY_DEFAULTS.corridorRadiusKm,

    JOURNEY_LIMITS.minimumCorridorRadiusKm,

    JOURNEY_LIMITS.maximumCorridorRadiusKm,

    'Charger search corridor',
  );

  addNumericIssue(
    issues,

    'preferences.maximumDetourMinutes',

    preferences.maximumDetourMinutes ??
      JOURNEY_DEFAULTS.maximumDetourMinutes,

    JOURNEY_LIMITS.minimumDetourMinutes,

    JOURNEY_LIMITS.maximumDetourMinutes,

    'Maximum detour time',
  );

  addNumericIssue(
    issues,

    'preferences.minimumChargingPowerKw',

    preferences.minimumChargingPowerKw ??
      JOURNEY_DEFAULTS.minimumChargingPowerKw,

    0,

    vehicle.maximumChargingPowerKw,

    'Minimum charging power',
  );

  addNumericIssue(
    issues,

    'preferences.maximumGreenWaitingMinutes',

    preferences.maximumGreenWaitingMinutes ??
      JOURNEY_DEFAULTS.maximumGreenWaitingMinutes,

    0,

    JOURNEY_LIMITS.maximumGreenWaitingMinutes,

    'Maximum green charging waiting time',
  );

  const preferredOperators =
    preferences.preferredOperators ?? [];

  if (
    preferences.preferredOperatorsOnly &&
    !preferredOperators.some(
      (operator) => operator.trim(),
    )
  ) {
    issues.push({
      field: 'preferences.preferredOperators',

      message:
        'Select at least one preferred charging operator.',
    });
  }

  if (
    preferredOperators.length > 50 ||
    preferredOperators.some(
      (operator) =>
        !operator.trim() ||
        operator.length > 150,
    )
  ) {
    issues.push({
      field: 'preferences.preferredOperators',

      message:
        'The preferred operator selection is invalid.',
    });
  }

  return issues;
}

// ============================================
// DEPARTURE VALIDATION
// ============================================

function validateDeparture(
  departureAt: string,

  issues: JourneyValidationIssue[],

  now: number,
): void {
  const departure =
    Date.parse(departureAt);

  const hasTimezone =
    /(?:Z|[+-]\d{2}:\d{2})$/i.test(
      departureAt,
    );

  if (
    !Number.isFinite(departure) ||
    !hasTimezone
  ) {
    issues.push({
      field: 'departureAt',

      message:
        'Select a valid departure date and time.',
    });

    return;
  }

  if (departure < now) {
    issues.push({
      field: 'departureAt',

      message:
        'The departure time cannot be in the past.',
    });

    return;
  }

  const maximumDeparture =
    now +
    JOURNEY_LIMITS.maximumDepartureDaysAhead *
      24 *
      60 *
      60 *
      1000;

  if (departure > maximumDeparture) {
    issues.push({
      field: 'departureAt',

      message:
        `Journeys can be planned up to ${JOURNEY_LIMITS.maximumDepartureDaysAhead} days in advance.`,
    });
  }
}

// ============================================
// COMPLETE REQUEST VALIDATION
// ============================================

export function validateJourneyRequest(
  request: JourneyPlanRequest,

  now = Date.now(),
): JourneyValidationIssue[] {
  const issues: JourneyValidationIssue[] = [];

  if (request.countryCode !== 'GB') {
    issues.push({
      field: 'countryCode',

      message:
        'Journey planning currently supports the United Kingdom only.',
    });
  }

  validateLocation(
    request.origin,
    'origin',
    issues,
  );

  validateLocation(
    request.destination,
    'destination',
    issues,
  );

  const waypoints =
    request.waypoints ?? [];

  if (
    waypoints.length >
    JOURNEY_LIMITS.maximumWaypoints
  ) {
    issues.push({
      field: 'waypoints',

      message:
        `A maximum of ${JOURNEY_LIMITS.maximumWaypoints} intermediate stops is supported.`,
    });
  }

  const locationIds = new Set<string>();

  const locations = [
    request.origin,

    ...waypoints,

    request.destination,
  ];

  for (const location of locations) {
    if (locationIds.has(location.id)) {
      issues.push({
        field: 'locations',

        message:
          'Each journey location must have a unique identifier.',
      });

      break;
    }

    locationIds.add(location.id);
  }

  waypoints.forEach(
    (waypoint, index) => {
      const field = `waypoints.${index}`;

      validateLocation(
        waypoint,
        field,
        issues,
      );

      const duration =
        waypoint.stopDurationMinutes ?? 0;

      if (
        !Number.isInteger(duration) ||
        !isNumberInRange(
          duration,
          0,
          JOURNEY_LIMITS.maximumWaypointDurationMinutes,
        )
      ) {
        issues.push({
          field:
            `${field}.stopDurationMinutes`,

          message:
            'Invalid intermediate stop duration.',
        });
      }
    },
  );

  validateDeparture(
    request.departureAt,
    issues,
    now,
  );

  issues.push(
    ...validateJourneyVehicle(
      request.vehicle,
    ),
  );

  issues.push(
    ...validateJourneyPreferences(
      request.preferences,
      request.vehicle,
    ),
  );

  return issues;
}

// ============================================
// VALIDATION ERROR
// ============================================

function createValidationError(
  issues: JourneyValidationIssue[],
): ApiClientError {
  return new ApiClientError(
    'INVALID_JOURNEY_REQUEST',

    'Please review the journey configuration.',

    400,

    issues,
  );
}

// ============================================
// FORM TO API REQUEST
// ============================================

export function buildJourneyRequest(
  form: JourneyFormValues,
): JourneyPlanRequest {
  const issues: JourneyValidationIssue[] = [];

  if (!form.origin) {
    issues.push({
      field: 'origin',

      message:
        'Select a confirmed starting location.',
    });
  }

  if (!form.destination) {
    issues.push({
      field: 'destination',

      message:
        'Select a confirmed destination.',
    });
  }

  form.waypoints.forEach(
    (waypoint, index) => {
      if (!waypoint.location) {
        issues.push({
          field: `waypoints.${index}`,

          message:
            'Select a confirmed intermediate location.',
        });
      }
    },
  );

  if (
    issues.length > 0 ||
    !form.origin ||
    !form.destination
  ) {
    throw createValidationError(issues);
  }

  const request: JourneyPlanRequest = {
    countryCode: form.countryCode,

    origin: toJourneyLocation(
      form.origin,
    ),

    destination: toJourneyLocation(
      form.destination,
    ),

    waypoints: form.waypoints.flatMap(
      (waypoint) =>
        waypoint.location
          ? [
              {
                ...toJourneyLocation(
                  waypoint.location,
                ),

                stopDurationMinutes:
                  waypoint.stopDurationMinutes,
              },
            ]
          : [],
    ),

    departureAt: form.departureAt,

    vehicle: {
      ...form.vehicle,

      connectorTypes: [
        ...new Set(
          form.vehicle.connectorTypes.map(
            (connector) => connector.trim(),
          ),
        ),
      ],
    },

    preferences: {
      ...form.preferences,

      preferredOperators: [
        ...new Set(
          (
            form.preferences.preferredOperators ??
            []
          )
            .map(
              (operator) => operator.trim(),
            )
            .filter(Boolean),
        ),
      ],
    },
  };

  const validationIssues =
    validateJourneyRequest(request);

  if (validationIssues.length > 0) {
    throw createValidationError(
      validationIssues,
    );
  }

  return request;
}

// ============================================
// FORM VALIDATION
// ============================================

export function validateJourneyForm(
  form: JourneyFormValues,
): JourneyValidationIssue[] {
  try {
    buildJourneyRequest(form);

    return [];
  } catch (error: unknown) {
    if (error instanceof ApiClientError) {
      return error.details;
    }

    throw error;
  }
}

// ============================================
// RESPONSE VALIDATION
// ============================================

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isValidRoadRoute(
  value: unknown,
): boolean {
  if (
    !isRecord(value) ||
    value.provider !== 'osrm' ||
    typeof value.distanceKm !== 'number' ||
    !Number.isFinite(value.distanceKm) ||
    value.distanceKm < 0 ||
    typeof value.durationSeconds !== 'number' ||
    !Number.isFinite(value.durationSeconds) ||
    value.durationSeconds < 0 ||
    !Array.isArray(value.legs) ||
    !isRecord(value.geometry)
  ) {
    return false;
  }

  return (
    value.geometry.type === 'LineString' &&
    Array.isArray(value.geometry.coordinates) &&
    value.geometry.coordinates.length >= 2
  );
}

function isValidJourneyResponse(
  value: unknown,
): value is JourneyPlanResponse {
  if (!isRecord(value)) {
    return false;
  }

  if (
    ![
      'complete',
      'partial',
      'infeasible',
    ].some(
      (status) => status === value.status,
    ) ||
    value.countryCode !== 'GB' ||
    !isRecord(value.origin) ||
    !isRecord(value.destination) ||
    !isRecord(value.vehicle) ||
    !isRecord(value.batteryModel) ||
    !isRecord(value.summary) ||
    !Array.isArray(value.waypoints) ||
    !Array.isArray(value.candidates) ||
    !Array.isArray(value.chargingStops) ||
    !Array.isArray(value.timeline) ||
    !Array.isArray(value.warnings)
  ) {
    return false;
  }

  if (
    !isValidRoadRoute(value.originalRoute) ||
    (
      value.plannedRoute !== null &&
      !isValidRoadRoute(value.plannedRoute)
    )
  ) {
    return false;
  }

  if (
    value.status === 'complete' &&
    value.plannedRoute === null
  ) {
    return false;
  }

  if (
    value.simulatedReservations !== true ||
    value.liveTrafficIncluded !== false ||
    value.liveChargerAvailabilityIncluded !== false
  ) {
    return false;
  }

  if (
    typeof value.calculatedAt !== 'string' ||
    !Number.isFinite(
      Date.parse(value.calculatedAt),
    )
  ) {
    return false;
  }

  return (
    typeof value.summary.destinationReachable ===
      'boolean' &&

    typeof value.summary.reserveMaintained ===
      'boolean'
  );
}

// ============================================
// JOURNEY PLANNING API
// ============================================

export async function planJourney(
  request: JourneyPlanRequest,

  options: JourneyRequestOptions = {},
): Promise<JourneyPlanResponse> {
  const issues =
    validateJourneyRequest(request);

  if (issues.length > 0) {
    throw createValidationError(issues);
  }

  const response =
    await apiClient.post<unknown>(
      '/journey/plan',

      request,

      {
        signal: options.signal,

        timeoutMs:
          options.timeoutMs ??
          JOURNEY_API_TIMEOUT_MS,
      },
    );

  if (!isValidJourneyResponse(response)) {
    throw new ApiClientError(
      'INVALID_JOURNEY_RESPONSE',

      'The server returned an invalid journey plan.',

      502,
    );
  }

  return response;
}

// ============================================
// PLAN DIRECTLY FROM FORM
// ============================================

export async function planJourneyFromForm(
  form: JourneyFormValues,

  options: JourneyRequestOptions = {},
): Promise<JourneyPlanResponse> {
  const request =
    buildJourneyRequest(form);

  return planJourney(
    request,
    options,
  );
}

// ============================================
// SERVICE EXPORT
// ============================================

export const journeyApi = {
  planJourney,

  planJourneyFromForm,

  buildRequest: buildJourneyRequest,

  validateForm: validateJourneyForm,

  validateRequest: validateJourneyRequest,

  validateVehicle: validateJourneyVehicle,

  validatePreferences: validateJourneyPreferences,
};
