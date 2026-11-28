
import request from 'supertest';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  createHash,
} from 'node:crypto';

import app from '../app.js';

import {
  createReservation,
  findReservationById,
  listReservations,
  cancelReservation,
  getReservationAvailability,
  hasReservationConflict,
  ReservationRepositoryError,
  generateBookingReference,
} from '../repositories/reservation.repository.js';

import type {
  Reservation,
} from '../repositories/reservation.repository.js';

import type * as ReservationRepository from '../repositories/reservation.repository.js';

import {
  findChargerById,
} from '../repositories/charger.repository.js';

import type {
  ChargerDetails,
} from '../repositories/charger.repository.js';

import {
  classifyChargerAccess,
} from '../services/charger-access.service.js';

import {
  hashOwnerToken,
  calculateReservationTimeRange,
  validateAvailabilityRange,
  ReservationServiceError,
} from '../services/reservation.service.js';

// ============================================
// MODULE MOCKS
// ============================================

vi.mock(
  '../repositories/reservation.repository.js',
  async (importOriginal) => {
    const actual =
      await importOriginal<typeof ReservationRepository>();

    return {
      ...actual,

      createReservation: vi.fn(),

      findReservationById: vi.fn(),

      listReservations: vi.fn(),

      cancelReservation: vi.fn(),

      getReservationAvailability: vi.fn(),

      hasReservationConflict: vi.fn(),
    };
  },
);

vi.mock(
  '../repositories/charger.repository.js',
  () => ({
    searchChargers: vi.fn(),

    findChargerById: vi.fn(),

    getConnectorOptions: vi.fn(),

    getOperatorOptions: vi.fn(),

    getAccessOptions: vi.fn(),

    findRoutingCandidates: vi.fn(),

    countChargers: vi.fn(),
  }),
);

// ============================================
// TEST CONSTANTS
// ============================================

const BASE_URL = '/api/reservations';

const OWNER_TOKEN = 'a'.repeat(64);

const OTHER_OWNER_TOKEN = 'b'.repeat(64);

const OWNER_HASH = createHash('sha256')
  .update(OWNER_TOKEN, 'utf8')
  .digest('hex');

const OTHER_OWNER_HASH = createHash('sha256')
  .update(OTHER_OWNER_TOKEN, 'utf8')
  .digest('hex');

const AUTHORIZATION =
  `Bearer ${OWNER_TOKEN}`;

const CHARGER_ID =
  '37f965c9-c2f7-4e80-b135-6c233fa03cee';

const RESERVATION_ID =
  '11111111-1111-4111-8111-111111111111';

const UNKNOWN_ID =
  '22222222-2222-4222-8222-222222222222';

const STARTS_AT =
  '2099-12-01T10:00:00.000Z';

const ENDS_AT =
  '2099-12-01T12:00:00.000Z';

const AVAILABILITY_FROM =
  '2099-12-01T00:00:00.000Z';

const AVAILABILITY_TO =
  '2099-12-02T00:00:00.000Z';

const VALID_INPUT = {
  chargerId: CHARGER_ID,

  startsAt: STARTS_AT,

  durationHours: 2,

  accessConfirmed: false,
};

// ============================================
// TEST FIXTURES
// ============================================

const CHARGER: ChargerDetails = {
  id: CHARGER_ID,

  externalId: 100001,

  name: 'Example Charging Station',

  operator: 'Example Operator',

  address: 'Example Street',

  city: 'Leeds',

  postcode: 'LS1 1AA',

  countryCode: 'GB',

  latitude: 53.8008,

  longitude: -1.5491,

  numberOfPoints: 2,

  usageType: 'Public',

  usageCost: null,

  source: 'open_charge_map',

  lastSyncedAt:
    '2026-11-28T12:00:00.000Z',

  createdAt:
    '2026-11-28T12:00:00.000Z',

  connectors: [],

  access: classifyChargerAccess(
    'Public',
  ),

  attribution: {
    providerId: 1,

    providerName:
      'Open Charge Map Contributors',

    providerWebsite:
      'https://openchargemap.org',

    license: 'CC BY 4.0',

    sourceUrl:
      'https://openchargemap.org/site/poi/details/100001',
  },
};

