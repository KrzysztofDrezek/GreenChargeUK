
import { apiClient, ApiClientError } from './api.client';

import {
  isValidReservationOwnerToken,
} from './reservationOwner.storage';

import {
  RESERVATION_LIMITS,
  RESERVATION_DURATIONS,
  RESERVATION_STATUSES,
} from '../types/reservation.types';

import type {
  CreateReservationRequest,
  DemoReservation,
  ReservationListQuery,
  ReservationListResponse,
  ReservationAvailabilityQuery,
  ReservationAvailabilityResponse,
} from '../types/reservation.types';

// ============================================
// REQUEST OPTIONS
// ============================================

export interface ReservationRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ReservationOwnerOptions
  extends ReservationRequestOptions {
  ownerToken: string;
}

// ============================================
// VALIDATION HELPERS
// ============================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TIMEZONE_PATTERN =
  /(?:Z|[+-]\d{2}:\d{2})$/i;

function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function isValidTimestamp(value: string): boolean {
  return (
    TIMEZONE_PATTERN.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function validateOwnerToken(token: string): string {
  if (!isValidReservationOwnerToken(token)) {
    throw new ApiClientError(
      'INVALID_OWNER_TOKEN',
      'Your reservation identity is unavailable.',
      401,
    );
  }

  return token.toLowerCase();
}

function validateChargerId(chargerId: string): void {
  if (!isValidUuid(chargerId)) {
    throw new ApiClientError(
      'INVALID_CHARGER_ID',
      'Please select a valid charging station.',
      400,
    );
  }
}

function validateReservationId(reservationId: string): void {
  if (!isValidUuid(reservationId)) {
    throw new ApiClientError(
      'INVALID_RESERVATION_ID',
      'Invalid reservation identifier.',
      400,
    );
  }
}

function invalidResponse(): ApiClientError {
  return new ApiClientError(
    'INVALID_RESERVATION_RESPONSE',
    'The server returned invalid reservation data.',
    502,
  );
}

// ============================================
// CREATE REQUEST VALIDATION
// ============================================

export function validateCreateReservation(
  request: CreateReservationRequest,
): void {
  validateChargerId(request.chargerId);

  if (!isValidTimestamp(request.startsAt)) {
    throw new ApiClientError(
      'INVALID_RESERVATION_INPUT',
      'Select a valid reservation start time.',
      400,
      [{
        field: 'startsAt',
        message: 'A valid date and time is required.',
      }],
    );
  }

  if (Date.parse(request.startsAt) <= Date.now()) {
    throw new ApiClientError(
      'RESERVATION_IN_PAST',
      'Reservations must start in the future.',
      400,
    );
  }

  if (!RESERVATION_DURATIONS.includes(request.durationHours)) {
    throw new ApiClientError(
      'INVALID_RESERVATION_INPUT',
      'Reservations must last between 1 and 6 whole hours.',
      400,
      [{
        field: 'durationHours',
        message: 'Select a duration between 1 and 6 hours.',
      }],
    );
  }
}

// ============================================
// RESPONSE VALIDATION
// ============================================

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

function isValidReservation(
  value: unknown,
): value is DemoReservation {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    isValidUuid(value.id) &&
    typeof value.chargerId === 'string' &&
    isValidUuid(value.chargerId) &&
    typeof value.chargerName === 'string' &&
    typeof value.bookingReference === 'string' &&
    isNullableString(value.operator) &&
    isNullableString(value.city) &&
    typeof value.startsAt === 'string' &&
    isValidTimestamp(value.startsAt) &&
    typeof value.endsAt === 'string' &&
    isValidTimestamp(value.endsAt) &&
    Date.parse(value.endsAt) > Date.parse(value.startsAt) &&
    typeof value.durationHours === 'number' &&
    Number.isInteger(value.durationHours) &&
    value.durationHours >= RESERVATION_LIMITS.minimumDurationHours &&
    value.durationHours <= RESERVATION_LIMITS.maximumDurationHours &&
    (
      value.status === 'confirmed' ||
      value.status === 'cancelled'
    ) &&
    typeof value.createdAt === 'string' &&
    isValidTimestamp(value.createdAt) &&
    typeof value.updatedAt === 'string' &&
    isValidTimestamp(value.updatedAt) &&
    (
      value.cancelledAt === null ||
      (
        typeof value.cancelledAt === 'string' &&
        isValidTimestamp(value.cancelledAt)
      )
    ) &&
    value.simulated === true
  );
}

function isValidReservationList(
  value: unknown,
): value is ReservationListResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.reservations) &&
    value.reservations.every(isValidReservation) &&
    typeof value.total === 'number' &&
    Number.isInteger(value.total) &&
    value.total >= 0 &&
    typeof value.limit === 'number' &&
    Number.isInteger(value.limit) &&
    value.limit > 0 &&
    typeof value.offset === 'number' &&
    Number.isInteger(value.offset) &&
    value.offset >= 0 &&
    value.simulated === true
  );
}

