
import { Router } from 'express';

import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import { z } from 'zod';

import {
  getChargers,
  getChargerById,
  getChargerFilters,
  getRoutingCandidates,
  ChargerServiceError,
} from '../services/charger.service.js';

import {
  getChargerTravelTimes,
  getDrivingRoute,
  calculateSuggestedDeparture,
  RoutingError,
} from '../services/routing.service.js';

const router = Router();

const NUMERIC_QUERY_FIELDS = new Set([
  'latitude',
  'longitude',
  'radiusKm',
  'minPowerKw',
  'limit',
  'offset',
  'bufferMinutes',
]);

const ARRAY_QUERY_FIELDS = new Set([
  'operators',
  'accessCategories',
]);

// ============================================
// ROUTING VALIDATION
// ============================================

const routingSortSchema = z
  .enum([
    'duration',
    'distance',
    'power',
  ])
  .default('duration');

const individualRouteSchema = z
  .object({
    latitude: z
      .number()
      .finite()
      .min(-90)
      .max(90),

    longitude: z
      .number()
      .finite()
      .min(-180)
      .max(180),

    chargingStartsAt: z
      .iso
      .datetime({
        offset: true,
      })
      .optional(),

    bufferMinutes: z
      .number()
      .int()
      .min(0)
      .max(120)
      .default(5),
  })
  .strict();

// ============================================
// QUERY NORMALISATION
// ============================================

function normaliseQuery(
  query: Request['query'],
): Record<string, unknown> {
  const result: Record<string, unknown> =
    Object.create(null) as Record<string, unknown>;

  for (const [key, value] of Object.entries(query)) {
    if (ARRAY_QUERY_FIELDS.has(key)) {
      if (typeof value === 'string') {
        result[key] =
          value.trim() === ''
            ? []
            : [value.trim()];

        continue;
      }

      if (
        Array.isArray(value) &&
        value.every(
          (item) => typeof item === 'string',
        )
      ) {
        result[key] = value.map(
          (item) => item.trim(),
        );

        continue;
      }

      result[key] = value;

      continue;
    }

    if (
      NUMERIC_QUERY_FIELDS.has(key) &&
      typeof value === 'string'
    ) {
      const trimmed = value.trim();

      if (
        trimmed.length === 0 ||
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(
          trimmed,
        )
      ) {
        result[key] = value;

        continue;
      }

      const numericValue = Number(trimmed);

      result[key] = Number.isFinite(numericValue)
        ? numericValue
        : value;

      continue;
    }

    result[key] = value;
  }

  return result;
}

// ============================================
// ERROR HANDLING
// ============================================

function handleChargerError(
  error: unknown,
  response: Response,
  next: NextFunction,
): void {
  if (error instanceof ChargerServiceError) {
    response.status(error.statusCode).json({
      success: false,

      error: {
        code: error.code,

        message: error.message,

        ...(error.details.length > 0
          ? { details: error.details }
          : {}),
      },
    });

    return;
  }

  if (error instanceof RoutingError) {
    if (error.statusCode === 429) {
      response.setHeader(
        'Retry-After',
        '2',
      );
    }

    response.status(error.statusCode).json({
      success: false,

      error: {
        code: error.code,

        message: error.message,
      },
    });

    return;
  }

  next(error);
}

// ============================================
// CHARGER SEARCH
// ============================================

router.get(
  '/',
  async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const query = normaliseQuery(
        request.query,
      );

      const result = await getChargers(query);

      response.status(200).json({
        success: true,

        data: result,
      });
    } catch (error: unknown) {
      handleChargerError(
        error,
        response,
        next,
      );
    }
  },
);

// ============================================
// DYNAMIC FILTER OPTIONS
// ============================================

router.get(
  '/filters',
  async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const unsupportedParameters =
        Object.keys(request.query).filter(
          (key) => key !== 'countryCode',
        );

      if (unsupportedParameters.length > 0) {
        throw new ChargerServiceError(
          'INVALID_CHARGER_QUERY',

          'Unsupported filter query parameters.',

          400,

          unsupportedParameters.map(
            (field) => ({
              field,

              message:
                'Unsupported query parameter.',
            }),
          ),
        );
      }

      const result = await getChargerFilters(
        request.query.countryCode,
      );

      response.status(200).json({
        success: true,

        data: result,
      });
    } catch (error: unknown) {
      handleChargerError(
        error,
        response,
        next,
      );
    }
  },
);