const RESERVATION: Reservation = {
  id: RESERVATION_ID,

  chargerId: CHARGER_ID,

  chargerName: CHARGER.name,

  operator: CHARGER.operator,

  city: CHARGER.city,

  bookingReference: 'GC-AB12CD34',

  startsAt: STARTS_AT,

  endsAt: ENDS_AT,

  durationHours: 2,

  status: 'confirmed',

  createdAt:
    '2026-11-28T12:00:00.000Z',

  updatedAt:
    '2026-11-28T12:00:00.000Z',

  cancelledAt: null,
};

const CANCELLED_RESERVATION:
  Reservation = {
    ...RESERVATION,

    status: 'cancelled',

    cancelledAt:
      '2026-11-28T13:00:00.000Z',

    updatedAt:
      '2026-11-28T13:00:00.000Z',
  };

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(findChargerById)
    .mockResolvedValue(CHARGER);

  vi.mocked(hasReservationConflict)
    .mockResolvedValue(false);

  vi.mocked(createReservation)
    .mockResolvedValue(RESERVATION);

  vi.mocked(findReservationById)
    .mockResolvedValue(RESERVATION);

  vi.mocked(listReservations)
    .mockResolvedValue({
      reservations: [RESERVATION],

      total: 1,

      limit: 20,

      offset: 0,
    });

  vi.mocked(cancelReservation)
    .mockResolvedValue(
      CANCELLED_RESERVATION,
    );

  vi.mocked(getReservationAvailability)
    .mockResolvedValue({
      chargerId: CHARGER_ID,

      from: AVAILABILITY_FROM,

      to: AVAILABILITY_TO,

      reservedSlots: [
        {
          startsAt: STARTS_AT,

          endsAt: ENDS_AT,
        },
      ],
    });
});

// ============================================
// CREATE RESERVATION
// ============================================

describe('POST /api/reservations', () => {
  it('creates a simulated reservation', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.status).toBe(201);

    expect(response.body).toEqual({
      success: true,

      data: {
        ...RESERVATION,

        simulated: true,
      },
    });

    expect(response.headers.location)
      .toBe(
        `${BASE_URL}/${RESERVATION_ID}`,
      );
  });

  it('stores only the hashed owner token', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.status).toBe(201);

    expect(createReservation)
      .toHaveBeenCalledWith({
        chargerId: CHARGER_ID,

        ownerTokenHash: OWNER_HASH,

        startsAt: STARTS_AT,

        endsAt: ENDS_AT,

        durationHours: 2,
      });

    expect(response.text)
      .not.toContain(OWNER_TOKEN);

    expect(response.text)
      .not.toContain(OWNER_HASH);
  });

  it('calculates the reservation end time', async () => {
    await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        durationHours: 3,
      });

    expect(createReservation)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          endsAt:
            '2099-12-01T13:00:00.000Z',

          durationHours: 3,
        }),
      );
  });

  it.each([
    1, 2, 3, 4, 5, 6,
  ])('accepts a duration of %s hours', async (durationHours) => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        durationHours,
      });

    expect(response.status).toBe(201);

    expect(createReservation)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          durationHours,
        }),
      );
  });

  it.each([
    0,
    -1,
    7,
    24,
    1.5,
    '2',
    null,
  ])('rejects invalid duration: %s', async (durationHours) => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        durationHours,
      });

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_RESERVATION_INPUT');

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it.each([
    'invalid-date',
    '2099-12-01',
    '2099-12-01T10:00:00',
    '2099-02-30T10:00:00Z',
  ])('rejects invalid start time: %s', async (startsAt) => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        startsAt,
      });

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_RESERVATION_INPUT');

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it('rejects reservations in the past', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        startsAt:
          '2020-01-01T10:00:00Z',
      });

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('RESERVATION_IN_PAST');

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it('rejects invalid charger IDs', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        chargerId: 'invalid-id',
      });

    expect(response.status).toBe(400);

    expect(findChargerById)
      .not.toHaveBeenCalled();
  });

  it('rejects unexpected request fields', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        ownerTokenHash: OTHER_OWNER_HASH,

        status: 'confirmed',
      });

    expect(response.status).toBe(400);

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown charger', async () => {
    vi.mocked(findChargerById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.status).toBe(404);

    expect(response.body.error.code)
      .toBe('CHARGER_NOT_FOUND');

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it('checks overlapping reservations before creation', async () => {
    await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(hasReservationConflict)
      .toHaveBeenCalledWith(
        CHARGER_ID,
        STARTS_AT,
        ENDS_AT,
      );
  });

  it('rejects an overlapping reservation', async () => {
    vi.mocked(hasReservationConflict)
      .mockResolvedValueOnce(true);

    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.status).toBe(409);

    expect(response.body.error.code)
      .toBe('RESERVATION_CONFLICT');

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it('handles database-level concurrent reservation conflicts', async () => {
    vi.mocked(createReservation)
      .mockRejectedValueOnce(
        new ReservationRepositoryError(
          'RESERVATION_CONFLICT',

          'Database exclusion constraint.',
        ),
      );

    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.status).toBe(409);

    expect(response.body.error.code)
      .toBe('RESERVATION_CONFLICT');
  });

  it('handles database-level past date rejection', async () => {
    vi.mocked(createReservation)
      .mockRejectedValueOnce(
        new ReservationRepositoryError(
          'RESERVATION_IN_PAST',

          'Database rejected start time.',
        ),
      );

    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('RESERVATION_IN_PAST');
  });

  it('handles database errors without exposing internal details', async () => {
    vi.mocked(createReservation)
      .mockRejectedValueOnce(
        new Error(
          'Internal PostgreSQL connection failure',
        ),
      );

    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.status).toBe(503);

    expect(response.body.error.code)
      .toBe('RESERVATION_DATABASE_ERROR');

    expect(response.text)
      .not.toContain(
        'Internal PostgreSQL connection failure',
      );
  });

  it('disables caching of reservation creation', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send(VALID_INPUT);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });
});

