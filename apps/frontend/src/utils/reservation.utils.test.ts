
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  addCalendarDays,
  buildReservationCalendarDay,
  canCancelReservation,
  createReservationFormFromHandoff,
  fromLondonDateTimeInput,
  getCalendarDayRange,
  getLondonDate,
  getReservationDisplayStatus,
  getReservationEnd,
  getReservationErrorMessage,
  hasReservationConflict,
  intervalsOverlap,
  isAvailabilityCovered,
  isReservationDuration,
  isValidReservationTimestamp,
  parseReservationHandoff,
  toLondonDateTimeInput,
  validateReservationForm,
} from './reservation.utils';

import { ApiClientError } from '../services/api.client';

import {
  RESERVATION_ERROR_MESSAGES,
} from '../types/reservation.types';

import type {
  DemoReservation,
  ReservationAvailabilityResponse,
  ReservationFormValues,
} from '../types/reservation.types';

const CHARGER_ID =
  '123e4567-e89b-42d3-a456-426614174000';

const OTHER_CHARGER_ID =
  '123e4567-e89b-42d3-a456-426614174001';

const RESERVATION_ID =
  '123e4567-e89b-42d3-a456-426614174002';

const NOW = Date.parse('2027-01-10T08:00:00Z');

const START = '2027-01-10T12:00:00.000Z';
const END = '2027-01-10T14:00:00.000Z';

function createReservation(
  overrides: Partial<DemoReservation> = {},
): DemoReservation {
  return {
    id: RESERVATION_ID,
    chargerId: CHARGER_ID,
    chargerName: 'Test charging station',
    operator: 'Test operator',
    city: 'Leeds',
    bookingReference: 'GC-TEST123',
    startsAt: START,
    endsAt: END,
    durationHours: 2,
    status: 'confirmed',
    createdAt: '2027-01-09T12:00:00.000Z',
    updatedAt: '2027-01-09T12:00:00.000Z',
    cancelledAt: null,
    simulated: true,
    ...overrides,
  };
}

function createAvailability(
  overrides: Partial<ReservationAvailabilityResponse> = {},
): ReservationAvailabilityResponse {
  return {
    chargerId: CHARGER_ID,
    from: '2027-01-10T00:00:00.000Z',
    to: '2027-01-12T00:00:00.000Z',
    reservedSlots: [
      {
        startsAt: START,
        endsAt: END,
      },
    ],
    simulated: true,
    ...overrides,
  };
}

function createForm(
  overrides: Partial<ReservationFormValues> = {},
): ReservationFormValues {
  return {
    chargerId: CHARGER_ID,
    startsAt: START,
    durationHours: 2,
    accessConfirmed: false,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Reservation timestamps', () => {
  it.each([
    '2027-01-10T12:00:00Z',
    '2027-01-10T12:00:00.000Z',
    '2027-07-10T12:00:00+01:00',
    '2027-01-10T12:00:00-05:00',
  ])('accepts %s', (value) => {
    expect(
      isValidReservationTimestamp(value),
    ).toBe(true);
  });

  it.each([
    '',
    'invalid',
    '2027-01-10',
    '2027-01-10T12:00:00',
    '2027-13-10T12:00:00Z',
  ])('rejects %s', (value) => {
    expect(
      isValidReservationTimestamp(value),
    ).toBe(false);
  });
});

