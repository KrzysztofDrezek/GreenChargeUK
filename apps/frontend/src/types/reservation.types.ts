
import type {
  ChargerAccessCategory,
  ChargerDetails,
} from './charger.types';

// ============================================
// RESERVATION CONSTANTS
// ============================================

export const RESERVATION_DURATIONS = [
  1, 2, 3, 4, 5, 6,
] as const;

export const RESERVATION_STATUSES = [
  'confirmed',
  'cancelled',
] as const;

export const RESERVATION_LIMITS = {
  minimumDurationHours: 1,
  maximumDurationHours: 6,
  defaultDurationHours: 1,
  defaultPageSize: 20,
  maximumPageSize: 100,
  maximumAvailabilityDays: 31,
  ownerTokenBytes: 32,
  ownerTokenLength: 64,
} as const;

export const RESERVATION_OWNER_STORAGE_KEY =
  'greenchargeuk.reservation.owner';

// ============================================
// BASIC TYPES
// ============================================

export type ReservationDuration =
  (typeof RESERVATION_DURATIONS)[number];

export type ReservationStatus =
  (typeof RESERVATION_STATUSES)[number];

export type ReservationDisplayStatus =
  | 'upcoming'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type ReservationRequestStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

export type ReservationOwnerStatus =
  | 'available'
  | 'unavailable';

// ============================================
// RESERVATION RECORD
// ============================================

export interface DemoReservation {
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
  simulated: true;
}

// ============================================
// API REQUESTS
// ============================================

export interface CreateReservationRequest {
  chargerId: string;
  startsAt: string;
  durationHours: ReservationDuration;
  accessConfirmed?: boolean;
}

export interface ReservationListQuery {
  status?: ReservationStatus;
  upcomingOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface ReservationAvailabilityQuery {
  chargerId: string;
  from: string;
  to: string;
}

// ============================================
// API RESPONSES
// ============================================

export interface ReservationListResponse {
  reservations: DemoReservation[];
  total: number;
  limit: number;
  offset: number;
  simulated: true;
}

export interface ReservedSlot {
  startsAt: string;
  endsAt: string;
}

export interface ReservationAvailabilityResponse {
  chargerId: string;
  from: string;
  to: string;
  reservedSlots: ReservedSlot[];
  simulated: true;
}

// ============================================
// RESERVATION FORM
// ============================================

export interface ReservationFormValues {
  chargerId: string | null;
  startsAt: string;
  durationHours: ReservationDuration;
  accessConfirmed: boolean;
}

export interface ReservationFormContext {
  charger: ChargerDetails | null;
  availability: ReservationAvailabilityResponse | null;
  ownerAvailable: boolean;
}

export interface ReservationValidationIssue {
  field: string;
  message: string;
}

export interface ReservationHandoff {
  chargerId: string;
  startsAt?: string;
  durationHours?: ReservationDuration;
}

// ============================================
// CALENDAR TYPES
// ============================================

export type ReservationCalendarSlotStatus =
  | 'available'
  | 'reserved'
  | 'past'
  | 'selected'
  | 'unknown';

export interface ReservationCalendarSlot {
  id: string;
  startsAt: string;
  endsAt: string;
  status: ReservationCalendarSlotStatus;
}

export interface ReservationCalendarDay {
  date: string;
  slots: ReservationCalendarSlot[];
  availabilityKnown: boolean;
}

// ============================================
// RESERVATION OWNER
// ============================================

export interface ReservationOwner {
  token: string;
  status: 'available';
}

export interface UnavailableReservationOwner {
  token: null;
  status: 'unavailable';
}

export type ReservationOwnerResult =
  | ReservationOwner
  | UnavailableReservationOwner;

// ============================================
// API ERROR CODES
// ============================================

export const RESERVATION_ERROR_CODES = [
  'INVALID_OWNER_TOKEN',
  'INVALID_RESERVATION_INPUT',
  'INVALID_RESERVATION_QUERY',
  'INVALID_RESERVATION_ID',
  'INVALID_CHARGER_ID',
  'INVALID_AVAILABILITY_RANGE',
  'RESERVATION_IN_PAST',
  'RESERVATION_CONFLICT',
  'RESERVATION_NOT_FOUND',
  'RESERVATION_ALREADY_CANCELLED',
  'RESERVATION_ALREADY_STARTED',
  'CHARGER_NOT_FOUND',
  'ACCESS_CONFIRMATION_REQUIRED',
  'CHARGER_ACCESS_UNKNOWN',
  'RESERVATION_DATABASE_ERROR',
] as const;

export type ReservationErrorCode =
  (typeof RESERVATION_ERROR_CODES)[number];

// ============================================
// DISPLAY LABELS
// ============================================

export const RESERVATION_STATUS_LABELS:
  Record<ReservationDisplayStatus, string> = {
    upcoming: 'Upcoming',
    in_progress: 'In progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };

export const RESERVATION_ACCESS_LABELS:
  Record<ChargerAccessCategory, string> = {
    public: 'Public charging station',
    membership: 'Membership required',
    prior_notice: 'Prior arrangement required',
    restricted: 'Authorisation required',
    unknown: 'Access requirements unknown',
  };

export const RESERVATION_ERROR_MESSAGES:
  Record<ReservationErrorCode, string> = {
    INVALID_OWNER_TOKEN:
      'Your local reservation identity is unavailable.',

    INVALID_RESERVATION_INPUT:
      'Please review the reservation details.',

    INVALID_RESERVATION_QUERY:
      'The reservation search options are invalid.',

    INVALID_RESERVATION_ID:
      'The reservation identifier is invalid.',

    INVALID_CHARGER_ID:
      'Please select a valid charging station.',

    INVALID_AVAILABILITY_RANGE:
      'Please select a valid availability period.',

    RESERVATION_IN_PAST:
      'Reservations cannot start in the past.',

    RESERVATION_CONFLICT:
      'This charging station is already reserved during the selected period.',

    RESERVATION_NOT_FOUND:
      'The reservation could not be found.',

    RESERVATION_ALREADY_CANCELLED:
      'This reservation has already been cancelled.',

    RESERVATION_ALREADY_STARTED:
      'A reservation cannot be cancelled after it has started.',

    CHARGER_NOT_FOUND:
      'The selected charging station is unavailable.',

    ACCESS_CONFIRMATION_REQUIRED:
      'Please confirm that you meet the station access requirements.',

    CHARGER_ACCESS_UNKNOWN:
      'Reservations are unavailable because station access requirements are unknown.',

    RESERVATION_DATABASE_ERROR:
      'The reservation service is temporarily unavailable.',
  };

export const DEMO_RESERVATION_NOTICE =
  'This is a GreenChargeUK demonstration reservation. ' +
  'It does not reserve a physical charging point or ' +
  'confirm live charging station availability.';

// ============================================
// DEFAULT FORM
// ============================================

export function createDefaultReservationForm():
  ReservationFormValues {
  const nextHour =
    (Math.floor(Date.now() / 3_600_000) + 1) *
    3_600_000;

  return {
    chargerId: null,
    startsAt: new Date(nextHour).toISOString(),
    durationHours:
      RESERVATION_LIMITS.defaultDurationHours,
    accessConfirmed: false,
  };
}