// ============================================
// CHARGER ACCESS REQUIREMENTS
// ============================================

describe('Reservation access requirements', () => {
  const conditionalTypes = [
    'Public - Membership Required',

    'Public - Notice Required',

    'Privately Owned - Notice Required',

    'Private - For Staff, Visitors or Customers',

    'Private - Restricted Access',
  ];

  it.each(conditionalTypes)(
    'requires access confirmation for %s',
    async (usageType) => {
      vi.mocked(findChargerById)
        .mockResolvedValueOnce({
          ...CHARGER,

          usageType,

          access:
            classifyChargerAccess(usageType),
        });

      const response = await request(app)
        .post(BASE_URL)
        .set('Authorization', AUTHORIZATION)
        .send({
          ...VALID_INPUT,

          accessConfirmed: false,
        });

      expect(response.status).toBe(403);

      expect(response.body.error.code)
        .toBe('ACCESS_CONFIRMATION_REQUIRED');

      expect(createReservation)
        .not.toHaveBeenCalled();
    },
  );

  it.each(conditionalTypes)(
    'allows confirmed access for %s',
    async (usageType) => {
      vi.mocked(findChargerById)
        .mockResolvedValueOnce({
          ...CHARGER,

          usageType,

          access:
            classifyChargerAccess(usageType),
        });

      const response = await request(app)
        .post(BASE_URL)
        .set('Authorization', AUTHORIZATION)
        .send({
          ...VALID_INPUT,

          accessConfirmed: true,
        });

      expect(response.status).toBe(201);

      expect(createReservation)
        .toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    null,
    '(Unknown)',
    'Unknown future category',
  ])('blocks unknown access: %s', async (usageType) => {
    vi.mocked(findChargerById)
      .mockResolvedValueOnce({
        ...CHARGER,

        usageType,

        access:
          classifyChargerAccess(usageType),
      });

    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        accessConfirmed: true,
      });

    expect(response.status).toBe(403);

    expect(response.body.error.code)
      .toBe('CHARGER_ACCESS_UNKNOWN');

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it('allows public access without explicit confirmation', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        chargerId: CHARGER_ID,

        startsAt: STARTS_AT,

        durationHours: 2,
      });

    expect(response.status).toBe(201);
  });

  it('rejects a string instead of boolean confirmation', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .send({
        ...VALID_INPUT,

        accessConfirmed: 'true',
      });

    expect(response.status).toBe(400);

    expect(createReservation)
      .not.toHaveBeenCalled();
  });
});

// ============================================
// OWNER AUTHENTICATION
// ============================================