describe('London date and time conversion', () => {
  it('formats winter timestamps using GMT', () => {
    expect(
      toLondonDateTimeInput(
        '2027-01-10T12:30:00Z',
      ),
    ).toBe('2027-01-10T12:30');
  });

  it('formats summer timestamps using BST', () => {
    expect(
      toLondonDateTimeInput(
        '2027-07-10T12:30:00Z',
      ),
    ).toBe('2027-07-10T13:30');
  });

  it('returns an empty string for invalid input', () => {
    expect(
      toLondonDateTimeInput('invalid'),
    ).toBe('');
  });

  it('converts winter local time to UTC', () => {
    expect(
      fromLondonDateTimeInput(
        '2027-01-10T12:30',
        '',
        NOW,
      ),
    ).toBe('2027-01-10T12:30:00.000Z');
  });

  it('converts summer local time to UTC', () => {
    expect(
      fromLondonDateTimeInput(
        '2027-07-10T12:30',
        '',
        NOW,
      ),
    ).toBe('2027-07-10T11:30:00.000Z');
  });

  it('rejects nonexistent spring DST time', () => {
    expect(
      fromLondonDateTimeInput(
        '2027-03-28T01:30',
        '',
        NOW,
      ),
    ).toBeNull();
  });

  it('chooses the first future autumn DST time', () => {
    expect(
      fromLondonDateTimeInput(
        '2027-10-31T01:30',
        '',
        Date.parse('2027-10-31T00:00:00Z'),
      ),
    ).toBe('2027-10-31T00:30:00.000Z');
  });

  it('chooses the second autumn DST time when necessary', () => {
    expect(
      fromLondonDateTimeInput(
        '2027-10-31T01:30',
        '',
        Date.parse('2027-10-31T00:45:00Z'),
      ),
    ).toBe('2027-10-31T01:30:00.000Z');
  });

  it('preserves a previously selected ambiguous timestamp', () => {
    expect(
      fromLondonDateTimeInput(
        '2027-10-31T01:30',
        '2027-10-31T01:30:00.000Z',
        NOW,
      ),
    ).toBe('2027-10-31T01:30:00.000Z');
  });

  it.each([
    '',
    'invalid',
    '2027-02-30T12:00',
    '2027-01-10T25:00',
  ])('rejects invalid local time %s', (value) => {
    expect(
      fromLondonDateTimeInput(value, '', NOW),
    ).toBeNull();
  });

  it('returns the London date across midnight', () => {
    expect(
      getLondonDate('2027-07-10T23:30:00Z'),
    ).toBe('2027-07-11');
  });
});

describe('Calendar date arithmetic', () => {
  it.each([
    ['2027-01-31', 1, '2027-02-01'],
    ['2027-12-31', 1, '2028-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-03-01', -1, '2027-02-28'],
    ['2027-01-10', 0, '2027-01-10'],
  ])(
    'adds calendar days to %s',
    (date, days, expected) => {
      expect(
        addCalendarDays(date, days),
      ).toBe(expected);
    },
  );

  it('rejects an invalid calendar date', () => {
    expect(
      addCalendarDays('invalid', 1),
    ).toBe('');
  });

  it('rejects fractional calendar days', () => {
    expect(
      addCalendarDays('2027-01-10', 0.5),
    ).toBe('');
  });

  it.each([
    ['2027-01-10', 24],
    ['2027-03-28', 23],
    ['2027-10-31', 25],
  ])(
    'handles the correct length of London day %s',
    (date, hours) => {
      const range = getCalendarDayRange(date);

      expect(range).not.toBeNull();

      if (!range) {
        throw new Error('Missing calendar range');
      }

      expect(
        (Date.parse(range.to) - Date.parse(range.from)) /
          3_600_000,
      ).toBe(hours);
    },
  );

  it('rejects an invalid day range', () => {
    expect(
      getCalendarDayRange('invalid'),
    ).toBeNull();
  });
});

describe('Reservation duration', () => {
  it.each([1, 2, 3, 4, 5, 6])(
    'accepts %i whole hours',
    (hours) => {
      expect(
        isReservationDuration(hours),
      ).toBe(true);

      expect(
        getReservationEnd(START, hours),
      ).toBe(
        new Date(
          Date.parse(START) + hours * 3_600_000,
        ).toISOString(),
      );
    },
  );

  it.each([-1, 0, 0.5, 1.5, 7, 24, NaN, Infinity])(
    'rejects invalid duration %s',
    (hours) => {
      expect(
        isReservationDuration(hours),
      ).toBe(false);

      expect(
        getReservationEnd(START, hours),
      ).toBeNull();
    },
  );

  it('supports reservations crossing midnight', () => {
    expect(
      getReservationEnd(
        '2027-01-10T23:00:00Z',
        3,
      ),
    ).toBe('2027-01-11T02:00:00.000Z');
  });

  it('rejects an invalid start timestamp', () => {
    expect(
      getReservationEnd('invalid', 2),
    ).toBeNull();
  });
});

