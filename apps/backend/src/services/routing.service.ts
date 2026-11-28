
import { z } from 'zod';

import { env } from '../config/env.js';

import {
  areValidCoordinates,
} from './charger-quality.service.js';

import type {
  ChargerSearchItem,
} from '../repositories/charger.repository.js';

const DEFAULT_OSRM_API_URL =
  'https://router.project-osrm.org';

const MAX_ROUTING_DESTINATIONS = 50;

const MIN_REQUEST_INTERVAL_MS = 1100;

const DEFAULT_DEPARTURE_BUFFER_MINUTES = 5;

// ============================================
// ROUTING TYPES
// ============================================

export interface RoutingCoordinates {
  latitude: number;
  longitude: number;
}

export type RoutingSortField =
  | 'duration'
  | 'distance'
  | 'power';

export type RoutingStatus =
  | 'complete'
  | 'partial'
  | 'fallback'
  | 'empty';

export type RouteAvailability =
  | 'available'
  | 'unreachable'
  | 'unavailable';

export interface ChargerTravelInformation {
  status: RouteAvailability;

  durationSeconds: number | null;

  durationMinutes: number | null;

  distanceMeters: number | null;

  distanceKm: number | null;
}

export interface RoutedCharger
  extends ChargerSearchItem {
  travel: ChargerTravelInformation;
}

export interface RoutingResult {
  status: RoutingStatus;

  provider: 'osrm' | null;

  distanceType: 'road' | 'straight_line';

  requestedCount: number;

  routedCount: number;

  sortBy: RoutingSortField;

  calculatedAt: string;

  warning: string | null;

  chargers: RoutedCharger[];
}

export interface RoutingOptions {
  sortBy?: RoutingSortField;
}

export interface DrivingRoute {
  provider: 'osrm';

  durationSeconds: number;

  durationMinutes: number;

  distanceMeters: number;

  distanceKm: number;

  geometry: {
    type: 'LineString';

    coordinates: [number, number][];
  };
}

export type RoutingErrorCode =
  | 'INVALID_ROUTING_COORDINATES'
  | 'INVALID_ROUTING_OPTIONS'
  | 'ROUTING_TIMEOUT'
  | 'ROUTING_UNAVAILABLE'
  | 'ROUTING_HTTP_ERROR'
  | 'ROUTING_INVALID_RESPONSE'
  | 'ROUTING_BUSY'
  | 'ROUTE_NOT_FOUND';

export class RoutingError extends Error {
  constructor(
    public readonly code: RoutingErrorCode,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);

    this.name = 'RoutingError';
  }
}

// ============================================
// OSRM RESPONSE VALIDATION
// ============================================

const matrixValueSchema = z
  .number()
  .finite()
  .nonnegative()
  .nullable();

const tableResponseSchema = z.object({
  code: z.literal('Ok'),

  durations: z.array(
    z.array(matrixValueSchema),
  ),

  distances: z.array(
    z.array(matrixValueSchema),
  ),
});

const geoJsonCoordinateSchema = z.tuple([
  z.number().finite().min(-180).max(180),

  z.number().finite().min(-90).max(90),
]);

const routeResponseSchema = z.object({
  code: z.literal('Ok'),

  routes: z.array(
    z.object({
      duration: z
        .number()
        .finite()
        .nonnegative(),

      distance: z
        .number()
        .finite()
        .nonnegative(),

      geometry: z.object({
        type: z.literal('LineString'),

        coordinates: z
          .array(geoJsonCoordinateSchema)
          .min(2),
      }),
    }),
  ).min(1),
});

const osrmErrorSchema = z.object({
  code: z.string(),
});

// ============================================
// REQUEST RATE LIMITING
// ============================================

let lastRequestStartedAt =
  Number.NEGATIVE_INFINITY;

let requestInProgress = false;

function acquireRoutingRequest(): void {
  const now = performance.now();

  if (
    requestInProgress ||
    now - lastRequestStartedAt <
      MIN_REQUEST_INTERVAL_MS
  ) {
    throw new RoutingError(
      'ROUTING_BUSY',

      'The routing service is temporarily busy.',

      429,
    );
  }

  requestInProgress = true;

  lastRequestStartedAt = now;
}

function releaseRoutingRequest(): void {
  requestInProgress = false;
}

// ============================================
// COORDINATE VALIDATION
// ============================================