describe('Reservation owner authentication', () => {
  it.each([
    '',
    'Bearer invalid',
    'Bearer abc',
    `Basic ${OWNER_TOKEN}`,
    `Bearer ${'g'.repeat(64)}`,
    `Bearer ${'a'.repeat(63)}`,
    `Bearer ${'a'.repeat(65)}`,
  ])('rejects invalid authorization: %s', async (authorization) => {
    const response = await request(app)
      .get(BASE_URL)
      .set('Authorization', authorization);

    expect(response.status).toBe(401);

    expect(response.body.error.code)
      .toBe('INVALID_OWNER_TOKEN');

    expect(
      response.headers['www-authenticate'],
    ).toContain('Bearer');

    expect(listReservations)
      .not.toHaveBeenCalled();
  });

  it('requires authentication for reservation creation', async () => {
    const response = await request(app)
      .post(BASE_URL)
      .send(VALID_INPUT);

    expect(response.status).toBe(401);

    expect(createReservation)
      .not.toHaveBeenCalled();
  });

  it('requires authentication for reservation details', async () => {
    const response = await request(app)
      .get(
        `${BASE_URL}/${RESERVATION_ID}`,
      );

    expect(response.status).toBe(401);

    expect(findReservationById)
      .not.toHaveBeenCalled();
  });

  it('requires authentication for cancellation', async () => {
    const response = await request(app)
      .patch(
        `${BASE_URL}/${RESERVATION_ID}/cancel`,
      );

    expect(response.status).toBe(401);

    expect(cancelReservation)
      .not.toHaveBeenCalled();
  });

  it('accepts uppercase hexadecimal owner tokens', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .set(
        'Authorization',

        `Bearer ${OWNER_TOKEN.toUpperCase()}`,
      );

    expect(response.status).toBe(200);

    expect(listReservations)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          ownerTokenHash: OWNER_HASH,
        }),
      );
  });

  it('disables caching of authentication errors', async () => {
    const response = await request(app)
      .get(BASE_URL);

    expect(response.status).toBe(401);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });
});

// ============================================
// LIST RESERVATIONS
// ============================================

describe('GET /api/reservations', () => {
  it('returns only owner-scoped reservations', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,

      data: {
        reservations: [
          {
            ...RESERVATION,

            simulated: true,
          },
        ],

        total: 1,

        limit: 20,

        offset: 0,

        simulated: true,
      },
    });

    expect(listReservations)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          ownerTokenHash: OWNER_HASH,

          limit: 20,

          offset: 0,

          upcomingOnly: false,
        }),
      );
  });

  it('supports pagination and status filtering', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .query({
        limit: 10,

        offset: 20,

        status: 'confirmed',

        upcomingOnly: 'true',
      });

    expect(response.status).toBe(200);

    expect(listReservations)
      .toHaveBeenCalledWith({
        ownerTokenHash: OWNER_HASH,

        limit: 10,

        offset: 20,

        status: 'confirmed',

        upcomingOnly: true,
      });
  });

  it('supports cancelled reservation filtering', async () => {
    const response = await request(app)
      .get(BASE_URL)
      .set('Authorization', AUTHORIZATION)
      .query({
        status: 'cancelled',
      });

    expect(response.status).toBe(200);

    expect(listReservations)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'cancelled',
        }),
      );
  });

  it.each([
    'limit=0',
    'limit=101',
    'limit=1.5',
    'limit=abc',
    'offset=-1',
    'offset=1.5',
    'status=invalid',
    'upcomingOnly=invalid',
    'upcomingOnly=1',
    'ownerTokenHash=invalid',
    'limit=1&limit=2',
  ])('rejects invalid list query: %s', async (query) => {
    const response = await request(app)
      .get(`${BASE_URL}?${query}`)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_RESERVATION_QUERY');

    expect(listReservations)
      .not.toHaveBeenCalled();
  });

  it('returns an empty reservation history', async () => {
    vi.mocked(listReservations)
      .mockResolvedValueOnce({
        reservations: [],

        total: 0,

        limit: 20,

        offset: 0,
      });

    const response = await request(app)
      .get(BASE_URL)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(200);

    expect(response.body.data.reservations)
      .toEqual([]);

    expect(response.body.data.total)
      .toBe(0);
  });

  it('handles database failures', async () => {
    vi.mocked(listReservations)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .get(BASE_URL)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(503);

    expect(response.body.error.code)
      .toBe('RESERVATION_DATABASE_ERROR');
  });
});

// ============================================
// INDIVIDUAL RESERVATION
// ============================================

