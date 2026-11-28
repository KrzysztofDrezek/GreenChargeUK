
import {
  createHash,
} from 'node:crypto';

import { z } from 'zod';

import {
  createReservation,
  findReservationById,
  listReservations,
  cancelReservation,
  getReservationAvailability,
  hasReservationConflict,
  ReservationRepositoryError,
} from '../repositories/reservation.repository.js';

import type {
  Reservation,
  ReservationListResult,
  ReservationAvailability,
} from '../repositories/reservation.repository.js';

import {
  findChargerById,
} from '../repositories/charger.repository.js';

import {
  classifyChargerAccess,
  canCreateDemoReservation,
} from './charger-access.service.js';

// ============================================
// RESERVATION CONSTANTS
// ============================================

export const MIN_RESERVATION_HOURS = 1;

export const MAX_RESERVATION_HOURS = 6;

export const MAX_AVAILABILITY_DAYS = 31;

const DEFAULT_PAGE_LIMIT = 20;

const MAX_PAGE_LIMIT = 100;

const MILLISECONDS_PER_HOUR =
  60 * 60 * 1000;

const MILLISECONDS_PER_DAY =
  24 * MILLISECONDS_PER_HOUR;

// ============================================
// VALIDATION SCHEMAS
// ============================================

const uuidSchema = z.uuid();

const ownerTokenSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{64}$/,
    'Invalid reservation owner token.',
  );

const timestampSchema = z
  .iso
  .datetime({
    offset: true,
  });

const reservationStatusSchema = z.enum([
  'confirmed',
  'cancelled',
]);

export const createReservationSchema = z
  .object({
    chargerId: uuidSchema,

    startsAt: timestampSchema,

    durationHours: z
      .number()
      .int()
      .min(MIN_RESERVATION_HOURS)
      .max(MAX_RESERVATION_HOURS),

    accessConfirmed: z
      .boolean()
      .default(false),
  })
  .strict();

export const reservationListSchema = z
  .object({
    status:
      reservationStatusSchema.optional(),

    upcomingOnly: z
      .boolean()
      .default(false),

    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_PAGE_LIMIT)
      .default(DEFAULT_PAGE_LIMIT),

    offset: z
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .default(0),
  })
  .strict();

export const reservationAvailabilitySchema = z
  .object({
    from: timestampSchema,

    to: timestampSchema,
  })
  .strict();

// ============================================
// SERVICE ERROR TYPES
// ============================================

export type ReservationServiceErrorCode =
  | 'INVALID_OWNER_TOKEN'
  | 'INVALID_RESERVATION_INPUT'
  | 'INVALID_RESERVATION_QUERY'
  | 'INVALID_RESERVATION_ID'
  | 'INVALID_CHARGER_ID'
  | 'INVALID_AVAILABILITY_RANGE'
  | 'RESERVATION_IN_PAST'
  | 'RESERVATION_CONFLICT'
  | 'RESERVATION_NOT_FOUND'
  | 'RESERVATION_ALREADY_CANCELLED'
  | 'RESERVATION_ALREADY_STARTED'
  | 'CHARGER_NOT_FOUND'
  | 'ACCESS_CONFIRMATION_REQUIRED'
  | 'CHARGER_ACCESS_UNKNOWN'
  | 'RESERVATION_DATABASE_ERROR';

export interface ReservationValidationIssue {
  field: string;
  message: string;
}

export class ReservationServiceError extends Error {
  constructor(
    public readonly code:
      ReservationServiceErrorCode,

    message: string,

    public readonly statusCode: number,

    public readonly details:
      ReservationValidationIssue[] = [],
  ) {
    super(message);

    this.name =
      'ReservationServiceError';
  }
}

// ============================================
// SERVICE RESPONSE TYPES
// ============================================

export interface DemoReservation
  extends Reservation {
  simulated: true;
}

export interface DemoReservationList
  extends Omit<
    ReservationListResult,
    'reservations'
  > {
  simulated: true;

  reservations: DemoReservation[];
}

export interface DemoReservationAvailability
  extends ReservationAvailability {
  simulated: true;
}

