
import { Router } from 'express';

import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import {
  createDemoReservation,
  getDemoReservation,
  getDemoReservations,
  cancelDemoReservation,
  getDemoReservationAvailability,
  ReservationServiceError,
} from '../services/reservation.service.js';

const router = Router();

const NUMERIC_QUERY_FIELDS = new Set([
  'limit',
  'offset',
]);

const BOOLEAN_QUERY_FIELDS = new Set([
  'upcomingOnly',
]);

// ============================================
// CACHE CONTROL
// ============================================

router.use(
  (
    _request: Request,
    response: Response,
    next: NextFunction,
  ): void => {
    response.setHeader(
      'Cache-Control',
      'no-store',
    );

    next();
  },
);

// ============================================
// OWNER TOKEN
// ============================================

function getOwnerToken(
  request: Request,
): string {
  const authorization =
    request.get('Authorization');

  if (!authorization) {
    throw new ReservationServiceError(
      'INVALID_OWNER_TOKEN',

      'A reservation owner token is required.',

      401,
    );
  }

  const match =
    /^Bearer ([a-fA-F0-9]{64})$/i.exec(
      authorization,
    );

  const token = match?.[1];

  if (!token) {
    throw new ReservationServiceError(
      'INVALID_OWNER_TOKEN',

      'Invalid reservation owner token.',

      401,
    );
  }

  return token;
}

// ============================================
// QUERY NORMALISATION
// ============================================

function normaliseQuery(
  query: Request['query'],
): Record<string, unknown> {
  const result: Record<string, unknown> =
    Object.create(null) as Record<string, unknown>;

  for (
    const [key, value]
    of Object.entries(query)
  ) {
    if (
      NUMERIC_QUERY_FIELDS.has(key) &&
      typeof value === 'string'
    ) {
      const trimmed = value.trim();

      if (!/^\d+$/.test(trimmed)) {
        result[key] = value;

        continue;
      }

      const numericValue =
        Number(trimmed);

      result[key] =
        Number.isSafeInteger(numericValue)
          ? numericValue
          : value;

      continue;
    }

    if (
      BOOLEAN_QUERY_FIELDS.has(key) &&
      typeof value === 'string'
    ) {
      if (value === 'true') {
        result[key] = true;

        continue;
      }

      if (value === 'false') {
        result[key] = false;

        continue;
      }
    }

    result[key] = value;
  }

  return result;
}

// ============================================
// ERROR HANDLING
// ============================================

function handleReservationError(
  error: unknown,

  response: Response,

  next: NextFunction,
): void {
  if (
    error instanceof ReservationServiceError
  ) {
    if (error.statusCode === 401) {
      response.setHeader(
        'WWW-Authenticate',
        'Bearer realm="GreenChargeUK"',
      );
    }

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

  next(error);
}

// ============================================
// CREATE DEMO RESERVATION
// POST /api/reservations
// ============================================

router.post(
  '/',
  async (
    request: Request,

    response: Response,

    next: NextFunction,
  ): Promise<void> => {
    try {
      const ownerToken =
        getOwnerToken(request);

      const input: unknown =
        request.body;

      const reservation =
        await createDemoReservation(
          ownerToken,

          input,
        );

      response.setHeader(
        'Location',

        `/api/reservations/${reservation.id}`,
      );

      response.status(201).json({
        success: true,

        data: reservation,
      });
    } catch (error: unknown) {
      handleReservationError(
        error,

        response,

        next,
      );
    }
  },
);

// ============================================
// LIST OWN DEMO RESERVATIONS
// GET /api/reservations
// ============================================

router.get(
  '/',
  async (
    request: Request,

    response: Response,

    next: NextFunction,
  ): Promise<void> => {
    try {
      const ownerToken =
        getOwnerToken(request);

      const query =
        normaliseQuery(request.query);

      const result =
        await getDemoReservations(
          ownerToken,

          query,
        );

      response.status(200).json({
        success: true,

        data: result,
      });
    } catch (error: unknown) {
      handleReservationError(
        error,

        response,

        next,
      );
    }
  },
);

// ============================================
// PUBLIC DEMO AVAILABILITY
// GET /api/reservations/availability/:chargerId
// ============================================

router.get(
  '/availability/:chargerId',
  async (
    request: Request,

    response: Response,

    next: NextFunction,
  ): Promise<void> => {
    try {
      const query =
        normaliseQuery(request.query);

      const availability =
        await getDemoReservationAvailability(
          request.params.chargerId,

          query,
        );

      response.status(200).json({
        success: true,

        data: availability,
      });
    } catch (error: unknown) {
      handleReservationError(
        error,

        response,

        next,
      );
    }
  },
);

// ============================================
// GET OWN DEMO RESERVATION
// GET /api/reservations/:id
// ============================================

router.get(
  '/:id',
  async (
    request: Request,

    response: Response,

    next: NextFunction,
  ): Promise<void> => {
    try {
      const ownerToken =
        getOwnerToken(request);

      const reservation =
        await getDemoReservation(
          ownerToken,

          request.params.id,
        );

      response.status(200).json({
        success: true,

        data: reservation,
      });
    } catch (error: unknown) {
      handleReservationError(
        error,

        response,

        next,
      );
    }
  },
);

// ============================================
// CANCEL OWN DEMO RESERVATION
// PATCH /api/reservations/:id/cancel
// ============================================

router.patch(
  '/:id/cancel',
  async (
    request: Request,

    response: Response,

    next: NextFunction,
  ): Promise<void> => {
    try {
      const ownerToken =
        getOwnerToken(request);

      const reservation =
        await cancelDemoReservation(
          ownerToken,

          request.params.id,
        );

      response.status(200).json({
        success: true,

        data: reservation,
      });
    } catch (error: unknown) {
      handleReservationError(
        error,

        response,

        next,
      );
    }
  },
);

export default router;