describe('GET /api/reservations/:id', () => {
  it('returns an individual owned reservation', async () => {
    const response = await request(app)
      .get(
        `${BASE_URL}/${RESERVATION_ID}`,
      )
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      ...RESERVATION,

      simulated: true,
    });

    expect(findReservationById)
      .toHaveBeenCalledWith(
        RESERVATION_ID,

        OWNER_HASH,
      );
  });

  it('rejects an invalid reservation ID', async () => {
    const response = await request(app)
      .get(`${BASE_URL}/invalid-id`)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_RESERVATION_ID');

    expect(findReservationById)
      .not.toHaveBeenCalled();
  });

  it('returns 404 for unknown reservations', async () => {
    vi.mocked(findReservationById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .get(`${BASE_URL}/${UNKNOWN_ID}`)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(404);

    expect(response.body.error.code)
      .toBe('RESERVATION_NOT_FOUND');
  });

  it('does not expose reservations belonging to another owner', async () => {
    vi.mocked(findReservationById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .get(
        `${BASE_URL}/${RESERVATION_ID}`,
      )
      .set(
        'Authorization',

        `Bearer ${OTHER_OWNER_TOKEN}`,
      );

    expect(response.status).toBe(404);

    expect(findReservationById)
      .toHaveBeenCalledWith(
        RESERVATION_ID,

        OTHER_OWNER_HASH,
      );
  });
});

// ============================================
// CANCELLATION
// ============================================

describe('PATCH /api/reservations/:id/cancel', () => {
  const cancelUrl =
    `${BASE_URL}/${RESERVATION_ID}/cancel`;

  it('cancels an owned future reservation', async () => {
    const response = await request(app)
      .patch(cancelUrl)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      ...CANCELLED_RESERVATION,

      simulated: true,
    });

    expect(cancelReservation)
      .toHaveBeenCalledWith(
        RESERVATION_ID,

        OWNER_HASH,
      );
  });

  it('rejects cancellation of an unknown reservation', async () => {
    vi.mocked(cancelReservation)
      .mockResolvedValueOnce(null);

    vi.mocked(findReservationById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .patch(cancelUrl)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(404);

    expect(response.body.error.code)
      .toBe('RESERVATION_NOT_FOUND');
  });

  it('rejects cancellation by a different owner', async () => {
    vi.mocked(cancelReservation)
      .mockResolvedValueOnce(null);

    vi.mocked(findReservationById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .patch(cancelUrl)
      .set(
        'Authorization',

        `Bearer ${OTHER_OWNER_TOKEN}`,
      );

    expect(response.status).toBe(404);

    expect(cancelReservation)
      .toHaveBeenCalledWith(
        RESERVATION_ID,

        OTHER_OWNER_HASH,
      );
  });

  it('rejects repeated cancellation', async () => {
    vi.mocked(cancelReservation)
      .mockResolvedValueOnce(null);

    vi.mocked(findReservationById)
      .mockResolvedValueOnce(
        CANCELLED_RESERVATION,
      );

    const response = await request(app)
      .patch(cancelUrl)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(409);

    expect(response.body.error.code)
      .toBe('RESERVATION_ALREADY_CANCELLED');
  });

  it('rejects cancellation after the start time', async () => {
    vi.mocked(cancelReservation)
      .mockResolvedValueOnce(null);

    vi.mocked(findReservationById)
      .mockResolvedValueOnce({
        ...RESERVATION,

        startsAt:
          '2020-01-01T10:00:00.000Z',

        endsAt:
          '2020-01-01T12:00:00.000Z',
      });

    const response = await request(app)
      .patch(cancelUrl)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(409);

    expect(response.body.error.code)
      .toBe('RESERVATION_ALREADY_STARTED');
  });

  it('rejects invalid cancellation identifiers', async () => {
    const response = await request(app)
      .patch(
        `${BASE_URL}/invalid-id/cancel`,
      )
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(400);

    expect(cancelReservation)
      .not.toHaveBeenCalled();
  });

  it('handles cancellation database failures', async () => {
    vi.mocked(cancelReservation)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .patch(cancelUrl)
      .set('Authorization', AUTHORIZATION);

    expect(response.status).toBe(503);

    expect(response.body.error.code)
      .toBe('RESERVATION_DATABASE_ERROR');
  });

  it('disables caching of cancellation responses', async () => {
    const response = await request(app)
      .patch(cancelUrl)
      .set('Authorization', AUTHORIZATION);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });
});

