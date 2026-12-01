import {
  JOURNEY_LIMITS,
} from '../types/journey.types.js';

import type {
  JourneyCoordinates,
  JourneyRoadLeg,
  JourneyRoadRoute,
  JourneyRouteCoordinate,
  JourneyErrorCode,
} from '../types/journey.types.js';

import {
  osrmRateLimiter,
  OsrmRateLimitError,
} from './osrm-rate-limiter.js';

// ============================================
// CONFIGURATION
// ============================================

const DEFAULT_OSRM_URL =
  'https://router.project-osrm.org';

const REQUEST_TIMEOUT_MS = 20_000;

const MAXIMUM_ROUTE_POINTS =
  JOURNEY_LIMITS.maximumWaypoints +
  JOURNEY_LIMITS.maximumChargingStops +
  2;

const MAXIMUM_GEOMETRY_POINTS = 200_000;

const USER_AGENT =
  'GreenChargeUK/1.0 (EV journey planning demo)';

// ============================================
// ERROR CLASS
// ============================================

export class JourneyRoutingError extends Error {
  constructor(
    public readonly code: JourneyErrorCode,
    message: string,
    public readonly statusCode: number,
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'JourneyRoutingError';
  }
}

// ============================================
// PROVIDER RESPONSE TYPES
// ============================================

interface OsrmRouteLeg {
  distance: number;
  duration: number;
}

interface OsrmRoute {
  distance: number;
  duration: number;

  geometry: {
    type: string;
    coordinates: unknown[];
  };

  legs: OsrmRouteLeg[];
}

interface OsrmResponse {
  code: string;

  message?: string;

  routes?: OsrmRoute[];
}

// ============================================
// COORDINATE VALIDATION
// ============================================

export function isValidJourneyCoordinates(
  coordinates: unknown,
): coordinates is JourneyCoordinates {
  if (
    coordinates === null ||
    typeof coordinates !== 'object' ||
    !('latitude' in coordinates) ||
    !('longitude' in coordinates)
  ) {
    return false;
  }

  const {
    latitude,
    longitude,
  } = coordinates;

  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function isUnknownArray(
  value: unknown,
): value is readonly unknown[] {
  return Array.isArray(value);
}

function validateRoutePoints(
  points: readonly JourneyCoordinates[],
): void {
  if (
    !isUnknownArray(points) ||
    points.length < 2 ||
    points.length > MAXIMUM_ROUTE_POINTS
  ) {
    throw new JourneyRoutingError(
      'INVALID_JOURNEY_REQUEST',
      `A route requires between 2 and ${MAXIMUM_ROUTE_POINTS} locations.`,
      400,
    );
  }

  for (const point of points) {
    if (!isValidJourneyCoordinates(point)) {
      throw new JourneyRoutingError(
        'INVALID_JOURNEY_LOCATION',
        'The route contains invalid location coordinates.',
        400,
      );
    }
  }
}

// ============================================
// NUMERIC VALIDATION
// ============================================

function isNonNegativeNumber(
  value: unknown,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0
  );
}

function invalidProviderResponse(): never {
  throw new JourneyRoutingError(
    'INVALID_ROUTING_RESPONSE',
    'The routing provider returned invalid journey data.',
    502,
  );
}

// ============================================
// PROVIDER URL
// ============================================

function getProviderUrl(): string {
  return (
    process.env.OSRM_API_URL?.trim() ||
    DEFAULT_OSRM_URL
  ).replace(/\/+$/, '');
}

export function buildJourneyRouteUrl(
  points: readonly JourneyCoordinates[],
): URL {
  validateRoutePoints(points);

  // OSRM requires longitude before latitude.

  const coordinates = points
    .map((point) =>
      [
        point.longitude.toFixed(6),
        point.latitude.toFixed(6),
      ].join(','),
    )
    .join(';');

  const url = new URL(
    `${getProviderUrl()}/route/v1/driving/${coordinates}`,
  );

  url.searchParams.set(
    'overview',
    'full',
  );

  url.searchParams.set(
    'geometries',
    'geojson',
  );

  url.searchParams.set(
    'steps',
    'false',
  );

  url.searchParams.set(
    'alternatives',
    'false',
  );

  url.searchParams.set(
    'annotations',
    'false',
  );

  // Reject road snapping excessively far
  // from the requested journey location.

  url.searchParams.set(
    'radiuses',
    points.map(() => '1000').join(';'),
  );

  return url;
}