describe('Reservation display status', () => {
  it('identifies upcoming reservations', () => {
    expect(
      getReservationDisplayStatus(
        createReservation(),
        NOW,
      ),
    ).toBe('upcoming');
  });

  it('identifies reservations at their start time', () => {
    expect(
      getReservationDisplayStatus(
        createReservation(),
        Date.parse(START),
      ),
    ).toBe('in_progress');
  });

  it('identifies completed reservations', () => {
    expect(
      getReservationDisplayStatus(
        createReservation(),
        Date.parse(END),
      ),
    ).toBe('completed');
  });

  it('prioritises cancellation status', () => {
    expect(
      getReservationDisplayStatus(
        createReservation({
          status: 'cancelled',
        }),
        NOW,
      ),
    ).toBe('cancelled');
  });

  it('allows cancellation before the start', () => {
    expect(
      canCancelReservation(
        createReservation(),
        NOW,
      ),
    ).toBe(true);
  });

  it('blocks cancellation at the start', () => {
    expect(
      canCancelReservation(
        createReservation(),
        Date.parse(START),
      ),
    ).toBe(false);
  });

  it('blocks cancellation of completed reservations', () => {
    expect(
      canCancelReservation(
        createReservation(),
        Date.parse(END),
      ),
    ).toBe(false);
  });

  it('blocks repeated cancellation', () => {
    expect(
      canCancelReservation(
        createReservation({
          status: 'cancelled',
        }),
        NOW,
      ),
    ).toBe(false);
  });
});

describe('Reservation interval overlap', () => {
  it.each([
    ['11:00', '12:00', false],
    ['11:00', '12:30', true],
    ['12:00', '14:00', true],
    ['12:30', '13:30', true],
    ['13:30', '15:00', true],
    ['14:00', '15:00', false],
    ['10:00', '16:00', true],
    ['15:00', '16:00', false],
  ])(
    'checks interval %s to %s',
    (from, to, expected) => {
      expect(
        intervalsOverlap(
          `2027-01-10T${from}:00Z`,
          `2027-01-10T${to}:00Z`,
          START,
          END,
        ),
      ).toBe(expected);
    },
  );

  it('rejects invalid timestamps', () => {
    expect(
      intervalsOverlap('invalid', END, START, END),
    ).toBe(false);
  });

  it('rejects reversed intervals', () => {
    expect(
      intervalsOverlap(END, START, START, END),
    ).toBe(false);
  });

  it('rejects zero-length intervals', () => {
    expect(
      intervalsOverlap(START, START, START, END),
    ).toBe(false);
  });
});

describe('Reservation availability', () => {
  it('recognises a covered reservation interval', () => {
    expect(
      isAvailabilityCovered(
        createAvailability(),
        CHARGER_ID,
        START,
        END,
      ),
    ).toBe(true);
  });

  it('rejects missing availability data', () => {
    expect(
      isAvailabilityCovered(
        null,
        CHARGER_ID,
        START,
        END,
      ),
    ).toBe(false);
  });

  it('rejects availability for another station', () => {
    expect(
      isAvailabilityCovered(
        createAvailability(),
        OTHER_CHARGER_ID,
        START,
        END,
      ),
    ).toBe(false);
  });

  it('rejects intervals outside the covered range', () => {
    expect(
      isAvailabilityCovered(
        createAvailability(),
        CHARGER_ID,
        START,
        '2027-01-13T12:00:00Z',
      ),
    ).toBe(false);
  });

  it('detects a conflicting reservation', () => {
    expect(
      hasReservationConflict(
        createAvailability(),
        CHARGER_ID,
        START,
        END,
      ),
    ).toBe(true);
  });

  it('allows an adjacent reservation', () => {
    expect(
      hasReservationConflict(
        createAvailability(),
        CHARGER_ID,
        END,
        '2027-01-10T16:00:00Z',
      ),
    ).toBe(false);
  });

  it('ignores reservations at another station', () => {
    expect(
      hasReservationConflict(
        createAvailability(),
        OTHER_CHARGER_ID,
        START,
        END,
      ),
    ).toBe(false);
  });

  it('does not invent conflicts without data', () => {
    expect(
      hasReservationConflict(
        null,
        CHARGER_ID,
        START,
        END,
      ),
    ).toBe(false);
  });
});