// ============================================
// PUBLIC AVAILABILITY CALENDAR
// ============================================

describe('GET /api/reservations/availability/:chargerId', () => {
  const availabilityUrl =
    `${BASE_URL}/availability/${CHARGER_ID}`;

  const query = {
    from: AVAILABILITY_FROM,

    to: AVAILABILITY_TO,
  };

  it('returns reserved time slots without authentication', async () => {
    const response = await request(app)
      .get(availabilityUrl)
      .query(query);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,

      data: {
        chargerId: CHARGER_ID,

        from: AVAILABILITY_FROM,

        to: AVAILABILITY_TO,

        reservedSlots: [
          {
            startsAt: STARTS_AT,

            endsAt: ENDS_AT,
          },
        ],

        simulated: true,
      },
    });
  });

  it('does not expose reservation ownership or booking references', async () => {
    const response = await request(app)
      .get(availabilityUrl)
      .query(query);

    expect(response.status).toBe(200);

    expect(response.text)
      .not.toContain('ownerToken');

    expect(response.text)
      .not.toContain('bookingReference');

    expect(response.text)
      .not.toContain(RESERVATION_ID);
  });

  it('returns an empty calendar when no reservations exist', async () => {
    vi.mocked(getReservationAvailability)
      .mockResolvedValueOnce({
        chargerId: CHARGER_ID,

        from: AVAILABILITY_FROM,

        to: AVAILABILITY_TO,

        reservedSlots: [],
      });

    const response = await request(app)
      .get(availabilityUrl)
      .query(query);

    expect(response.status).toBe(200);

    expect(response.body.data.reservedSlots)
      .toEqual([]);
  });

  it('rejects a missing date range', async () => {
    const response = await request(app)
      .get(availabilityUrl);

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_AVAILABILITY_RANGE');

    expect(getReservationAvailability)
      .not.toHaveBeenCalled();
  });

  it('rejects invalid charger identifiers', async () => {
    const response = await request(app)
      .get(
        `${BASE_URL}/availability/invalid-id`,
      )
      .query(query);

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_CHARGER_ID');
  });

  it('returns 404 for an unknown charger', async () => {
    vi.mocked(findChargerById)
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .get(availabilityUrl)
      .query(query);

    expect(response.status).toBe(404);

    expect(response.body.error.code)
      .toBe('CHARGER_NOT_FOUND');
  });

  it('rejects reversed date ranges', async () => {
    const response = await request(app)
      .get(availabilityUrl)
      .query({
        from: AVAILABILITY_TO,

        to: AVAILABILITY_FROM,
      });

    expect(response.status).toBe(400);

    expect(getReservationAvailability)
      .not.toHaveBeenCalled();
  });

  it('rejects ranges exceeding 31 days', async () => {
    const response = await request(app)
      .get(availabilityUrl)
      .query({
        from:
          '2099-01-01T00:00:00Z',

        to:
          '2099-03-01T00:00:00Z',
      });

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('INVALID_AVAILABILITY_RANGE');
  });

  it('handles database errors', async () => {
    vi.mocked(getReservationAvailability)
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      );

    const response = await request(app)
      .get(availabilityUrl)
      .query(query);

    expect(response.status).toBe(503);

    expect(response.body.error.code)
      .toBe('RESERVATION_DATABASE_ERROR');
  });

  it('disables caching of availability information', async () => {
    const response = await request(app)
      .get(availabilityUrl)
      .query(query);

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });
});

// ============================================
// OWNER TOKEN HASHING
// ============================================

describe('hashOwnerToken', () => {
  it('produces a SHA-256 hexadecimal hash', () => {
    expect(hashOwnerToken(OWNER_TOKEN))
      .toBe(OWNER_HASH);

    expect(hashOwnerToken(OWNER_TOKEN))
      .toMatch(/^[a-f0-9]{64}$/);
  });

  it('produces different hashes for different owners', () => {
    expect(hashOwnerToken(OWNER_TOKEN))
      .not.toBe(
        hashOwnerToken(OTHER_OWNER_TOKEN),
      );
  });

  it('normalises hexadecimal case', () => {
    expect(
      hashOwnerToken(
        OWNER_TOKEN.toUpperCase(),
      ),
    ).toBe(OWNER_HASH);
  });

  it.each([
    null,
    undefined,
    '',
    'invalid-token',
    123,
    {},
  ])('rejects invalid owner token: %s', (value) => {
    expect(() =>
      hashOwnerToken(value),
    ).toThrow(
      ReservationServiceError,
    );
  });
});

