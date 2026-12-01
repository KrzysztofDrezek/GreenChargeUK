
import { ApiClientError } from '../services/api.client';

import {
  RESERVATION_DURATIONS,
  RESERVATION_ERROR_MESSAGES,
  createDefaultReservationForm,
} from '../types/reservation.types';

import type {
  DemoReservation,
  ReservationDuration,
  ReservationDisplayStatus,
  ReservationAvailabilityResponse,
  ReservationCalendarDay,
  ReservationCalendarSlot,
  ReservationCalendarSlotStatus,
  ReservationFormValues,
  ReservationFormContext,
  ReservationValidationIssue,
  ReservationHandoff,
  ReservationErrorCode,
  CreateReservationRequest,
} from '../types/reservation.types';

const TIMEZONE = 'Europe/London';
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TIMEZONE_PATTERN = /(?:Z|[+-]\d{2}:\d{2})$/i;

// ============================================
// DATE AND TIME
// ============================================

const londonFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function isValidReservationTimestamp(
  value: string,
): boolean {
  return (
    TIMEZONE_PATTERN.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

export function toLondonDateTimeInput(value: string): string {
  const timestamp = Date.parse(value);

  if (!Number.isFinite(timestamp)) {
    return '';
  }

  const parts = londonFormatter.formatToParts(
    new Date(timestamp),
  );

  const getPart = (
    type: Intl.DateTimeFormatPartTypes,
  ): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  return (
    `${getPart('year')}-${getPart('month')}-${getPart('day')}` +
    `T${getPart('hour')}:${getPart('minute')}`
  );
}

export function fromLondonDateTimeInput(
  value: string,
  previousValue = '',
  now = Date.now(),
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const base = Date.parse(`${value}:00Z`);

  if (!Number.isFinite(base)) {
    return null;
  }

  const candidates = [base, base - HOUR_MS]
    .map((timestamp) => new Date(timestamp).toISOString())
    .filter((candidate) =>
      toLondonDateTimeInput(candidate) === value,
    )
    .sort((first, second) =>
      Date.parse(first) - Date.parse(second),
    );

  const previous = candidates.find(
    (candidate) =>
      Date.parse(candidate) === Date.parse(previousValue),
  );

  return (
    previous ??
    candidates.find((candidate) => Date.parse(candidate) >= now) ??
    candidates[0] ??
    null
  );
}

export function getLondonDate(
  value = new Date().toISOString(),
): string {
  return toLondonDateTimeInput(value).slice(0, 10);
}

export function addCalendarDays(
  date: string,
  days: number,
): string {
  const timestamp = Date.parse(`${date}T00:00:00Z`);

  if (!Number.isFinite(timestamp) || !Number.isInteger(days)) {
    return '';
  }

  return new Date(timestamp + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

export function getReservationEnd(
  startsAt: string,
  durationHours: number,
): string | null {
  if (
    !isValidReservationTimestamp(startsAt) ||
    !Number.isInteger(durationHours) ||
    durationHours < 1 ||
    durationHours > 6
  ) {
    return null;
  }

  return new Date(
    Date.parse(startsAt) + durationHours * HOUR_MS,
  ).toISOString();
}

// ============================================
// RESERVATION STATUS
// ============================================

export function getReservationDisplayStatus(
  reservation: DemoReservation,
  now = Date.now(),
): ReservationDisplayStatus {
  if (reservation.status === 'cancelled') {
    return 'cancelled';
  }

  if (Date.parse(reservation.endsAt) <= now) {
    return 'completed';
  }

  if (Date.parse(reservation.startsAt) <= now) {
    return 'in_progress';
  }

  return 'upcoming';
}

export function canCancelReservation(
  reservation: DemoReservation,
  now = Date.now(),
): boolean {
  return (
    reservation.status === 'confirmed' &&
    Date.parse(reservation.startsAt) > now
  );
}

// ============================================
// AVAILABILITY AND OVERLAP
// ============================================

export function intervalsOverlap(
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string,
): boolean {
  const aStart = Date.parse(firstStart);
  const aEnd = Date.parse(firstEnd);
  const bStart = Date.parse(secondStart);
  const bEnd = Date.parse(secondEnd);

  return (
    [aStart, aEnd, bStart, bEnd].every(Number.isFinite) &&
    aEnd > aStart &&
    bEnd > bStart &&
    aStart < bEnd &&
    bStart < aEnd
  );
}

export function isAvailabilityCovered(
  availability: ReservationAvailabilityResponse | null,
  chargerId: string,
  startsAt: string,
  endsAt: string,
): boolean {
  return (
    availability !== null &&
    availability.chargerId === chargerId &&
    Date.parse(startsAt) >= Date.parse(availability.from) &&
    Date.parse(endsAt) <= Date.parse(availability.to) &&
    Date.parse(endsAt) > Date.parse(startsAt)
  );
}

export function hasReservationConflict(
  availability: ReservationAvailabilityResponse | null,
  chargerId: string,
  startsAt: string,
  endsAt: string,
): boolean {
  if (!availability || availability.chargerId !== chargerId) {
    return false;
  }

  return availability.reservedSlots.some((slot) =>
    intervalsOverlap(
      startsAt,
      endsAt,
      slot.startsAt,
      slot.endsAt,
    ),
  );
}

// ============================================
// CALENDAR GENERATION
// ============================================

export function getCalendarDayRange(
  date: string,
): { from: string; to: string } | null {
  const nextDate = addCalendarDays(date, 1);

  const from = fromLondonDateTimeInput(`${date}T00:00`);
  const to = fromLondonDateTimeInput(`${nextDate}T00:00`);

  return from && to ? { from, to } : null;
}

interface CalendarOptions {
  date: string;
  chargerId: string;
  availability: ReservationAvailabilityResponse | null;
  selectedStartsAt?: string;
  selectedEndsAt?: string;
  now?: number;
}

export function buildReservationCalendarDay({
  date,
  chargerId,
  availability,
  selectedStartsAt,
  selectedEndsAt,
  now = Date.now(),
}: CalendarOptions): ReservationCalendarDay {
  const range = getCalendarDayRange(date);

  if (!range) {
    return {
      date,
      slots: [],
      availabilityKnown: false,
    };
  }

  const slots: ReservationCalendarSlot[] = [];
  const slotDuration = 30 * MINUTE_MS;
  const dayEnd = Date.parse(range.to);

  for (
    let timestamp = Date.parse(range.from);
    timestamp < dayEnd;
    timestamp += slotDuration
  ) {
    const startsAt = new Date(timestamp).toISOString();

    const endsAt = new Date(
      timestamp + slotDuration,
    ).toISOString();

    let status: ReservationCalendarSlotStatus = 'unknown';

    if (timestamp <= now) {
      status = 'past';
    } else if (
      hasReservationConflict(
        availability,
        chargerId,
        startsAt,
        endsAt,
      )
    ) {
      status = 'reserved';
    } else if (
      isAvailabilityCovered(
        availability,
        chargerId,
        startsAt,
        endsAt,
      )
    ) {
      status =
        selectedStartsAt &&
        selectedEndsAt &&
        intervalsOverlap(
          startsAt,
          endsAt,
          selectedStartsAt,
          selectedEndsAt,
        )
          ? 'selected'
          : 'available';
    }

    slots.push({
      id: startsAt,
      startsAt,
      endsAt,
      status,
    });
  }

  return {
    date,
    slots,
    availabilityKnown: isAvailabilityCovered(
      availability,
      chargerId,
      range.from,
      range.to,
    ),
  };
}

// ============================================
// RESERVATION FORM VALIDATION
// ============================================

export function validateReservationForm(
  form: ReservationFormValues,
  context: ReservationFormContext,
  now = Date.now(),
): ReservationValidationIssue[] {
  const issues: ReservationValidationIssue[] = [];

  const addIssue = (field: string, message: string): void => {
    issues.push({ field, message });
  };

  if (!context.ownerAvailable) {
    addIssue(
      'owner',
      'Local reservation storage is unavailable.',
    );
  }

  if (!form.chargerId || !UUID_PATTERN.test(form.chargerId)) {
    addIssue('chargerId', 'Select a valid charging station.');
  } else if (
    !context.charger ||
    context.charger.id !== form.chargerId
  ) {
    addIssue('chargerId', 'Confirm the selected charging station.');
  } else {
    const access = context.charger.access;

    if (
      !access ||
      access.category === 'unknown' ||
      access.bookingEligibility === 'unavailable'
    ) {
      addIssue(
        'chargerId',
        'Reservations are unavailable for this station.',
      );
    } else if (
      access.bookingEligibility === 'confirmation_required' &&
      !form.accessConfirmed
    ) {
      addIssue(
        'accessConfirmed',
        'Confirm that you meet the station access requirements.',
      );
    }
  }

  if (!isValidReservationTimestamp(form.startsAt)) {
    addIssue('startsAt', 'Select a valid start date and time.');
  } else if (Date.parse(form.startsAt) <= now) {
    addIssue('startsAt', 'Reservations must start in the future.');
  }

  if (!RESERVATION_DURATIONS.includes(form.durationHours)) {
    addIssue('durationHours', 'Select between 1 and 6 hours.');
  }

  const endsAt = getReservationEnd(
    form.startsAt,
    form.durationHours,
  );

  if (form.chargerId && endsAt) {
    if (
      hasReservationConflict(
        context.availability,
        form.chargerId,
        form.startsAt,
        endsAt,
      )
    ) {
      addIssue(
        'availability',
        'The selected period overlaps an existing reservation.',
      );
    } else if (
      !isAvailabilityCovered(
        context.availability,
        form.chargerId,
        form.startsAt,
        endsAt,
      )
    ) {
      addIssue(
        'availability',
        'Check availability for the entire reservation period.',
      );
    }
  }

  return issues;
}

export function buildCreateReservationRequest(
  form: ReservationFormValues,
  context: ReservationFormContext,
): CreateReservationRequest {
  const issues = validateReservationForm(form, context);

  if (issues.length > 0 || !form.chargerId) {
    throw new ApiClientError(
      'INVALID_RESERVATION_INPUT',
      'Please review the reservation details.',
      400,
      issues,
    );
  }

  return {
    chargerId: form.chargerId,
    startsAt: form.startsAt,
    durationHours: form.durationHours,
    accessConfirmed: form.accessConfirmed,
  };
}

// ============================================
// HANDOFF FROM OTHER MODULES
// ============================================

export function isReservationDuration(
  value: number,
): value is ReservationDuration {
  return RESERVATION_DURATIONS.some(
    (duration) => duration === value,
  );
}

export function parseReservationHandoff(
  parameters: URLSearchParams,
): ReservationHandoff | null {
  const chargerId = parameters.get('chargerId');

  if (!chargerId || !UUID_PATTERN.test(chargerId)) {
    return null;
  }

  const handoff: ReservationHandoff = {
    chargerId: chargerId.toLowerCase(),
  };

  const startsAt = parameters.get('startsAt');

  if (
    startsAt &&
    isValidReservationTimestamp(startsAt)
  ) {
    handoff.startsAt = new Date(startsAt).toISOString();
  }

  const durationHours = Number(
    parameters.get('durationHours'),
  );

  if (isReservationDuration(durationHours)) {
    handoff.durationHours = durationHours;
  }

  return handoff;
}

export function createReservationFormFromHandoff(
  handoff: ReservationHandoff | null,
): ReservationFormValues {
  const defaults = createDefaultReservationForm();

  if (!handoff) {
    return defaults;
  }

  return {
    ...defaults,
    chargerId: handoff.chargerId,
    startsAt: handoff.startsAt ?? defaults.startsAt,
    durationHours: handoff.durationHours ?? defaults.durationHours,
    accessConfirmed: false,
  };
}

// ============================================
// ERROR MESSAGES
// ============================================

export function getReservationErrorMessage(
  error: unknown,
): string {
  if (error instanceof ApiClientError) {
    if (
      Object.prototype.hasOwnProperty.call(
        RESERVATION_ERROR_MESSAGES,
        error.code,
      )
    ) {
      return RESERVATION_ERROR_MESSAGES[
        error.code as ReservationErrorCode
      ];
    }

    if (error.isTimeout) {
      return 'The reservation service did not respond in time.';
    }

    if (error.isNetworkError) {
      return 'Unable to connect to the reservation service.';
    }

    return error.message;
  }

  return 'An unexpected reservation error occurred.';
}
