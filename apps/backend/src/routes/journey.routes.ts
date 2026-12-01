
import { Router } from 'express';
import { z } from 'zod';

import {
  JOURNEY_DEFAULTS,
  JOURNEY_LIMITS,
  JOURNEY_OPTIMISATIONS,
} from '../types/journey.types.js';

import type {
  JourneyPlanRequest,
} from '../types/journey.types.js';

import {
  JourneyBatteryError,
} from '../services/journey-battery.service.js';

import {
  JourneyRoutingError,
} from '../services/journey-routing.service.js';

import {
  planJourney,
} from '../services/journey-planner.service.js';

import type {
  JourneyPlannerDependencies,
} from '../services/journey-planner.service.js';

import type {
  JourneyCorridorCharger,
} from '../services/journey-corridor.service.js';

import {
  getJourneyEnergyForecast,
} from '../services/journey-energy.service.js';

// ============================================
// CONFIGURATION
// ============================================

const MAXIMUM_CONCURRENT_PLANS = 1;
const MAXIMUM_PREFERRED_OPERATORS = 50;
const MAXIMUM_LOCATION_NAME_LENGTH = 300;
const MAXIMUM_IDENTIFIER_LENGTH = 200;
const MAXIMUM_CONNECTOR_NAME_LENGTH = 100;
const RETRY_AFTER_SECONDS = 5;

// ============================================
// ROUTER DEPENDENCIES
// ============================================

export interface JourneyRouteDependencies {
  loadChargers: () => Promise<
    readonly JourneyCorridorCharger[]
  >;

  calculateRoute?:
    JourneyPlannerDependencies['calculateRoute'];

  getEnergyForecast?:
    JourneyPlannerDependencies['getEnergyForecast'];

  checkReservationAvailability?:
    JourneyPlannerDependencies['checkReservationAvailability'];
}

// ============================================
// LOCATION VALIDATION
// ============================================

const locationSchema = z.object({
  id: z.string()
    .trim()
    .min(1)
    .max(MAXIMUM_IDENTIFIER_LENGTH),

  displayName: z.string()
    .trim()
    .min(1)
    .max(MAXIMUM_LOCATION_NAME_LENGTH),

  latitude: z.number()
    .finite()
    .min(-90)
    .max(90),

  longitude: z.number()
    .finite()
    .min(-180)
    .max(180),

  countryCode: z.literal('GB')
    .nullable(),

  source: z.enum([
    'geocoding',
    'gps',
    'map',
  ]),
});

const waypointSchema = locationSchema.extend({
  stopDurationMinutes: z.number()
    .int()
    .min(0)
    .max(
      JOURNEY_LIMITS.maximumWaypointDurationMinutes,
    )
    .default(0),
});

// ============================================
// VEHICLE VALIDATION
// ============================================

const vehicleSchema = z.object({
  batteryCapacityKwh: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumBatteryCapacityKwh)
    .max(JOURNEY_LIMITS.maximumBatteryCapacityKwh),

  estimatedRangeKm: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumEstimatedRangeKm)
    .max(JOURNEY_LIMITS.maximumEstimatedRangeKm),

  startingSocPercentage: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumStartingSocPercentage)
    .max(JOURNEY_LIMITS.maximumStartingSocPercentage),

  minimumSocPercentage: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumReservePercentage)
    .max(JOURNEY_LIMITS.maximumReservePercentage),

  targetSocPercentage: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumTargetSocPercentage)
    .max(JOURNEY_LIMITS.maximumTargetSocPercentage),

  maximumChargingPowerKw: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumVehicleChargingPowerKw)
    .max(JOURNEY_LIMITS.maximumVehicleChargingPowerKw),

  connectorTypes: z.array(
    z.string()
      .trim()
      .min(1)
      .max(MAXIMUM_CONNECTOR_NAME_LENGTH),
  )
    .min(1)
    .max(JOURNEY_LIMITS.maximumConnectorTypes)
    .transform(
      (connectors) => [...new Set(connectors)],
    ),

  chargingEfficiencyPercentage: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumChargingEfficiencyPercentage)
    .max(JOURNEY_LIMITS.maximumChargingEfficiencyPercentage)
    .default(
      JOURNEY_DEFAULTS.chargingEfficiencyPercentage,
    ),
}).superRefine((vehicle, context) => {
  if (
    vehicle.targetSocPercentage <=
    vehicle.minimumSocPercentage
  ) {
    context.addIssue({
      code: 'custom',

      path: ['targetSocPercentage'],

      message:
        'Target charge must exceed the minimum battery reserve.',
    });
  }
});