// ============================================
// ROUTE GEOMETRY
// ============================================

function parseGeometry(
  geometry: OsrmRoute['geometry'],
): JourneyRouteCoordinate[] {
  if (
    !geometry ||
    geometry.type !== 'LineString' ||
    !isUnknownArray(geometry.coordinates) ||
    geometry.coordinates.length < 2 ||
    geometry.coordinates.length >
      MAXIMUM_GEOMETRY_POINTS
  ) {
    invalidProviderResponse();
  }

  return geometry.coordinates.map(
    (coordinate): JourneyRouteCoordinate => {
      if (
        !isUnknownArray(coordinate) ||
        coordinate.length !== 2
      ) {
        invalidProviderResponse();
      }

      const longitude = coordinate[0];

      const latitude = coordinate[1];

      if (
        typeof longitude !== 'number' ||
        typeof latitude !== 'number' ||
        !isValidJourneyCoordinates({
          latitude,
          longitude,
        })
      ) {
        invalidProviderResponse();
      }

      return [
        longitude,
        latitude,
      ];
    },
  );
}

// ============================================
// ROAD LEGS
// ============================================

function mapRoadLegs(
  legs: OsrmRouteLeg[],
  points: readonly JourneyCoordinates[],
): JourneyRoadLeg[] {
  if (
    !isUnknownArray(legs) ||
    legs.length !== points.length - 1
  ) {
    invalidProviderResponse();
  }

  return legs.map((leg, index) => {
    const origin = points[index];

    const destination = points[index + 1];

    if (
      !leg ||
      !origin ||
      !destination ||
      !isNonNegativeNumber(leg.distance) ||
      !isNonNegativeNumber(leg.duration)
    ) {
      invalidProviderResponse();
    }

    return {
      index,

      origin: {
        latitude: origin.latitude,
        longitude: origin.longitude,
      },

      destination: {
        latitude: destination.latitude,
        longitude: destination.longitude,
      },

      distanceMeters: leg.distance,

      distanceKm: leg.distance / 1000,

      durationSeconds: leg.duration,

      durationMinutes: leg.duration / 60,
    };
  });
}

// ============================================
// PROVIDER RESPONSE MAPPING
// ============================================

function mapRouteResponse(
  response: OsrmResponse,
  points: readonly JourneyCoordinates[],
): JourneyRoadRoute {
  if (
    !response ||
    typeof response.code !== 'string'
  ) {
    invalidProviderResponse();
  }

  if (
    response.code === 'NoRoute' ||
    response.code === 'NoSegment'
  ) {
    throw new JourneyRoutingError(
      'JOURNEY_ROUTE_NOT_FOUND',
      'No driving route could be found between the selected locations.',
      422,
    );
  }

  if (
    response.code !== 'Ok' ||
    !isUnknownArray(response.routes) ||
    response.routes.length === 0
  ) {
    invalidProviderResponse();
  }

  const route = response.routes[0];

  if (
    !route ||
    !isNonNegativeNumber(route.distance) ||
    !isNonNegativeNumber(route.duration)
  ) {
    invalidProviderResponse();
  }

  const distanceKm =
    route.distance / 1000;

  if (
    distanceKm >
    JOURNEY_LIMITS.maximumRouteDistanceKm
  ) {
    throw new JourneyRoutingError(
      'ROUTE_TOO_LONG',
      `The journey exceeds the supported distance of ${JOURNEY_LIMITS.maximumRouteDistanceKm} kilometres.`,
      400,
    );
  }

  const coordinates =
    parseGeometry(route.geometry);

  const legs =
    mapRoadLegs(route.legs, points);

  return {
    provider: 'osrm',

    distanceMeters: route.distance,
    distanceKm,

    durationSeconds: route.duration,

    durationMinutes:
      route.duration / 60,

    geometry: {
      type: 'LineString',
      coordinates,
    },

    legs,

    liveTrafficIncluded: false,
  };
}