// ============================================
// VALIDATION ERROR MAPPING
// ============================================

function mapValidationIssues(
  error: z.ZodError,
): ReservationValidationIssue[] {
  return error.issues.map((issue) => ({
    field:
      issue.path
        .map(String)
        .join('.') ||
      'input',

    message: issue.message,
  }));
}

// ============================================
// DATABASE ERROR HANDLING
// ============================================

function handleDatabaseError(
  error: unknown,
): never {
  if (
    error instanceof ReservationServiceError
  ) {
    throw error;
  }

  if (
    error instanceof ReservationRepositoryError
  ) {
    switch (error.code) {
      case 'RESERVATION_CONFLICT':
        throw new ReservationServiceError(
          'RESERVATION_CONFLICT',

          'The charging station is already reserved during this period.',

          409,
        );

      case 'RESERVATION_IN_PAST':
        throw new ReservationServiceError(
          'RESERVATION_IN_PAST',

          'A reservation cannot start in the past.',

          400,
        );

      case 'CHARGER_NOT_FOUND':
        throw new ReservationServiceError(
          'CHARGER_NOT_FOUND',

          'The requested charging station was not found.',

          404,
        );

      case 'RESERVATION_NOT_FOUND':
        throw new ReservationServiceError(
          'RESERVATION_NOT_FOUND',

          'The requested reservation was not found.',

          404,
        );

      case 'RESERVATION_REFERENCE_ERROR':
        throw new ReservationServiceError(
          'RESERVATION_DATABASE_ERROR',

          'Unable to create the reservation. Please try again.',

          503,
        );
    }
  }

  console.error(
    '[Reservation Service] Database operation failed.',
  );

  throw new ReservationServiceError(
    'RESERVATION_DATABASE_ERROR',

    'The reservation service is currently unavailable.',

    503,
  );
}

// ============================================
// ANONYMOUS RESERVATION OWNERSHIP
// ============================================

export function hashOwnerToken(
  input: unknown,
): string {
  const validation =
    ownerTokenSchema.safeParse(input);

  if (!validation.success) {
    throw new ReservationServiceError(
      'INVALID_OWNER_TOKEN',

      'A valid reservation owner token is required.',

      401,
    );
  }

  return createHash('sha256')
    .update(
      validation.data.toLowerCase(),
      'utf8',
    )
    .digest('hex');
}

// ============================================
// IDENTIFIER VALIDATION
// ============================================

function validateReservationId(
  input: unknown,
): string {
  const validation =
    uuidSchema.safeParse(input);

  if (!validation.success) {
    throw new ReservationServiceError(
      'INVALID_RESERVATION_ID',

      'Invalid reservation identifier.',

      400,
    );
  }

  return validation.data;
}

function validateChargerId(
  input: unknown,
): string {
  const validation =
    uuidSchema.safeParse(input);

  if (!validation.success) {
    throw new ReservationServiceError(
      'INVALID_CHARGER_ID',

      'Invalid charging station identifier.',

      400,
    );
  }

  return validation.data;
}

// ============================================
// SIMULATED RESERVATION MAPPING
// ============================================

function toDemoReservation(
  reservation: Reservation,
): DemoReservation {
  return {
    ...reservation,

    simulated: true,
  };
}

// ============================================
// RESERVATION TIME CALCULATION
// ============================================

export interface ReservationTimeRange {
  startsAt: string;
  endsAt: string;
  durationHours: number;
}