function validateCoordinates(
  coordinates: RoutingCoordinates,
): void {
  if (
    !areValidCoordinates(
      coordinates.latitude,
      coordinates.longitude,
    )
  ) {
    throw new RoutingError(
      'INVALID_ROUTING_COORDINATES',

      'Invalid geographic coordinates.',

      400,
    );
  }
}

function formatCoordinates(
  coordinates: RoutingCoordinates,
): string {
  // OSRM expects longitude before latitude.

  return [
    coordinates.longitude.toFixed(6),

    coordinates.latitude.toFixed(6),
  ].join(',');
}

function getRoutingBaseUrl(): string {
  const configuredUrl =
    process.env.OSRM_API_URL?.trim() ||
    DEFAULT_OSRM_API_URL;

  const url = new URL(configuredUrl);

  if (
    url.protocol !== 'https:' &&
    url.protocol !== 'http:'
  ) {
    throw new RoutingError(
      'INVALID_ROUTING_OPTIONS',

      'Invalid OSRM server URL.',

      500,
    );
  }

  return url.toString().replace(/\/+$/, '');
}

// ============================================
// HTTP CLIENT
// ============================================

async function requestOsrm(
  url: URL,
): Promise<unknown> {
  acquireRoutingRequest();

  try {
    const response = await fetch(url, {
      method: 'GET',

      headers: {
        Accept: 'application/json',

        'User-Agent': 'GreenChargeUK/1.0',
      },

      signal: AbortSignal.timeout(
        env.API_REQUEST_TIMEOUT_MS,
      ),

      redirect: 'error',

    });

    if (!response.ok) {
      if (response.status === 429) {
        throw new RoutingError(
          'ROUTING_BUSY',

          'The routing provider is temporarily busy.',

          429,
        );
      }

      throw new RoutingError(
        'ROUTING_HTTP_ERROR',

        'The routing provider returned an error.',

        502,
      );
    }

    const payload: unknown =
      await response.json();

    const status =
      osrmErrorSchema.safeParse(payload);

    if (
      status.success &&
      (
        status.data.code === 'NoRoute' ||
        status.data.code === 'NoTable' ||
        status.data.code === 'NoSegment'
      )
    ) {
      throw new RoutingError(
        'ROUTE_NOT_FOUND',

        'No suitable driving route was found.',

        404,
      );
    }

    return payload;
  } catch (error: unknown) {
    if (error instanceof RoutingError) {
      throw error;
    }

    if (
      error instanceof Error &&
      (
        error.name === 'TimeoutError' ||
        error.name === 'AbortError'
      )
    ) {
      throw new RoutingError(
        'ROUTING_TIMEOUT',

        'The routing provider did not respond in time.',

        504,
      );
    }

    if (error instanceof SyntaxError) {
      throw new RoutingError(
        'ROUTING_INVALID_RESPONSE',

        'The routing provider returned invalid JSON.',

        502,
      );
    }

    throw new RoutingError(
      'ROUTING_UNAVAILABLE',

      'The routing provider is currently unavailable.',

      503,
    );
  } finally {
    releaseRoutingRequest();
  }
}

// ============================================
// TRAVEL INFORMATION
// ============================================

function createTravelInformation(
  durationSeconds: number | null,

  distanceMeters: number | null,
): ChargerTravelInformation {
  if (
    durationSeconds === null ||
    distanceMeters === null
  ) {
    return {
      status: 'unreachable',

      durationSeconds: null,

      durationMinutes: null,

      distanceMeters: null,

      distanceKm: null,
    };
  }

  return {
    status: 'available',

    durationSeconds,

    durationMinutes:
      Math.ceil(durationSeconds / 60),

    distanceMeters,

    distanceKm:
      Math.round(distanceMeters) / 1000,
  };
}

function createUnavailableTravel():
  ChargerTravelInformation {
  return {
    status: 'unavailable',

    durationSeconds: null,

    durationMinutes: null,

    distanceMeters: null,

    distanceKm: null,
  };
}

// ============================================
// SORTING
// ============================================

function getMaximumPower(
  charger: ChargerSearchItem,
): number {
  return charger.connectors.reduce(
    (maximum, connector) =>
      Math.max(
        maximum,
        connector.powerKw ?? 0,
      ),
    0,
  );
}