// ============================================
// BOOKING REFERENCE
// ============================================

describe('generateBookingReference', () => {
  it('generates a correctly formatted booking reference', () => {
    expect(generateBookingReference())
      .toMatch(/^GC-[A-Z0-9]{8}$/);
  });

  it('generates multiple correctly formatted references', () => {
    for (
      let index = 0;
      index < 20;
      index += 1
    ) {
      expect(generateBookingReference())
        .toMatch(/^GC-[A-F0-9]{8}$/);
    }
  });
});

// ============================================
// RESERVATION TIME CALCULATION
// ============================================

describe('calculateReservationTimeRange', () => {
  const now = Date.parse(
    '2099-12-01T08:00:00Z',
  );

  it('calculates the correct end time', () => {
    expect(
      calculateReservationTimeRange(
        STARTS_AT,

        2,

        now,
      ),
    ).toEqual({
      startsAt: STARTS_AT,

      endsAt: ENDS_AT,

      durationHours: 2,
    });
  });

  it('supports reservations crossing midnight', () => {
    expect(
      calculateReservationTimeRange(
        '2099-12-01T23:00:00Z',

        3,

        now,
      ).endsAt,
    ).toBe(
      '2099-12-02T02:00:00.000Z',
    );
  });

  it('normalises timezone offsets to UTC', () => {
    expect(
      calculateReservationTimeRange(
        '2099-12-01T11:00:00+01:00',

        2,

        now,
      ),
    ).toEqual({
      startsAt: STARTS_AT,

      endsAt: ENDS_AT,

      durationHours: 2,
    });
  });

  it('rejects a start time equal to the current time', () => {
    expect(() =>
      calculateReservationTimeRange(
        '2099-12-01T08:00:00Z',

        2,

        now,
      ),
    ).toThrow(
      ReservationServiceError,
    );
  });

  it.each([
    0,
    -1,
    7,
    1.5,
    Infinity,
    Number.NaN,
  ])('rejects invalid duration: %s', (duration) => {
    expect(() =>
      calculateReservationTimeRange(
        STARTS_AT,

        duration,

        now,
      ),
    ).toThrow(
      ReservationServiceError,
    );
  });

  it('rejects an invalid reference clock', () => {
    expect(() =>
      calculateReservationTimeRange(
        STARTS_AT,

        2,

        Number.NaN,
      ),
    ).toThrow(
      ReservationServiceError,
    );
  });

  it('supports the maximum six-hour reservation', () => {
    expect(
      calculateReservationTimeRange(
        STARTS_AT,

        6,

        now,
      ).endsAt,
    ).toBe(
      '2099-12-01T16:00:00.000Z',
    );
  });
});

// ============================================
// AVAILABILITY RANGE VALIDATION
// ============================================

describe('validateAvailabilityRange', () => {
  it('accepts a valid availability range', () => {
    expect(
      validateAvailabilityRange({
        from: AVAILABILITY_FROM,

        to: AVAILABILITY_TO,
      }),
    ).toEqual({
      from: AVAILABILITY_FROM,

      to: AVAILABILITY_TO,
    });
  });

  it('accepts exactly 31 days', () => {
    expect(
      validateAvailabilityRange({
        from:
          '2099-01-01T00:00:00Z',

        to:
          '2099-02-01T00:00:00Z',
      }),
    ).toEqual({
      from:
        '2099-01-01T00:00:00.000Z',

      to:
        '2099-02-01T00:00:00.000Z',
    });
  });

  it('rejects identical start and end timestamps', () => {
    expect(() =>
      validateAvailabilityRange({
        from: AVAILABILITY_FROM,

        to: AVAILABILITY_FROM,
      }),
    ).toThrow(
      ReservationServiceError,
    );
  });

  it('normalises availability timezone offsets', () => {
    expect(
      validateAvailabilityRange({
        from:
          '2099-12-01T01:00:00+01:00',

        to:
          '2099-12-02T01:00:00+01:00',
      }),
    ).toEqual({
      from: AVAILABILITY_FROM,

      to: AVAILABILITY_TO,
    });
  });
});