// ============================================
// RETRY-AFTER HEADER
// ============================================

function getRetryAfter(
  response: Response,
): number {
  const value = response.headers.get(
    'Retry-After',
  );

  if (!value) {
    return 5;
  }

  const seconds = Number(value);

  if (
    Number.isFinite(seconds) &&
    seconds > 0
  ) {
    return Math.ceil(seconds);
  }

  const retryDate = Date.parse(value);

  if (Number.isFinite(retryDate)) {
    return Math.max(
      1,
      Math.ceil(
        (retryDate - Date.now()) / 1000,
      ),
    );
  }

  return 5;
}

// ============================================
// OSRM REQUEST
// ============================================

async function requestRoadRoute(
  points: readonly JourneyCoordinates[],
): Promise<JourneyRoadRoute> {
  const url = buildJourneyRouteUrl(points);

  const signal = AbortSignal.timeout(
    REQUEST_TIMEOUT_MS,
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

    if (response.status === 429) {
      throw new JourneyRoutingError(
        'JOURNEY_RATE_LIMITED',
        'The routing provider is temporarily busy.',
        429,
        getRetryAfter(response),
      );
    }

    if (
      !response.ok &&
      response.status !== 400
    ) {
      throw new JourneyRoutingError(
        'JOURNEY_ROUTING_UNAVAILABLE',
        'The road routing provider is temporarily unavailable.',
        503,
      );
    }

    let payload: OsrmResponse;

    try {
      payload =
        await response.json() as OsrmResponse;
    } catch {
      if (signal.aborted) {
        throw new JourneyRoutingError(
          'JOURNEY_ROUTING_TIMEOUT',
          'Journey routing timed out.',
          504,
        );
      }

      invalidProviderResponse();
    }

    if (
      !response.ok &&
      payload?.code !== 'NoRoute' &&
      payload?.code !== 'NoSegment'
    ) {
      invalidProviderResponse();
    }

    return mapRouteResponse(
      payload,
      points,
    );
  } catch (error) {
    if (error instanceof JourneyRoutingError) {
      throw error;
    }

    if (signal.aborted) {
      throw new JourneyRoutingError(
        'JOURNEY_ROUTING_TIMEOUT',
        'Journey routing timed out.',
        504,
      );
    }

    throw new JourneyRoutingError(
      'JOURNEY_ROUTING_UNAVAILABLE',
      'Unable to connect to the road routing provider.',
      503,
    );
  }
}

// ============================================
// PUBLIC MULTI-POINT ROUTING
// ============================================

export async function calculateJourneyRoute(
  points: readonly JourneyCoordinates[],
): Promise<JourneyRoadRoute> {
  validateRoutePoints(points);

  const requestPoints = points.map(
    (point) => ({
      latitude: point.latitude,
      longitude: point.longitude,
    }),
  );

  try {
    return await osrmRateLimiter.enqueue(
      () => requestRoadRoute(requestPoints),
    );
  } catch (error) {
    if (error instanceof OsrmRateLimitError) {
      throw new JourneyRoutingError(
        'JOURNEY_RATE_LIMITED',
        'Journey routing is currently busy. Please try again.',
        429,
        error.retryAfter,
      );
    }

    throw error;
  }
}

// ============================================
// ORIGINAL JOURNEY ROUTE
// ============================================

export async function calculateOriginalRoute(
  origin: JourneyCoordinates,

  destination: JourneyCoordinates,

  waypoints:
    readonly JourneyCoordinates[] = [],
): Promise<JourneyRoadRoute> {
  if (
    waypoints.length >
    JOURNEY_LIMITS.maximumWaypoints
  ) {
    throw new JourneyRoutingError(
      'TOO_MANY_WAYPOINTS',
      'The journey contains too many intermediate stops.',
      400,
    );
  }

  return calculateJourneyRoute([
    origin,
    ...waypoints,
    destination,
  ]);
}

// ============================================
// SERVICE EXPORT
// ============================================

export const journeyRoutingService = {
  calculateRoute: calculateJourneyRoute,

  calculateOriginalRoute,
};