function compareNullableNumbers(
  first: number | null,

  second: number | null,
): number {
  if (first === null && second === null) {
    return 0;
  }

  if (first === null) {
    return 1;
  }

  if (second === null) {
    return -1;
  }

  return first - second;
}

export function sortRoutedChargers(
  chargers: RoutedCharger[],

  sortBy: RoutingSortField = 'duration',
): RoutedCharger[] {
  return [...chargers].sort(
    (first, second) => {
      const firstAvailable =
        first.travel.status === 'available';

      const secondAvailable =
        second.travel.status === 'available';

      if (firstAvailable !== secondAvailable) {
        return firstAvailable ? -1 : 1;
      }

      let comparison = 0;

      switch (sortBy) {
        case 'duration':
          comparison = compareNullableNumbers(
            first.travel.durationSeconds,

            second.travel.durationSeconds,
          );

          break;

        case 'distance':
          comparison = compareNullableNumbers(
            first.travel.distanceMeters,

            second.travel.distanceMeters,
          );

          break;

        case 'power':
          comparison =
            getMaximumPower(second) -
            getMaximumPower(first);

          break;
      }

      return (
        comparison ||

        compareNullableNumbers(
          first.distanceKm,

          second.distanceKm,
        ) ||

        first.name.localeCompare(second.name) ||

        first.id.localeCompare(second.id)
      );
    },
  );
}

// ============================================
// FALLBACK
// ============================================

export function createRoutingFallback(
  chargers: ChargerSearchItem[],

  sortBy: RoutingSortField,

  warning: string,
): RoutingResult {
  const routedChargers: RoutedCharger[] =
    chargers.map((charger) => ({
      ...charger,

      travel: createUnavailableTravel(),
    }));

  const sortedChargers =
    sortRoutedChargers(
      routedChargers,

      sortBy,
    );

  return {
    status: 'fallback',

    provider: null,

    distanceType: 'straight_line',

    requestedCount: chargers.length,

    routedCount: 0,

    sortBy,

    calculatedAt:
      new Date().toISOString(),

    warning,

    chargers: sortedChargers,
  };
}

// ============================================
// OSRM TABLE SERVICE
// ============================================

export async function getChargerTravelTimes(
  origin: RoutingCoordinates,

  chargers: ChargerSearchItem[],

  options: RoutingOptions = {},
): Promise<RoutingResult> {
  validateCoordinates(origin);

  const sortBy =
    options.sortBy ?? 'duration';

  if (
    !['duration', 'distance', 'power']
      .includes(sortBy)
  ) {
    throw new RoutingError(
      'INVALID_ROUTING_OPTIONS',

      'Invalid routing sort field.',

      400,
    );
  }

  if (
    chargers.length >
    MAX_ROUTING_DESTINATIONS
  ) {
    throw new RoutingError(
      'INVALID_ROUTING_OPTIONS',

      'Too many routing destinations.',

      400,
    );
  }

  if (chargers.length === 0) {
    return {
      status: 'empty',

      provider: null,

      distanceType: 'straight_line',

      requestedCount: 0,

      routedCount: 0,

      sortBy,

      calculatedAt:
        new Date().toISOString(),

      warning: null,

      chargers: [],
    };
  }

  for (const charger of chargers) {
    validateCoordinates({
      latitude: charger.latitude,

      longitude: charger.longitude,
    });
  }

  const coordinates = [
    formatCoordinates(origin),

    ...chargers.map((charger) =>
      formatCoordinates({
        latitude: charger.latitude,

        longitude: charger.longitude,
      }),
    ),
  ].join(';');

  const destinations = chargers
    .map((_, index) => String(index + 1))
    .join(';');

  try {
    const url = new URL(
      `${getRoutingBaseUrl()}/table/v1/driving/${coordinates}`,
    );

    url.searchParams.set(
      'sources',
      '0',
    );

    url.searchParams.set(
      'destinations',
      destinations,
    );

    url.searchParams.set(
      'annotations',
      'duration,distance',
    );

    url.searchParams.set(
      'generate_hints',
      'false',
    );

    const payload = await requestOsrm(url);

    const validation =
      tableResponseSchema.safeParse(payload);

    if (!validation.success) {
      throw new RoutingError(
        'ROUTING_INVALID_RESPONSE',

        'Invalid routing matrix response.',

        502,
      );
    }

    const { durations, distances } =
      validation.data;

    const durationRow = durations[0];

    const distanceRow = distances[0];

    if (
      durations.length !== 1 ||
      distances.length !== 1 ||
      !durationRow ||
      !distanceRow ||
      durationRow.length !== chargers.length ||
      distanceRow.length !== chargers.length
    ) {
      throw new RoutingError(
        'ROUTING_INVALID_RESPONSE',

        'Unexpected routing matrix dimensions.',

        502,
      );
    }

    const routedChargers: RoutedCharger[] =
      chargers.map((charger, index) => ({
        ...charger,

        travel: createTravelInformation(
          durationRow[index] ?? null,

          distanceRow[index] ?? null,
        ),
      }));

    const routedCount = routedChargers.filter(
      (charger) =>
        charger.travel.status === 'available',
    ).length;

    if (routedCount === 0) {
      return {
        status: 'fallback',

        provider: 'osrm',

        distanceType: 'straight_line',

        requestedCount: chargers.length,

        routedCount: 0,

        sortBy,

        calculatedAt:
          new Date().toISOString(),

        warning:
          'No driving routes were found. Showing geographic distances instead.',

        chargers: sortRoutedChargers(
          routedChargers,

          sortBy,
        ),
      };
    }

    return {
      status:
        routedCount === chargers.length
          ? 'complete'
          : 'partial',

      provider: 'osrm',

      distanceType: 'road',

      requestedCount: chargers.length,

      routedCount,

      sortBy,

      calculatedAt:
        new Date().toISOString(),

      warning:
        routedCount === chargers.length
          ? null
          : 'Driving routes could not be calculated for some stations.',

      chargers: sortRoutedChargers(
        routedChargers,

        sortBy,
      ),
    };
  } catch {
    // Geographic distances remain available
    // even if the routing provider fails.

    return createRoutingFallback(
      chargers,

      sortBy,

      'Driving estimates are temporarily unavailable. Showing geographic distances instead.',
    );
  }
}

