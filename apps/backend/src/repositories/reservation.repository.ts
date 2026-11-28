
import {
  randomBytes,
} from 'node:crypto';

import {
  getPool,
} from '../database/pool.js';

// ============================================
// RESERVATION TYPES
// ============================================

export type ReservationStatus =
  | 'confirmed'
  | 'cancelled';

export interface Reservation {
  id: string;
  chargerId: string;
  chargerName: string;
  operator: string | null;
  city: string | null;
  bookingReference: string;
  startsAt: string;
  endsAt: string;
  durationHours: number;
  status: ReservationStatus;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
}

export interface CreateReservationInput {
  chargerId: string;
  ownerTokenHash: string;
  startsAt: string;
  endsAt: string;
  durationHours: number;
}

export interface ReservationListOptions {
  ownerTokenHash: string;
  status?: ReservationStatus;
  upcomingOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface ReservationListResult {
  reservations: Reservation[];
  total: number;
  limit: number;
  offset: number;
}

export interface ReservedTimeSlot {
  startsAt: string;
  endsAt: string;
}

export interface ReservationAvailability {
  chargerId: string;
  from: string;
  to: string;
  reservedSlots: ReservedTimeSlot[];
}

export type ReservationRepositoryErrorCode =
  | 'RESERVATION_CONFLICT'
  | 'RESERVATION_IN_PAST'
  | 'CHARGER_NOT_FOUND'
  | 'RESERVATION_NOT_FOUND'
  | 'RESERVATION_REFERENCE_ERROR';

export class ReservationRepositoryError extends Error {
  constructor(
    public readonly code:
      ReservationRepositoryErrorCode,

    message: string,
  ) {
    super(message);

    this.name =
      'ReservationRepositoryError';
  }
}

// ============================================
// DATABASE TYPES
// ============================================

interface ReservationRow {
  id: string;
  charger_id: string;
  charger_name: string;
  operator: string | null;
  city: string | null;
  booking_reference: string;
  starts_at: Date;
  ends_at: Date;
  duration_hours: number;
  status: ReservationStatus;
  created_at: Date;
  updated_at: Date;
  cancelled_at: Date | null;
}

interface CountRow {
  count: string;
}

interface ReservedTimeSlotRow {
  starts_at: Date;
  ends_at: Date;
}

interface PostgreSqlError {
  code?: string;
  constraint?: string;
}

const DEFAULT_PAGE_LIMIT = 20;

const MAX_PAGE_LIMIT = 100;

const MAX_REFERENCE_ATTEMPTS = 5;

// ============================================
// SHARED SELECT
// ============================================

const RESERVATION_SELECT = `
  SELECT
    r.id,
    r.charger_id,
    c.name AS charger_name,
    c.operator,
    c.city,
    r.booking_reference,
    r.starts_at,
    r.ends_at,
    r.duration_hours,
    r.status,
    r.created_at,
    r.updated_at,
    r.cancelled_at
  FROM public.reservations r
  INNER JOIN public.chargers c
    ON c.id = r.charger_id
`;

// ============================================
// ROW MAPPING
// ============================================

function mapReservation(
  row: ReservationRow,
): Reservation {
  return {
    id: row.id,

    chargerId: row.charger_id,

    chargerName: row.charger_name,

    operator: row.operator,

    city: row.city,

    bookingReference: row.booking_reference,

    startsAt:
      row.starts_at.toISOString(),

    endsAt:
      row.ends_at.toISOString(),

    durationHours: row.duration_hours,

    status: row.status,

    createdAt:
      row.created_at.toISOString(),

    updatedAt:
      row.updated_at.toISOString(),

    cancelledAt:
      row.cancelled_at?.toISOString() ??
      null,
  };
}

// ============================================
// BOOKING REFERENCE
// ============================================

export function generateBookingReference():
  string {
  const reference = randomBytes(4)
    .toString('hex')
    .toUpperCase();

  return `GC-${reference}`;
}

// ============================================
// DATABASE ERROR HANDLING
// ============================================

function getPostgreSqlError(
  error: unknown,
): PostgreSqlError {
  if (
    typeof error !== 'object' ||
    error === null
  ) {
    return {};
  }

  return error;
}

function handleDatabaseError(
  error: unknown,
): never {
  const databaseError =
    getPostgreSqlError(error);

  if (
    databaseError.code === '23P01'
  ) {
    throw new ReservationRepositoryError(
      'RESERVATION_CONFLICT',

      'The charging station is already reserved during this period.',
    );
  }

  if (
    databaseError.code === '23503'
  ) {
    throw new ReservationRepositoryError(
      'CHARGER_NOT_FOUND',

      'The requested charging station does not exist.',
    );
  }

  if (
    databaseError.code === '23514' &&
    databaseError.constraint ===
      'reservations_future_start_check'
  ) {
    throw new ReservationRepositoryError(
      'RESERVATION_IN_PAST',

      'A reservation cannot start in the past.',
    );
  }

  throw error;
}

// ============================================
// CREATE RESERVATION
// ============================================

export async function createReservation(
  input: CreateReservationInput,
): Promise<Reservation> {
  for (
    let attempt = 0;
    attempt < MAX_REFERENCE_ATTEMPTS;
    attempt += 1
  ) {
    const bookingReference =
      generateBookingReference();

    try {
      const result =
        await getPool().query<ReservationRow>(
          `
          WITH inserted AS (
            INSERT INTO public.reservations (
              charger_id,
              owner_token_hash,
              booking_reference,
              starts_at,
              ends_at,
              duration_hours,
              status
            )
            VALUES (
              $1,
              $2,
              $3,
              $4::timestamptz,
              $5::timestamptz,
              $6,
              'confirmed'
            )
            RETURNING *
          )
          SELECT
            r.id,
            r.charger_id,
            c.name AS charger_name,
            c.operator,
            c.city,
            r.booking_reference,
            r.starts_at,
            r.ends_at,
            r.duration_hours,
            r.status,
            r.created_at,
            r.updated_at,
            r.cancelled_at
          FROM inserted r
          INNER JOIN public.chargers c
            ON c.id = r.charger_id
          `,
          [
            input.chargerId,

            input.ownerTokenHash,

            bookingReference,

            input.startsAt,

            input.endsAt,

            input.durationHours,
          ],
        );

      const reservation =
        result.rows[0];

      if (!reservation) {
        throw new Error(
          'Reservation creation returned no result.',
        );
      }

      return mapReservation(
        reservation,
      );
    } catch (error: unknown) {
      const databaseError =
        getPostgreSqlError(error);

      if (
        databaseError.code === '23505' &&
        databaseError.constraint ===
          'reservations_booking_reference_key'
      ) {
        continue;
      }

      return handleDatabaseError(error);
    }
  }

  throw new ReservationRepositoryError(
    'RESERVATION_REFERENCE_ERROR',

    'Unable to generate a unique booking reference.',
  );
}

// ============================================
// FIND RESERVATION BY ID AND OWNER
// ============================================

export async function findReservationById(
  reservationId: string,

  ownerTokenHash: string,
): Promise<Reservation | null> {
  const result =
    await getPool().query<ReservationRow>(
      `
      ${RESERVATION_SELECT}

      WHERE r.id = $1

      AND r.owner_token_hash = $2

      LIMIT 1
      `,
      [
        reservationId,

        ownerTokenHash,
      ],
    );

  const reservation =
    result.rows[0];

  return reservation
    ? mapReservation(reservation)
    : null;
}

// ============================================
// LIST USER RESERVATIONS
// ============================================

export async function listReservations(
  options: ReservationListOptions,
): Promise<ReservationListResult> {
  const limit =
    options.limit ??
    DEFAULT_PAGE_LIMIT;

  const offset =
    options.offset ?? 0;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_PAGE_LIMIT
  ) {
    throw new RangeError(
      'Invalid reservation list limit.',
    );
  }