// ============================================
// JOURNEY PREFERENCES
// ============================================

const preferencesSchema = z.object({
  optimisation: z.enum(
    JOURNEY_OPTIMISATIONS,
  ).default(
    JOURNEY_DEFAULTS.optimisation,
  ),

  preferredOperators: z.array(
    z.string()
      .trim()
      .min(1)
      .max(150),
  )
    .max(MAXIMUM_PREFERRED_OPERATORS)
    .default([])
    .transform(
      (operators) => [...new Set(operators)],
    ),

  preferredOperatorsOnly: z.boolean()
    .default(
      JOURNEY_DEFAULTS.preferredOperatorsOnly,
    ),

  allowMembershipChargers: z.boolean()
    .default(
      JOURNEY_DEFAULTS.allowMembershipChargers,
    ),

  allowPriorArrangementChargers: z.boolean()
    .default(
      JOURNEY_DEFAULTS.allowPriorArrangementChargers,
    ),

  allowRestrictedChargers: z.boolean()
    .default(
      JOURNEY_DEFAULTS.allowRestrictedChargers,
    ),

  corridorRadiusKm: z.number()
    .finite()
    .min(JOURNEY_LIMITS.minimumCorridorRadiusKm)
    .max(JOURNEY_LIMITS.maximumCorridorRadiusKm)
    .default(
      JOURNEY_DEFAULTS.corridorRadiusKm,
    ),

  maximumDetourMinutes: z.number()
    .int()
    .min(JOURNEY_LIMITS.minimumDetourMinutes)
    .max(JOURNEY_LIMITS.maximumDetourMinutes)
    .default(
      JOURNEY_DEFAULTS.maximumDetourMinutes,
    ),

  minimumChargingPowerKw: z.number()
    .finite()
    .min(0)
    .max(JOURNEY_LIMITS.maximumVehicleChargingPowerKw)
    .default(
      JOURNEY_DEFAULTS.minimumChargingPowerKw,
    ),

  maximumGreenWaitingMinutes: z.number()
    .int()
    .min(0)
    .max(JOURNEY_LIMITS.maximumGreenWaitingMinutes)
    .default(
      JOURNEY_DEFAULTS.maximumGreenWaitingMinutes,
    ),
}).superRefine((preferences, context) => {
  if (
    preferences.preferredOperatorsOnly &&
    preferences.preferredOperators.length === 0
  ) {
    context.addIssue({
      code: 'custom',

      path: ['preferredOperators'],

      message:
        'Select at least one preferred operator.',
    });
  }
});

// ============================================
// DEPARTURE TIME VALIDATION
// ============================================

const departureSchema = z.iso.datetime({
  offset: true,
}).refine(
  (value) => {
    const timestamp = Date.parse(value);
    const now = Date.now();

    const maximumTimestamp =
      now +
      JOURNEY_LIMITS.maximumDepartureDaysAhead *
        24 * 60 * 60 * 1000;

    return (
      Number.isFinite(timestamp) &&
      timestamp >= now &&
      timestamp <= maximumTimestamp
    );
  },
  {
    message:
      'Departure must be within the supported future date range.',
  },
);

// ============================================
// COMPLETE REQUEST SCHEMA
// ============================================

export const journeyPlanRequestSchema = z.object({
  countryCode: z.literal('GB'),

  origin: locationSchema,

  destination: locationSchema,

  waypoints: z.array(waypointSchema)
    .max(JOURNEY_LIMITS.maximumWaypoints)
    .default([]),

  departureAt: departureSchema,

  vehicle: vehicleSchema,

  preferences: preferencesSchema,
}).superRefine((request, context) => {
  const locations = [
    request.origin,
    ...request.waypoints,
    request.destination,
  ];

  const identifiers = new Set<string>();

  for (const location of locations) {
    if (identifiers.has(location.id)) {
      context.addIssue({
        code: 'custom',

        path: ['waypoints'],

        message:
          'Journey location identifiers must be unique.',
      });

      break;
    }

    identifiers.add(location.id);
  }

  if (
    request.preferences.minimumChargingPowerKw >
    request.vehicle.maximumChargingPowerKw
  ) {
    context.addIssue({
      code: 'custom',

      path: [
        'preferences',
        'minimumChargingPowerKw',
      ],

      message:
        'Minimum charging power cannot exceed the vehicle charging power limit.',
    });
  }
});