export function calculateReservationTimeRange(
  startsAt: string,

  durationHours: number,

  now = Date.now(),
): ReservationTimeRange {
  if (
    !timestampSchema.safeParse(startsAt).success ||
    !Number.isInteger(durationHours) ||
    durationHours < MIN_RESERVATION_HOURS ||
    durationHours > MAX_RESERVATION_HOURS ||
    !Number.isFinite(now)
  ) {
    throw new ReservationServiceError(
      'INVALID_RESERVATION_INPUT',

      'Invalid reservation start time or duration.',

      400,
    );
  }

  const startTime =
    Date.parse(startsAt);

  if (!Number.isFinite(startTime)) {
    throw new ReservationServiceError(
      'INVALID_RESERVATION_INPUT',

      'Invalid reservation start time.',

      400,
    );
  }

  if (startTime <= now) {
    throw new ReservationServiceError(
      'RESERVATION_IN_PAST',

      'The reservation must start in the future.',

      400,
    );
  }

  const endTime =
    startTime +
    durationHours *
      MILLISECONDS_PER_HOUR;

  const endDate = new Date(endTime);

  if (
    !Number.isFinite(endDate.getTime())
  ) {
    throw new ReservationServiceError(
      'INVALID_RESERVATION_INPUT',

      'Invalid reservation end time.',

      400,
    );
  }

  return {
    startsAt:
      new Date(startTime).toISOString(),

    endsAt:
      endDate.toISOString(),

    durationHours,
  };
}

// ============================================
// CREATE DEMO RESERVATION
// ============================================