  if (
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    throw new RangeError(
      'Invalid reservation list offset.',
    );
  }

  const values: Array<
    string | number
  > = [];

  const conditions: string[] = [];

  function addParameter(
    value: string | number,
  ): string {
    values.push(value);

    return `$${values.length}`;
  }

  const ownerParameter =
    addParameter(
      options.ownerTokenHash,
    );

  conditions.push(`
    r.owner_token_hash =
    ${ownerParameter}
  `);

  if (options.status !== undefined) {
    const statusParameter =
      addParameter(options.status);

    conditions.push(`
      r.status =
      ${statusParameter}
    `);
  }

  if (options.upcomingOnly === true) {
    conditions.push(`
      r.status = 'confirmed'
      AND r.ends_at > NOW()
    `);
  }

  const whereClause =
    conditions.join(' AND ');

  const countResult =
    await getPool().query<CountRow>(
      `
      SELECT COUNT(*) AS count

      FROM public.reservations r

      WHERE ${whereClause}
      `,
      [...values],
    );

  const total = Number(
    countResult.rows[0]?.count ?? 0,
  );

  const limitParameter =
    addParameter(limit);

  const offsetParameter =
    addParameter(offset);

  const result =
    await getPool().query<ReservationRow>(
      `
      ${RESERVATION_SELECT}

      WHERE ${whereClause}

      ORDER BY
        r.starts_at DESC,
        r.id ASC

      LIMIT ${limitParameter}

      OFFSET ${offsetParameter}
      `,
      values,
    );