// ============================================
// NEARBY CHARGING STATIONS
// Straight-line distance only.
// ============================================

router.get(
  '/nearby',
  async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    response.setHeader(
      'Cache-Control',
      'no-store',
    );

    try {
      const query = normaliseQuery(
        request.query,
      );

      const result =
        await getRoutingCandidates(query);

      response.status(200).json({
        success: true,

        data: result,
      });
    } catch (error: unknown) {
      handleChargerError(
        error,
        response,
        next,
      );
    }
  },
);

// ============================================
// RECOMMENDED CHARGING STATIONS
// Ranked using OSRM driving estimates.
// ============================================

router.get(
  '/recommended',
  async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    response.setHeader(
      'Cache-Control',
      'no-store',
    );

    try {
      const query = normaliseQuery(
        request.query,
      );

      const {
        sortBy,
        ...candidateQuery
      } = query;

      const sortValidation =
        routingSortSchema.safeParse(
          sortBy,
        );

      if (!sortValidation.success) {
        throw new ChargerServiceError(
          'INVALID_ROUTING_QUERY',

          'Invalid routing sort field.',

          400,

          [
            {
              field: 'sortBy',

              message:
                'Use duration, distance or power.',
            },
          ],
        );
      }

      const candidates =
        await getRoutingCandidates(
          candidateQuery,
        );

      const routing =
        await getChargerTravelTimes(
          candidates.origin,

          candidates.chargers,

          {
            sortBy: sortValidation.data,
          },
        );

      response.status(200).json({
        success: true,

        data: {
          countryCode:
            candidates.countryCode,

          origin:
            candidates.origin,

          radiusKm:
            candidates.radiusKm,

          candidateLimit:
            candidates.candidateLimit,

          candidateCount:
            candidates.candidateCount,

          ...routing,
        },
      });
    } catch (error: unknown) {
      handleChargerError(
        error,
        response,
        next,
      );
    }
  },
);

// ============================================
// DRIVING ROUTE TO AN INDIVIDUAL CHARGER
// ============================================

router.get(
  '/:id/route',
  async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    response.setHeader(
      'Cache-Control',
      'no-store',
    );

    try {
      const query = normaliseQuery(
        request.query,
      );

      const validation =
        individualRouteSchema.safeParse(
          query,
        );

      if (!validation.success) {
        throw new ChargerServiceError(
          'INVALID_ROUTING_QUERY',

          'Invalid driving route parameters.',

          400,

          validation.error.issues.map(
            (issue) => ({
              field:
                issue.path
                  .map(String)
                  .join('.') ||
                'query',

              message: issue.message,
            }),
          ),
        );
      }

      const {
        latitude,
        longitude,
        chargingStartsAt,
        bufferMinutes,
      } = validation.data;

      const charger = await getChargerById(
        request.params.id,
      );

      const origin = {
        latitude,
        longitude,
      };

      const destination = {
        latitude: charger.latitude,
        longitude: charger.longitude,
      };

      const route = await getDrivingRoute(
        origin,

        destination,
      );

      const suggestedDepartureAt =
        chargingStartsAt === undefined
          ? null
          : calculateSuggestedDeparture(
              chargingStartsAt,

              route.durationSeconds,

              bufferMinutes,
            );

      const departureTimePassed =
        suggestedDepartureAt !== null &&
        Date.parse(suggestedDepartureAt) <=
          Date.now();

      response.status(200).json({
        success: true,

        data: {
          chargerId: charger.id,

          chargerName: charger.name,

          origin,

          destination,

          ...route,

          chargingStartsAt:
            chargingStartsAt ?? null,

          suggestedDepartureAt,

          departureTimePassed,

          bufferMinutes,

          calculatedAt:
            new Date().toISOString(),

          liveTrafficIncluded: false,
        },
      });
    } catch (error: unknown) {
      handleChargerError(
        error,
        response,
        next,
      );
    }
  },
);

// ============================================
// INDIVIDUAL CHARGER DETAILS
// ============================================

router.get(
  '/:id',
  async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await getChargerById(
        request.params.id,
      );

      response.status(200).json({
        success: true,

        data: result,
      });
    } catch (error: unknown) {
      handleChargerError(
        error,
        response,
        next,
      );
    }
  },
);

export default router;