export async function createDemoReservation(
  ownerToken: unknown,

  input: unknown,
): Promise<DemoReservation> {
  const ownerTokenHash =
    hashOwnerToken(ownerToken);

  const validation =
    createReservationSchema.safeParse(
      input,
    );

  if (!validation.success) {
    throw new ReservationServiceError(
      'INVALID_RESERVATION_INPUT',

      'Invalid reservation details.',

      400,

      mapValidationIssues(
        validation.error,
      ),
    );
  }

  const {
    chargerId,

    startsAt,

    durationHours,

    accessConfirmed,
  } = validation.data;

  const timeRange =
    calculateReservationTimeRange(
      startsAt,

      durationHours,
    );

  try {
    const charger =
      await findChargerById(
        chargerId,
      );

    if (!charger) {
      throw new ReservationServiceError(
        'CHARGER_NOT_FOUND',

        'The requested charging station was not found.',

        404,
      );
    }

    const access =
      classifyChargerAccess(
        charger.usageType,
      );

    if (
      access.bookingEligibility ===
      'unavailable'
    ) {
      throw new ReservationServiceError(
        'CHARGER_ACCESS_UNKNOWN',

        'Access requirements for this charging station are unknown.',

        403,
      );
    }

    if (
      !canCreateDemoReservation(
        charger.usageType,

        accessConfirmed,
      )
    ) {
      throw new ReservationServiceError(
        'ACCESS_CONFIRMATION_REQUIRED',

        'You must confirm that you meet the charging station access requirements.',

        403,
      );
    }

    const conflict =
      await hasReservationConflict(
        chargerId,

        timeRange.startsAt,

        timeRange.endsAt,
      );

    if (conflict) {
      throw new ReservationServiceError(
        'RESERVATION_CONFLICT',

        'The charging station is already reserved during this period.',

        409,
      );
    }

    const reservation =
      await createReservation({
        chargerId,

        ownerTokenHash,

        startsAt:
          timeRange.startsAt,

        endsAt:
          timeRange.endsAt,

        durationHours:
          timeRange.durationHours,
      });

    return toDemoReservation(
      reservation,
    );
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}

// ============================================
// GET INDIVIDUAL RESERVATION
// ============================================

export async function getDemoReservation(
  ownerToken: unknown,

  reservationId: unknown,
): Promise<DemoReservation> {
  const ownerTokenHash =
    hashOwnerToken(ownerToken);

  const id =
    validateReservationId(
      reservationId,
    );

  try {
    const reservation =
      await findReservationById(
        id,

        ownerTokenHash,
      );

    if (!reservation) {
      throw new ReservationServiceError(
        'RESERVATION_NOT_FOUND',

        'The requested reservation was not found.',

        404,
      );
    }

    return toDemoReservation(
      reservation,
    );
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}

// ============================================
// LIST OWN RESERVATIONS
// ============================================

export async function getDemoReservations(
  ownerToken: unknown,

  input: unknown = {},
): Promise<DemoReservationList> {
  const ownerTokenHash =
    hashOwnerToken(ownerToken);

  const validation =
    reservationListSchema.safeParse(
      input,
    );

  if (!validation.success) {
    throw new ReservationServiceError(
      'INVALID_RESERVATION_QUERY',

      'Invalid reservation list parameters.',

      400,

      mapValidationIssues(
        validation.error,
      ),
    );
  }

  try {
    const result =
      await listReservations({
        ownerTokenHash,

        ...validation.data,
      });

    return {
      ...result,

      simulated: true,

      reservations:
        result.reservations.map(
          toDemoReservation,
        ),
    };
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}

// ============================================
// CANCEL OWN RESERVATION
// ============================================

export async function cancelDemoReservation(
  ownerToken: unknown,

  reservationId: unknown,
): Promise<DemoReservation> {
  const ownerTokenHash =
    hashOwnerToken(ownerToken);

  const id =
    validateReservationId(
      reservationId,
    );

  try {
    const cancelled =
      await cancelReservation(
        id,

        ownerTokenHash,
      );

    if (cancelled) {
      return toDemoReservation(
        cancelled,
      );
    }

    const existing =
      await findReservationById(
        id,

        ownerTokenHash,
      );

    if (!existing) {
      throw new ReservationServiceError(
        'RESERVATION_NOT_FOUND',

        'The requested reservation was not found.',

        404,
      );
    }

    if (
      existing.status === 'cancelled'
    ) {
      throw new ReservationServiceError(
        'RESERVATION_ALREADY_CANCELLED',

        'This reservation has already been cancelled.',

        409,
      );
    }

    if (
      Date.parse(existing.startsAt) <=
      Date.now()
    ) {
      throw new ReservationServiceError(
        'RESERVATION_ALREADY_STARTED',

        'A reservation cannot be cancelled after it has started.',

        409,
      );
    }

    throw new ReservationServiceError(
      'RESERVATION_DATABASE_ERROR',

      'Unable to cancel the reservation. Please try again.',

      503,
    );
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}

// ============================================
// AVAILABILITY RANGE VALIDATION
// ============================================

export function validateAvailabilityRange(
  input: unknown,
): {
  from: string;
  to: string;
} {
  const validation =
    reservationAvailabilitySchema.safeParse(
      input,
    );

  if (!validation.success) {
    throw new ReservationServiceError(
      'INVALID_AVAILABILITY_RANGE',

      'Invalid availability date range.',

      400,

      mapValidationIssues(
        validation.error,
      ),
    );
  }

  const fromTime =
    Date.parse(
      validation.data.from,
    );

  const toTime =
    Date.parse(
      validation.data.to,
    );

  if (
    !Number.isFinite(fromTime) ||
    !Number.isFinite(toTime) ||
    toTime <= fromTime
  ) {
    throw new ReservationServiceError(
      'INVALID_AVAILABILITY_RANGE',

      'The end of the availability range must be after its start.',

      400,
    );
  }

  const maximumRange =
    MAX_AVAILABILITY_DAYS *
    MILLISECONDS_PER_DAY;

  if (
    toTime - fromTime >
    maximumRange
  ) {
    throw new ReservationServiceError(
      'INVALID_AVAILABILITY_RANGE',

      `Availability queries cannot exceed ${MAX_AVAILABILITY_DAYS} days.`,

      400,
    );
  }

  return {
    from:
      new Date(fromTime).toISOString(),

    to:
      new Date(toTime).toISOString(),
  };
}

// ============================================
// PUBLIC DEMO AVAILABILITY CALENDAR
// ============================================

export async function getDemoReservationAvailability(
  chargerId: unknown,

  input: unknown,
): Promise<DemoReservationAvailability> {
  const id =
    validateChargerId(
      chargerId,
    );

  const range =
    validateAvailabilityRange(
      input,
    );

  try {
    const charger =
      await findChargerById(id);

    if (!charger) {
      throw new ReservationServiceError(
        'CHARGER_NOT_FOUND',

        'The requested charging station was not found.',

        404,
      );
    }

    const availability =
      await getReservationAvailability(
        id,

        range.from,

        range.to,
      );

    return {
      ...availability,

      simulated: true,
    };
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}
