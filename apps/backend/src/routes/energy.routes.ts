
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

import { CarbonApiError } from '../services/carbon.service.js';

import { getEnergyMix } from '../services/energy.service.js';

import {
  getBestChargingWindow,
} from '../services/charging.service.js';

import {
  MIN_CHARGING_HOURS,
  MAX_CHARGING_HOURS,
} from '../types/energy.types.js';

const router = Router();

const startDateSchema = z.iso.date().optional();

const energyMixQuerySchema = z.object({
  startDate: startDateSchema,
});

const chargingWindowQuerySchema = z.object({
  startDate: startDateSchema,

  duration: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(MIN_CHARGING_HOURS)
        .max(MAX_CHARGING_HOURS),
    ),
});

function sendValidationError(
  res: Response,
  error: z.ZodError,
): void {
  res.status(400).json({
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message: 'The supplied query parameters are invalid.',
      details: error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    },
  });
}

// GET /api/energy/mix
router.get(
  '/mix',
  async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const result = energyMixQuerySchema.safeParse(
      req.query,
    );

    if (!result.success) {
      sendValidationError(res, result.error);
      return;
    }

    try {
      const data = await getEnergyMix(
        result.data.startDate,
      );

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error: unknown) {
      next(error);
    }
  },
);

// GET /api/energy/best-window
router.get(
  '/best-window',
  async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const result = chargingWindowQuerySchema.safeParse(
      req.query,
    );

    if (!result.success) {
      sendValidationError(res, result.error);
      return;
    }

    try {
      const data = await getBestChargingWindow(
        result.data.duration,
        result.data.startDate,
      );

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error: unknown) {
      next(error);
    }
  },
);

// Energy API error handler
router.use(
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

    if (error instanceof CarbonApiError) {
      res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });

      return;
    }

    next(error);
  },
);

export default router;
