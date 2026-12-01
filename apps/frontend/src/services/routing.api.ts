
import {
  apiClient,
  ApiClientError,
} from './api.client';

import {
  isValidLocationCoordinates,
} from './geocoding.api';

import {
  ROUTING_LIMITS,
} from '../types/routing.types';

import {
  CHARGER_ACCESS_CATEGORIES,
} from '../types/charger.types';

import type {
  RecommendedChargersQuery,
  RecommendedChargersResponse,
  ChargerRouteQuery,
  ChargerRouteResponse,
  RouteGeometry,
} from '../types/routing.types';

// ============================================
// REQUEST OPTIONS
// ============================================

export interface RoutingRequestOptions {
  signal?: AbortSignal;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ============================================
// COMMON VALIDATION
// ============================================

function invalidQuery(message: string): never {
  throw new ApiClientError(
    'INVALID_ROUTING_QUERY',
    message,
    400,
  );
}

function invalidResponse(message: string): never {
  throw new ApiClientError(
    'INVALID_ROUTING_RESPONSE',
    message,
    502,
  );
}

function validateCoordinates(
  latitude: number,
  longitude: number,
): void {
  if (
    !isValidLocationCoordinates(
      latitude,
      longitude,
    )
  ) {
    invalidQuery(
      'Valid location coordinates are required.',
    );
  }
}

function isNonNegativeNumber(
  value: number,
): boolean {
  return (
    Number.isFinite(value) &&
    value >= 0
  );
}

// ============================================
// RECOMMENDATION QUERY VALIDATION
// ============================================

function validateRecommendationQuery(
  input: RecommendedChargersQuery,
): RecommendedChargersQuery {
  validateCoordinates(
    input.latitude,
    input.longitude,
  );

  const countryCode =
    (input.countryCode ?? 'GB')
      .trim()
      .toUpperCase();

  if (!/^[A-Z]{2}$/.test(countryCode)) {
    invalidQuery('Invalid country code.');
  }

  const radiusKm =
    input.radiusKm ??
    ROUTING_LIMITS.defaultRadiusKm;

  if (
    !Number.isFinite(radiusKm) ||
    radiusKm <
      ROUTING_LIMITS.minimumRadiusKm ||
    radiusKm >
      ROUTING_LIMITS.maximumRadiusKm
  ) {
    invalidQuery(
      'Search radius must be between 1 and 500 kilometres.',
    );
  }

  const limit =
    input.limit ??
    ROUTING_LIMITS.defaultCandidateLimit;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit >
      ROUTING_LIMITS.maximumCandidateLimit
  ) {
    invalidQuery(
      'Candidate limit must be between 1 and 50.',
    );
  }

  const sortBy =
    input.sortBy ?? 'duration';

  if (
    sortBy !== 'duration' &&
    sortBy !== 'distance' &&
    sortBy !== 'power'
  ) {
    invalidQuery(
      'Invalid charger sorting option.',
    );
  }

  const operator =
    input.operator?.trim();