describe('Reservation calendar', () => {
  it.each([
    ['2027-01-10', 48],
    ['2027-03-28', 46],
    ['2027-10-31', 50],
  ])(
    'creates %i half-hour slots for %s',
    (date, expected) => {
      const calendar = buildReservationCalendarDay({
        date,
        chargerId: CHARGER_ID,
        availability: null,
        now: 0,
      });

      expect(calendar.slots).toHaveLength(expected);
    },
  );

  it('marks unavailable forecast coverage as unknown', () => {
    const calendar = buildReservationCalendarDay({
      date: '2027-01-10',
      chargerId: CHARGER_ID,
      availability: null,
      now: 0,
    });

    expect(calendar.availabilityKnown).toBe(false);

    expect(
      calendar.slots.every(
        (slot) => slot.status === 'unknown',
      ),
    ).toBe(true);
  });

  it('marks every overlapping half-hour as reserved', () => {
    const calendar = buildReservationCalendarDay({
      date: '2027-01-10',
      chargerId: CHARGER_ID,
      availability: createAvailability(),
      now: NOW,
    });

    expect(calendar.availabilityKnown).toBe(true);

    expect(
      calendar.slots.filter(
        (slot) => slot.status === 'reserved',
      ),
    ).toHaveLength(4);
  });

  it('marks elapsed slots as past', () => {
    const calendar = buildReservationCalendarDay({
      date: '2027-01-10',
      chargerId: CHARGER_ID,
      availability: createAvailability(),
      now: NOW,
    });

    expect(
      calendar.slots[0]?.status,
    ).toBe('past');
  });

  it('marks a selected available interval', () => {
    const calendar = buildReservationCalendarDay({
      date: '2027-01-10',
      chargerId: CHARGER_ID,
      availability: createAvailability(),
      selectedStartsAt: END,
      selectedEndsAt: '2027-01-10T15:00:00Z',
      now: NOW,
    });

    expect(
      calendar.slots.filter(
        (slot) => slot.status === 'selected',
      ),
    ).toHaveLength(2);
  });

  it('prioritises reserved slots over selection', () => {
    const calendar = buildReservationCalendarDay({
      date: '2027-01-10',
      chargerId: CHARGER_ID,
      availability: createAvailability(),
      selectedStartsAt: START,
      selectedEndsAt: END,
      now: NOW,
    });

    expect(
      calendar.slots.filter(
        (slot) => slot.status === 'reserved',
      ),
    ).toHaveLength(4);

    expect(
      calendar.slots.filter(
        (slot) => slot.status === 'selected',
      ),
    ).toHaveLength(0);
  });
});

describe('Reservation handoff', () => {
  it('parses a journey reservation handoff', () => {
    expect(
      parseReservationHandoff(
        new URLSearchParams({
          chargerId: CHARGER_ID,
          startsAt: START,
          durationHours: '2',
        }),
      ),
    ).toEqual({
      chargerId: CHARGER_ID,
      startsAt: START,
      durationHours: 2,
    });
  });

  it('rejects a missing charging station', () => {
    expect(
      parseReservationHandoff(
        new URLSearchParams(),
      ),
    ).toBeNull();
  });

  it('rejects an invalid charging station identifier', () => {
    expect(
      parseReservationHandoff(
        new URLSearchParams({
          chargerId: 'invalid',
        }),
      ),
    ).toBeNull();
  });

  it('normalises a charging station identifier', () => {
    const result = parseReservationHandoff(
      new URLSearchParams({
        chargerId: CHARGER_ID.toUpperCase(),
      }),
    );

    expect(result?.chargerId).toBe(CHARGER_ID);
  });

  it('ignores an invalid duration', () => {
    const result = parseReservationHandoff(
      new URLSearchParams({
        chargerId: CHARGER_ID,
        durationHours: '7',
      }),
    );

    expect(result?.durationHours).toBeUndefined();
  });

  it('ignores an invalid start timestamp', () => {
    const result = parseReservationHandoff(
      new URLSearchParams({
        chargerId: CHARGER_ID,
        startsAt: 'invalid',
      }),
    );

    expect(result?.startsAt).toBeUndefined();
  });

  it('restores a reservation form from a journey', () => {
    const form = createReservationFormFromHandoff({
      chargerId: CHARGER_ID,
      startsAt: START,
      durationHours: 2,
    });

    expect(form.chargerId).toBe(CHARGER_ID);
    expect(form.startsAt).toBe(START);
    expect(form.durationHours).toBe(2);
    expect(form.accessConfirmed).toBe(false);
  });

  it('creates a default form without a handoff', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const form = createReservationFormFromHandoff(null);

    expect(form.chargerId).toBeNull();
    expect(form.durationHours).toBe(1);
    expect(form.accessConfirmed).toBe(false);

    expect(
      Date.parse(form.startsAt),
    ).toBeGreaterThan(NOW);
  });
});