function isValidReservedSlot(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.startsAt === 'string' &&
    isValidTimestamp(value.startsAt) &&
    typeof value.endsAt === 'string' &&
    isValidTimestamp(value.endsAt) &&
    Date.parse(value.endsAt) > Date.parse(value.startsAt)
  );
}

function isValidAvailability(
  value: unknown,
): value is ReservationAvailabilityResponse {
  return (
    isRecord(value) &&
    typeof value.chargerId === 'string' &&
    isValidUuid(value.chargerId) &&
    typeof value.from === 'string' &&
    isValidTimestamp(value.from) &&
    typeof value.to === 'string' &&
    isValidTimestamp(value.to) &&
    Date.parse(value.to) > Date.parse(value.from) &&
    Array.isArray(value.reservedSlots) &&
    value.reservedSlots.every(isValidReservedSlot) &&
    value.simulated === true
  );
}

// ============================================
// CREATE RESERVATION
// ============================================

export async function createReservation(
  request: CreateReservationRequest,
  options: ReservationOwnerOptions,
): Promise<DemoReservation> {
  const ownerToken = validateOwnerToken(options.ownerToken);

  validateCreateReservation(request);

  const response = await apiClient.post<unknown>(
    '/reservations',
    {
      chargerId: request.chargerId,
      startsAt: request.startsAt,
      durationHours: request.durationHours,
      accessConfirmed: request.accessConfirmed ?? false,
    },
    {
      ...options,
      ownerToken,
    },
  );

  if (!isValidReservation(response)) {
    throw invalidResponse();
  }

  return response;
}

// ============================================
// LIST OWN RESERVATIONS
// ============================================

export async function getReservations(
  query: ReservationListQuery,
  options: ReservationOwnerOptions,
): Promise<ReservationListResponse> {
  const ownerToken = validateOwnerToken(options.ownerToken);

  const limit = query.limit ??
    RESERVATION_LIMITS.defaultPageSize;

  const offset = query.offset ?? 0;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > RESERVATION_LIMITS.maximumPageSize ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    (
      query.status !== undefined &&
      !RESERVATION_STATUSES.includes(query.status)
    )
  ) {
    throw new ApiClientError(
      'INVALID_RESERVATION_QUERY',
      'Invalid reservation search options.',
      400,
    );
  }

  const response = await apiClient.get<unknown>(
    '/reservations',
    {
      ...options,
      ownerToken,
      query: {
        status: query.status,
        upcomingOnly: query.upcomingOnly,
        limit,
        offset,
      },
    },
  );

  if (!isValidReservationList(response)) {
    throw invalidResponse();
  }

  return response;
}

// ============================================
// GET RESERVATION DETAILS
// ============================================

export async function getReservation(
  reservationId: string,
  options: ReservationOwnerOptions,
): Promise<DemoReservation> {
  const ownerToken = validateOwnerToken(options.ownerToken);

  validateReservationId(reservationId);

  const response = await apiClient.get<unknown>(
    `/reservations/${reservationId}`,
    {
      ...options,
      ownerToken,
    },
  );

  if (
    !isValidReservation(response) ||
    response.id !== reservationId
  ) {
    throw invalidResponse();
  }

  return response;
}

// ============================================
// CANCEL RESERVATION
// ============================================

export async function cancelReservation(
  reservationId: string,
  options: ReservationOwnerOptions,
): Promise<DemoReservation> {
  const ownerToken = validateOwnerToken(options.ownerToken);

  validateReservationId(reservationId);

  const response = await apiClient.patch<unknown>(
    `/reservations/${reservationId}/cancel`,
    undefined,
    {
      ...options,
      ownerToken,
    },
  );

  if (
    !isValidReservation(response) ||
    response.id !== reservationId ||
    response.status !== 'cancelled'
  ) {
    throw invalidResponse();
  }

  return response;
}

// ============================================
// PUBLIC STATION AVAILABILITY
// ============================================

export async function getReservationAvailability(
  query: ReservationAvailabilityQuery,
  options: ReservationRequestOptions = {},
): Promise<ReservationAvailabilityResponse> {
  validateChargerId(query.chargerId);

  const from = Date.parse(query.from);
  const to = Date.parse(query.to);

  const maximumRange =
    RESERVATION_LIMITS.maximumAvailabilityDays *
    86_400_000;

  if (
    !isValidTimestamp(query.from) ||
    !isValidTimestamp(query.to) ||
    to <= from ||
    to - from > maximumRange
  ) {
    throw new ApiClientError(
      'INVALID_AVAILABILITY_RANGE',
      'Select a valid availability period of up to 31 days.',
      400,
    );
  }

  const response = await apiClient.get<unknown>(
    `/reservations/availability/${query.chargerId}`,
    {
      ...options,
      query: {
        from: query.from,
        to: query.to,
      },
    },
  );

  if (
    !isValidAvailability(response) ||
    response.chargerId !== query.chargerId
  ) {
    throw invalidResponse();
  }

  return response;
}

// ============================================
// SERVICE EXPORT
// ============================================

export const reservationApi = {
  create: createReservation,
  getAll: getReservations,
  getById: getReservation,
  cancel: cancelReservation,
  getAvailability: getReservationAvailability,
  validateCreate: validateCreateReservation,
};
