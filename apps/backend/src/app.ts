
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

const app = express();

// Application security
app.disable('x-powered-by');

app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);

// Request parsing
app.use(express.json({ limit: '100kb' }));

// API information
app.get('/api', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      name: 'GreenCharge UK API',
      version: '1.0.0',
    },
  });
});

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
  });
});

// Application routes
app.use('/api/energy', energyRouter);

// Not found handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: 'The requested endpoint does not exist.',
    },
  });
});

// Global error handler
app.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    if (res.headersSent) {
      next(error);
      return;
    }

    if (
      error instanceof SyntaxError &&
      'status' in error &&
      error.status === 400
    ) {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'The request contains invalid JSON.',
        },
      });

      return;
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      error.status === 413
    ) {
      res.status(413).json({
        success: false,
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'The request payload is too large.',
        },
      });

      return;
    }

    console.error('Unhandled application error:', error);

    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
  },
);

export default app;