// ============================================
// ERROR DETAILS
// ============================================

function formatValidationErrors(
  error: z.ZodError,
): {
  field: string;
  message: string;
}[] {
  return error.issues.map((issue) => ({
    field:
      issue.path.map(String).join('.') ||
      'request',

    message: issue.message,
  }));
}

// ============================================
// CREATE JOURNEY ROUTER
// ============================================

export function createJourneyRouter(
  dependencies: JourneyRouteDependencies,
): Router {
  const router = Router();

  let activePlans = 0;

  // ==========================================
  // POST /api/journey/plan
  // ==========================================

  router.post('/plan', async (req, res) => {
    res.setHeader(
      'Cache-Control',
      'no-store',
    );

    const input: unknown = req.body;

    const validation =
      journeyPlanRequestSchema.safeParse(input);

    if (!validation.success) {
      res.status(400).json({
        success: false,

        error: {
          code: 'INVALID_JOURNEY_REQUEST',

          message:
            'The journey request contains invalid data.',

          details: formatValidationErrors(
            validation.error,
          ),
        },
      });

      return;
    }

    if (
      activePlans >=
      MAXIMUM_CONCURRENT_PLANS
    ) {
      res.setHeader(
        'Retry-After',
        String(RETRY_AFTER_SECONDS),
      );

      res.status(429).json({
        success: false,

        error: {
          code: 'JOURNEY_RATE_LIMITED',

          message:
            'Another journey is being calculated. Please try again shortly.',
        },
      });

      return;
    }

    const request: JourneyPlanRequest =
      validation.data;

    activePlans += 1;

    try {
      // ======================================
      // LOAD REAL CHARGER CATALOGUE
      // ======================================

      let chargers:
        readonly JourneyCorridorCharger[];

      try {
        chargers =
          await dependencies.loadChargers();
      } catch {
        res.status(503).json({
          success: false,

          error: {
            code: 'JOURNEY_DATABASE_ERROR',

            message:
              'The charging station catalogue is currently unavailable.',
          },
        });

        return;
      }

      // ======================================
      // CONFIGURE PLANNER DEPENDENCIES
      // ======================================

      const plannerDependencies:
        JourneyPlannerDependencies = {
          getEnergyForecast:
            dependencies.getEnergyForecast ??
            getJourneyEnergyForecast,
        };

      if (dependencies.calculateRoute) {
        plannerDependencies.calculateRoute =
          dependencies.calculateRoute;
      }

      if (
        dependencies.checkReservationAvailability
      ) {
        plannerDependencies.checkReservationAvailability =
          dependencies.checkReservationAvailability;
      }

      // ======================================
      // CALCULATE JOURNEY
      // ======================================

      const result = await planJourney(
        request,
        chargers,
        plannerDependencies,
      );

      // A disconnected client cannot receive
      // the completed journey response.

      if (
        res.destroyed ||
        res.writableEnded
      ) {
        return;
      }

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      if (
        res.destroyed ||
        res.writableEnded
      ) {
        return;
      }

      // ======================================
      // ROUTING ERRORS
      // ======================================

      if (error instanceof JourneyRoutingError) {
        if (error.retryAfter !== undefined) {
          res.setHeader(
            'Retry-After',
            String(error.retryAfter),
          );
        }

        res.status(error.statusCode).json({
          success: false,

          error: {
            code: error.code,
            message: error.message,
          },
        });

        return;
      }

      // ======================================
      // VEHICLE ERRORS
      // ======================================

      if (error instanceof JourneyBatteryError) {
        res.status(error.statusCode).json({
          success: false,

          error: {
            code: error.code,
            message: error.message,
          },
        });

        return;
      }

      // ======================================
      // UNEXPECTED ERRORS
      // ======================================

      // Do not log request bodies, coordinates,
      // addresses or vehicle configurations.

      console.error(
        '[Journey Planner] Unexpected planning error.',
      );

      res.status(500).json({
        success: false,

        error: {
          code: 'JOURNEY_INTERNAL_ERROR',

          message:
            'The journey could not be calculated. Please try again.',
        },
      });
    } finally {
      activePlans = Math.max(
        0,
        activePlans - 1,
      );
    }
  });

  return router;
}
