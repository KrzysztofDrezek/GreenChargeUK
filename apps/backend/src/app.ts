
import express from 'express';

import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import cors from 'cors';

import helmet from 'helmet';

import { env } from './config/env.js';

import energyRouter from './routes/energy.routes.js';

import chargerRouter from './routes/charger.routes.js';

import reservationRouter from './routes/reservation.routes.js';

import geocodingRoutes from './routes/geocoding.routes.js';

import {
  createJourneyRouter,
} from './routes/journey.routes.js';

import {
  journeyIntegrationDependencies,
} from './services/journey-integration.service.js';

const app = express();

// ============================================
// SECURITY MIDDLEWARE
// ============================================

app.disable('x-powered-by');

app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,

    methods: [
      'GET',
      'POST',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],

    allowedHeaders: [
      'Content-Type',
      'Authorization',
    ],

    exposedHeaders: [
      'Location',
      'Retry-After',
    ],
  }),
);

// ============================================
// REQUEST BODY PARSING
// ============================================

app.use(
  express.json({
    limit: '100kb',
  }),
);

// ============================================
// API INFORMATION
// ============================================

app.get(
  '/api',
  (
    _request: Request,
    response: Response,
  ): void => {
    response.status(200).json({
      success: true,

      data: {
        name: 'GreenCharge UK API',

        version: '1.0.0',
      },
    });
  },
);

// ============================================
// HEALTH CHECK
// ============================================

app.get(
  '/api/health',
  (
    _request: Request,
    response: Response,
  ): void => {
    response.status(200).json({
      success: true,

      data: {
        status: 'ok',

        timestamp:
          new Date().toISOString(),
      },
    });
  },
);

// ============================================
// API ROUTES
// ============================================

app.use(
  '/api/energy',
  energyRouter,
);

app.use(
  '/api/chargers',
  chargerRouter,
);

app.use(
  '/api/reservations',
  reservationRouter,
);

app.use(
  '/api/geocoding',
  geocodingRoutes,
);

app.use(
  '/api/journey',
  createJourneyRouter(
    journeyIntegrationDependencies,
  ),
);

// ============================================
// ROUTE NOT FOUND
// ============================================

app.use(
  (
    _request: Request,
    response: Response,
  ): void => {
    response.status(404).json({
      success: false,

      error: {
        code: 'ROUTE_NOT_FOUND',

        message: 'The requested route was not found.',
      },
    });
  },
);

// ============================================
// GLOBAL ERROR HANDLER
// ============================================

interface HttpError {
  type?: string;

  status?: number;

  statusCode?: number;
}

function getHttpError(
  error: unknown,
): HttpError {
  if (
    typeof error !== 'object' ||
    error === null
  ) {
    return {};
  }

  return error;
}

app.use(
  (
    error: unknown,

    _request: Request,

    response: Response,

    next: NextFunction,
  ): void => {
    if (response.headersSent) {
      next(error);

      return;
    }

    const httpError =
      getHttpError(error);

    if (
      httpError.type ===
      'entity.parse.failed'
    ) {
      response.status(400).json({
        success: false,

        error: {
          code: 'INVALID_JSON',

          message: 'Invalid JSON request body.',
        },
      });

      return;
    }

    if (
      httpError.type ===
        'entity.too.large' ||
      httpError.status === 413 ||
      httpError.statusCode === 413
    ) {
      response.status(413).json({
        success: false,

        error: {
          code: 'PAYLOAD_TOO_LARGE',

          message: 'Request payload is too large.',
        },
      });

      return;
    }

    console.error(
      '[GreenChargeUK] Unhandled server error:',

      error instanceof Error
        ? error.name
        : 'Unknown error',
    );

    response.status(500).json({
      success: false,

      error: {
        code: 'INTERNAL_SERVER_ERROR',

        message: 'An unexpected server error occurred.',
      },
    });
  },
);

export default app;