// ============================================
// INDIVIDUAL DRIVING ROUTE
// ============================================

export async function getDrivingRoute(
  origin: RoutingCoordinates,

  destination: RoutingCoordinates,
): Promise<DrivingRoute> {
  validateCoordinates(origin);

  validateCoordinates(destination);

  const coordinates = [
    formatCoordinates(origin),

    formatCoordinates(destination),
  ].join(';');

  const url = new URL(
    `${getRoutingBaseUrl()}/route/v1/driving/${coordinates}`,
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
    'generate_hints',
    'false',
  );

  const payload = await requestOsrm(url);

  const validation =
    routeResponseSchema.safeParse(payload);

  if (!validation.success) {
    throw new RoutingError(
      'ROUTING_INVALID_RESPONSE',

      'Invalid driving route response.',

      502,
    );
  }

  const route = validation.data.routes[0];

  if (!route) {
    throw new RoutingError(
      'ROUTE_NOT_FOUND',

      'No driving route was found.',

      404,
    );
  }

  return {
    provider: 'osrm',

    durationSeconds: route.duration,

    durationMinutes:
      Math.ceil(route.duration / 60),

    distanceMeters: route.distance,

    distanceKm:
      Math.round(route.distance) / 1000,

    geometry: route.geometry,
  };
}

// ============================================
// SUGGESTED DEPARTURE TIME
// ============================================

export function calculateSuggestedDeparture(
  chargingStartsAt: string,

  durationSeconds: number,

  bufferMinutes =
    DEFAULT_DEPARTURE_BUFFER_MINUTES,
): string {
  const chargingTime =
    Date.parse(chargingStartsAt);

  if (
    !Number.isFinite(chargingTime) ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 0 ||
    !Number.isFinite(bufferMinutes) ||
    bufferMinutes < 0 ||
    bufferMinutes > 120
  ) {
    throw new RoutingError(
      'INVALID_ROUTING_OPTIONS',

      'Invalid departure calculation parameters.',

      400,
    );
  }

  const departureTime =
    chargingTime -
    durationSeconds * 1000 -
    bufferMinutes * 60 * 1000;

  if (
    !Number.isFinite(
      new Date(departureTime).getTime(),
    )
  ) {
    throw new RoutingError(
      'INVALID_ROUTING_OPTIONS',

      'Invalid calculated departure time.',

      400,
    );
  }

  return new Date(
    departureTime,
  ).toISOString();
}