describe('Reservation form validation', () => {
  it('requires an available reservation owner', () => {
    const issues = validateReservationForm(
      createForm(),
      {
        charger: null,
        availability: null,
        ownerAvailable: false,
      },
      NOW,
    );

    expect(
      issues.some((issue) => issue.field === 'owner'),
    ).toBe(true);
  });

  it('requires a charging station', () => {
    const issues = validateReservationForm(
      createForm({
        chargerId: null,
      }),
      {
        charger: null,
        availability: null,
        ownerAvailable: true,
      },
      NOW,
    );

    expect(
      issues.some((issue) => issue.field === 'chargerId'),
    ).toBe(true);
  });

  it('rejects a reservation in the past', () => {
    const issues = validateReservationForm(
      createForm({
        startsAt: '2027-01-09T12:00:00Z',
      }),
      {
        charger: null,
        availability: null,
        ownerAvailable: true,
      },
      NOW,
    );

    expect(
      issues.some((issue) => issue.field === 'startsAt'),
    ).toBe(true);
  });

  it('rejects a reservation starting immediately', () => {
    const issues = validateReservationForm(
      createForm({
        startsAt: new Date(NOW).toISOString(),
      }),
      {
        charger: null,
        availability: null,
        ownerAvailable: true,
      },
      NOW,
    );

    expect(
      issues.some((issue) => issue.field === 'startsAt'),
    ).toBe(true);
  });

  it('requires verified availability', () => {
    const issues = validateReservationForm(
      createForm(),
      {
        charger: null,
        availability: null,
        ownerAvailable: true,
      },
      NOW,
    );

    expect(
      issues.some((issue) => issue.field === 'availability'),
    ).toBe(true);
  });

  it('rejects overlapping reservations', () => {
    const issues = validateReservationForm(
      createForm(),
      {
        charger: null,
        availability: createAvailability(),
        ownerAvailable: true,
      },
      NOW,
    );

    expect(
      issues.some((issue) => issue.field === 'availability'),
    ).toBe(true);
  });
});

describe('Reservation error messages', () => {
  it('provides a known conflict message', () => {
    const error = new ApiClientError(
      'RESERVATION_CONFLICT',
      'Conflict',
      409,
    );

    expect(
      getReservationErrorMessage(error),
    ).toBe(
      RESERVATION_ERROR_MESSAGES.RESERVATION_CONFLICT,
    );
  });

  it('provides a known past reservation message', () => {
    const error = new ApiClientError(
      'RESERVATION_IN_PAST',
      'Invalid time',
      400,
    );

    expect(
      getReservationErrorMessage(error),
    ).toBe(
      RESERVATION_ERROR_MESSAGES.RESERVATION_IN_PAST,
    );
  });

  it('preserves an unknown API error message', () => {
    const error = new ApiClientError(
      'CUSTOM_ERROR',
      'Custom reservation error',
      400,
    );

    expect(
      getReservationErrorMessage(error),
    ).toBe('Custom reservation error');
  });

  it('handles unexpected errors', () => {
    expect(
      getReservationErrorMessage(null),
    ).toBe(
      'An unexpected reservation error occurred.',
    );
  });
});