  return {
    reservations:
      result.rows.map(mapReservation),

    total,

    limit,

    offset,
  };
}

// ============================================
// CANCEL RESERVATION
// ============================================

export async function cancelReservation(
  reservationId: string,

  ownerTokenHash: string,
): Promise<Reservation | null> {
  const result =
    await getPool().query<ReservationRow>(
      `
      WITH cancelled AS (
        UPDATE public.reservations

        SET
          status = 'cancelled',
          cancelled_at = NOW(),
          updated_at = NOW()

        WHERE id = $1

        AND owner_token_hash = $2

        AND status = 'confirmed'

        AND starts_at > NOW()

        RETURNING *
      )
      SELECT
        r.id,
        r.charger_id,
        c.name AS charger_name,
        c.operator,
        c.city,
        r.booking_reference,
        r.starts_at,
        r.ends_at,
        r.duration_hours,
        r.status,
        r.created_at,
        r.updated_at,
        r.cancelled_at
      FROM cancelled r

      INNER JOIN public.chargers c
        ON c.id = r.charger_id
      `,
      [
        reservationId,

        ownerTokenHash,
      ],
    );

  const reservation =
    result.rows[0];

  return reservation
    ? mapReservation(reservation)
    : null;
}

// ============================================
// CHARGER AVAILABILITY
// ============================================

export async function getReservationAvailability(
  chargerId: string,

  from: string,

  to: string,
): Promise<ReservationAvailability> {
  const result =
    await getPool().query<ReservedTimeSlotRow>(
      `
      SELECT
        starts_at,
        ends_at

      FROM public.reservations

      WHERE charger_id = $1

      AND status = 'confirmed'

      AND starts_at < $3::timestamptz

      AND ends_at > $2::timestamptz

      ORDER BY starts_at ASC
      `,
      [
        chargerId,

        from,

        to,
      ],
    );

  return {
    chargerId,

    from,

    to,

    reservedSlots: result.rows.map(
      (row) => ({
        startsAt:
          row.starts_at.toISOString(),

        endsAt:
          row.ends_at.toISOString(),
      }),
    ),
  };
}

// ============================================
// CHECK RESERVATION CONFLICT
// ============================================

export async function hasReservationConflict(
  chargerId: string,

  startsAt: string,

  endsAt: string,
): Promise<boolean> {
  const result =
    await getPool().query<{
      conflict: boolean;
    }>(
      `
      SELECT EXISTS (
        SELECT 1

        FROM public.reservations

        WHERE charger_id = $1

        AND status = 'confirmed'

        AND starts_at < $3::timestamptz

        AND ends_at > $2::timestamptz
      ) AS conflict
      `,
      [
        chargerId,

        startsAt,

        endsAt,
      ],
    );

  return result.rows[0]?.conflict ?? false;
}