  const operators = [
    ...new Set(
      (input.operators ?? [])
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];

  if (operator && operators.length > 0) {
    invalidQuery(
      'Use either a single operator or multiple operators.',
    );
  }

  const accessCategories = [
    ...new Set(
      input.accessCategories ?? [],
    ),
  ];

  if (
    accessCategories.some(
      (category) =>
        !CHARGER_ACCESS_CATEGORIES.includes(
          category,
        ),
    )
  ) {
    invalidQuery(
      'Invalid charger access category.',
    );
  }

  if (
    input.minPowerKw !== undefined &&
    !isNonNegativeNumber(
      input.minPowerKw,
    )
  ) {
    invalidQuery(
      'Minimum charging power must be a non-negative number.',
    );
  }

  return {
    ...input,
    countryCode,
    radiusKm,
    limit,
    sortBy,
    operators,
    accessCategories,
  };
}

// ============================================
// RECOMMENDATION RESPONSE VALIDATION
// ============================================

function validateRecommendationResponse(
  response: RecommendedChargersResponse,
): RecommendedChargersResponse {
  if (
    !response ||
    !response.origin ||
    !Array.isArray(response.chargers) ||
    !isValidLocationCoordinates(
      response.origin.latitude,
      response.origin.longitude,
    ) ||
    ![
      'complete',
      'partial',
      'fallback',
      'empty',
    ].includes(response.status) ||
    ![
      'road',
      'straight_line',
    ].includes(response.distanceType)
  ) {
    invalidResponse(
      'The server returned invalid charger recommendations.',
    );
  }

  for (const charger of response.chargers) {
    if (
      !charger ||
      !charger.travel ||
      typeof charger.id !== 'string' ||
      !isValidLocationCoordinates(
        charger.latitude,
        charger.longitude,
      )
    ) {
      invalidResponse(
        'A recommended charger contains invalid location data.',
      );
    }

    const travel = charger.travel;

    if (
      ![
        'available',
        'unreachable',
        'unavailable',
      ].includes(travel.status)
    ) {
      invalidResponse(
        'Invalid charger travel status.',
      );
    }

    const travelValues = [
      travel.durationSeconds,
      travel.durationMinutes,
      travel.distanceMeters,
      travel.distanceKm,
    ];

    if (
      travelValues.some(
        (value) =>
          value !== null &&
          !isNonNegativeNumber(value),
      )
    ) {
      invalidResponse(
        'Invalid charger travel information.',
      );
    }

    if (
      travel.status === 'available' &&
      travelValues.some(
        (value) => value === null,
      )
    ) {
      invalidResponse(
        'An available road route contains incomplete travel information.',
      );
    }
  }

  return response;
}

// ============================================
// GET RECOMMENDED CHARGERS
// ============================================

export async function getRecommendedChargers(
  input: RecommendedChargersQuery,
  options: RoutingRequestOptions = {},
): Promise<RecommendedChargersResponse> {
  const query =
    validateRecommendationQuery(input);

  const response =
    await apiClient.get<RecommendedChargersResponse>(
      '/chargers/recommended',
      {
        query: {
          latitude: query.latitude,
          longitude: query.longitude,

          countryCode: query.countryCode,

          radiusKm: query.radiusKm,
          limit: query.limit,

          operator:
            query.operator?.trim() ||
            undefined,

          operators:
            query.operators?.length
              ? query.operators
              : undefined,

          accessCategories:
            query.accessCategories?.length
              ? query.accessCategories
              : undefined,

          connectorType:
            query.connectorType?.trim() ||
            undefined,

          minPowerKw: query.minPowerKw,

          sortBy: query.sortBy,
        },

        ...(options.signal
          ? { signal: options.signal }
          : {}),
      },
    );

  return validateRecommendationResponse(
    response,
  );
}

// ============================================
// CHARGER ROUTE QUERY VALIDATION
// ============================================

function validateRouteQuery(
  input: ChargerRouteQuery,
): ChargerRouteQuery {
  validateCoordinates(
    input.latitude,
    input.longitude,
  );

  if (
    !UUID_PATTERN.test(input.chargerId)
  ) {
    invalidQuery(
      'A valid charger identifier is required.',
    );
  }

  const bufferMinutes =
    input.bufferMinutes ??
    ROUTING_LIMITS.defaultBufferMinutes;

  if (
    !Number.isInteger(bufferMinutes) ||
    bufferMinutes <
      ROUTING_LIMITS.minimumBufferMinutes ||
    bufferMinutes >
      ROUTING_LIMITS.maximumBufferMinutes
  ) {
    invalidQuery(
      'Departure buffer must be between 0 and 120 minutes.',
    );
  }

  if (
    input.chargingStartsAt !== undefined &&
    (
      !/(Z|[+-]\d{2}:\d{2})$/i.test(
        input.chargingStartsAt,
      ) ||
      !Number.isFinite(
        Date.parse(input.chargingStartsAt),
      )
    )
  ) {
    invalidQuery(
      'Charging start time must include a valid timezone.',
    );
  }

  return {
    ...input,
    bufferMinutes,
  };
}

// ============================================
// ROUTE GEOMETRY VALIDATION
// ============================================

export function isValidRouteGeometry(
  geometry: RouteGeometry,
): boolean {
  if (
    !geometry ||
    geometry.type !== 'LineString' ||
    !Array.isArray(geometry.coordinates) ||
    geometry.coordinates.length < 2
  ) {
    return false;
  }

  return geometry.coordinates.every(
    (coordinate) =>
      Array.isArray(coordinate) &&
      coordinate.length === 2 &&
      isValidLocationCoordinates(
        coordinate[1],
        coordinate[0],
      ),
  );
}

// ============================================
// CHARGER ROUTE RESPONSE VALIDATION
// ============================================

function validateRouteResponse(
  response: ChargerRouteResponse,
  chargerId: string,
): ChargerRouteResponse {
  if (
    !response ||
    response.chargerId !== chargerId ||
    response.provider !== 'osrm' ||
    !response.origin ||
    !response.destination
  ) {
    invalidResponse(
      'The server returned an invalid charger route.',
    );
  }

  if (
    !isValidLocationCoordinates(
      response.origin.latitude,
      response.origin.longitude,
    ) ||
    !isValidLocationCoordinates(
      response.destination.latitude,
      response.destination.longitude,
    )
  ) {
    invalidResponse(
      'The route contains invalid location coordinates.',
    );
  }

  if (
    !isNonNegativeNumber(
      response.durationSeconds,
    ) ||
    !isNonNegativeNumber(
      response.durationMinutes,
    ) ||
    !isNonNegativeNumber(
      response.distanceMeters,
    ) ||
    !isNonNegativeNumber(
      response.distanceKm,
    )
  ) {
    invalidResponse(
      'The route contains invalid travel estimates.',
    );
  }

  if (
    !isValidRouteGeometry(
      response.geometry,
    )
  ) {
    invalidResponse(
      'The route contains invalid map geometry.',
    );
  }

  if (
    response.suggestedDepartureAt !== null &&
    !Number.isFinite(
      Date.parse(
        response.suggestedDepartureAt,
      ),
    )
  ) {
    invalidResponse(
      'Invalid suggested departure time.',
    );
  }

  if (response.liveTrafficIncluded !== false) {
    invalidResponse(
      'Unexpected route traffic information.',
    );
  }

  return response;
}

// ============================================
// GET SINGLE CHARGER ROUTE
// ============================================

export async function getChargerRoute(
  input: ChargerRouteQuery,
  options: RoutingRequestOptions = {},
): Promise<ChargerRouteResponse> {
  const query =
    validateRouteQuery(input);

  const response =
    await apiClient.get<ChargerRouteResponse>(
      `/chargers/${query.chargerId}/route`,
      {
        query: {
          latitude: query.latitude,
          longitude: query.longitude,

          chargingStartsAt:
            query.chargingStartsAt,

          bufferMinutes:
            query.bufferMinutes,
        },

        ...(options.signal
          ? { signal: options.signal }
          : {}),
      },
    );

  return validateRouteResponse(
    response,
    query.chargerId,
  );
}

// ============================================
// PUBLIC ROUTING API
// ============================================

export const routingApi = {
  getRecommendedChargers,
  getChargerRoute,
};
