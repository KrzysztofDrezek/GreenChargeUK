
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { apiClient, ApiClientError } from './api.client';

import {
  createReservation,
  getReservations,
  getReservation,
  cancelReservation,
  getReservationAvailability,
  validateCreateReservation,
} from './reservation.api';

import type {
  CreateReservationRequest,
  DemoReservation,
  ReservationListResponse,
  ReservationAvailabilityResponse,
} from '../types/reservation.types';

const CHARGER_ID =
  '123e4567-e89b-42d3-a456-426614174000';

const RESERVATION_ID =
  '123e4567-e89b-42d3-a456-426614174001';

const OTHER_ID =
  '123e4567-e89b-42d3-a456-426614174002';

const OWNER_TOKEN = 'ab'.repeat(32);

const NOW = '2027-01-10T08:00:00.000Z';
const START = '2027-01-10T12:00:00.000Z';
const END = '2027-01-10T14:00:00.000Z';

const OWNER_OPTIONS = {
  ownerToken: OWNER_TOKEN,
};

function createRequest(
  overrides: Partial<CreateReservationRequest> = {},
): CreateReservationRequest {
  return {
    chargerId: CHARGER_ID,
    startsAt: START,
    durationHours: 2,
    accessConfirmed: false,
    ...overrides,
  };
}

function createResponse(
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
    createdAt: NOW,
    updatedAt: NOW,
    cancelledAt: null,
    simulated: true,
    ...overrides,
  };
}

function createListResponse(
  overrides: Partial<ReservationListResponse> = {},
): ReservationListResponse {
  return {
    reservations: [createResponse()],
    total: 1,
    limit: 20,
    offset: 0,
    simulated: true,
    ...overrides,
  };
}

function createAvailabilityResponse(
  overrides: Partial<ReservationAvailabilityResponse> = {},
): ReservationAvailabilityResponse {
  return {
    chargerId: CHARGER_ID,
    from: '2027-01-10T00:00:00.000Z',
    to: '2027-01-11T00:00:00.000Z',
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

function createAvailabilityQuery() {
  return {
    chargerId: CHARGER_ID,
    from: '2027-01-10T00:00:00.000Z',
    to: '2027-01-11T00:00:00.000Z',
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});


describe('Reservation request validation', () => {
  it('accepts a valid reservation request', () => {
    expect(() =>
      validateCreateReservation(createRequest()),
    ).not.toThrow();
  });

  it('rejects an invalid charger identifier', () => {
    expect(() =>
      validateCreateReservation(
        createRequest({ chargerId: 'invalid' }),
      ),
    ).toThrow(ApiClientError);
  });

  it('rejects a reservation in the past', () => {
    expect(() =>
      validateCreateReservation(
        createRequest({
          startsAt: '2027-01-09T12:00:00Z',
        }),
      ),
    ).toThrow(ApiClientError);
  });

  it('rejects a reservation starting now', () => {
    expect(() =>
      validateCreateReservation(
        createRequest({ startsAt: NOW }),
      ),
    ).toThrow(ApiClientError);
  });

  it.each([
    '',
    'invalid',
    '2027-01-10',
    '2027-01-10T12:00:00',
    '2027-99-10T12:00:00Z',
  ])('rejects invalid timestamp %s', (startsAt) => {
    expect(() =>
      validateCreateReservation(
        createRequest({ startsAt }),
      ),
    ).toThrow(ApiClientError);
  });

  it.each([1, 2, 3, 4, 5, 6] as const)(
    'accepts %i whole hours',
    (durationHours) => {
      expect(() =>
        validateCreateReservation(
          createRequest({ durationHours }),
        ),
      ).not.toThrow();
    },
  );

  it('accepts an explicit timezone offset', () => {
    expect(() =>
      validateCreateReservation(
        createRequest({
          startsAt: '2027-01-10T13:00:00+01:00',
        }),
      ),
    ).not.toThrow();
  });

  it('accepts access confirmation', () => {
    expect(() =>
      validateCreateReservation(
        createRequest({ accessConfirmed: true }),
      ),
    ).not.toThrow();
  });
});


describe('Create reservation', () => {
  it('submits a reservation using the owner token', async () => {
    const response = createResponse();

    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(response);

    const request = createRequest();

    const result = await createReservation(
      request,
      OWNER_OPTIONS,
    );

    expect(result).toEqual(response);

    expect(post).toHaveBeenCalledTimes(1);

    expect(post).toHaveBeenCalledWith(
      '/reservations',
      expect.objectContaining({
        chargerId: CHARGER_ID,
        startsAt: START,
        durationHours: 2,
      }),
      expect.objectContaining({
        ownerToken: OWNER_TOKEN,
      }),
    );
  });

  it('forwards access confirmation', async () => {
    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(createResponse());

    await createReservation(
      createRequest({ accessConfirmed: true }),
      OWNER_OPTIONS,
    );

    expect(post).toHaveBeenCalledWith(
      '/reservations',
      expect.objectContaining({
        accessConfirmed: true,
      }),
      expect.objectContaining({
        ownerToken: OWNER_TOKEN,
      }),
    );
  });

  it('forwards the abort signal and timeout', async () => {
    const controller = new AbortController();

    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(createResponse());

    await createReservation(
      createRequest(),
      {
        ...OWNER_OPTIONS,
        signal: controller.signal,
        timeoutMs: 10_000,
      },
    );

    expect(post).toHaveBeenCalledWith(
      '/reservations',
      expect.any(Object),
      expect.objectContaining({
        signal: controller.signal,
        timeoutMs: 10_000,
      }),
    );
  });

  it('rejects invalid requests before contacting the API', async () => {
    const post = vi.spyOn(apiClient, 'post');

    await expect(
      createReservation(
        createRequest({ chargerId: 'invalid' }),
        OWNER_OPTIONS,
      ),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    '',
    'invalid',
    'ab'.repeat(31),
    'ab'.repeat(33),
    'zz'.repeat(32),
  ])('rejects invalid owner token %s', async (ownerToken) => {
    const post = vi.spyOn(apiClient, 'post');

    await expect(
      createReservation(
        createRequest(),
        { ownerToken },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_OWNER_TOKEN',
    });

    expect(post).not.toHaveBeenCalled();
  });

  it('normalises uppercase owner tokens', async () => {
    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(createResponse());

    await createReservation(
      createRequest(),
      {
        ownerToken: OWNER_TOKEN.toUpperCase(),
      },
    );

    expect(post).toHaveBeenCalledWith(
      '/reservations',
      expect.any(Object),
      expect.objectContaining({
        ownerToken: OWNER_TOKEN,
      }),
    );
  });

  it('preserves a reservation conflict error', async () => {
    const error = new ApiClientError(
      'RESERVATION_CONFLICT',
      'The station is already reserved.',
      409,
    );

    vi.spyOn(apiClient, 'post')
      .mockRejectedValue(error);

    await expect(
      createReservation(
        createRequest(),
        OWNER_OPTIONS,
      ),
    ).rejects.toBe(error);
  });

  it('preserves an access confirmation error', async () => {
    const error = new ApiClientError(
      'ACCESS_CONFIRMATION_REQUIRED',
      'Access confirmation is required.',
      403,
    );

    vi.spyOn(apiClient, 'post')
      .mockRejectedValue(error);

    await expect(
      createReservation(
        createRequest(),
        OWNER_OPTIONS,
      ),
    ).rejects.toBe(error);
  });

  it('preserves a server availability error', async () => {
    const error = new ApiClientError(
      'RESERVATION_DATABASE_ERROR',
      'Reservation service unavailable.',
      503,
    );

    vi.spyOn(apiClient, 'post')
      .mockRejectedValue(error);

    await expect(
      createReservation(
        createRequest(),
        OWNER_OPTIONS,
      ),
    ).rejects.toBe(error);
  });

  it.each([
    null,
    undefined,
    {},
    [],
    'invalid',
    {
      ...createResponse(),
      id: 'invalid',
    },
    {
      ...createResponse(),
      simulated: false,
    },
    {
      ...createResponse(),
      status: 'unknown',
    },
    {
      ...createResponse(),
      durationHours: 0,
    },
    {
      ...createResponse(),
      durationHours: 7,
    },
    {
      ...createResponse(),
      startsAt: 'invalid',
    },
    {
      ...createResponse(),
      endsAt: 'invalid',
    },
  ])('rejects malformed reservation response %#', async (response) => {
    vi.spyOn(apiClient, 'post')
      .mockResolvedValue(response);

    await expect(
      createReservation(
        createRequest(),
        OWNER_OPTIONS,
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_RESERVATION_RESPONSE',
      status: 502,
    });
  });
});

describe('Get reservation list', () => {
  it('retrieves reservations belonging to the owner', async () => {
    const response = createListResponse();

    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    const result = await getReservations(
      {},
      OWNER_OPTIONS,
    );

    expect(result).toEqual(response);

    expect(get).toHaveBeenCalledWith(
      '/reservations',
      expect.objectContaining({
        ownerToken: OWNER_TOKEN,
        query: expect.objectContaining({
          limit: 20,
          offset: 0,
        }),
      }),
    );
  });

  it('supports confirmed and upcoming filters', async () => {
    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue(createListResponse());

    await getReservations(
      {
        status: 'confirmed',
        upcomingOnly: true,
        limit: 20,
        offset: 0,
      },
      OWNER_OPTIONS,
    );

    expect(get).toHaveBeenCalledWith(
      '/reservations',
      expect.objectContaining({
        query: expect.objectContaining({
          status: 'confirmed',
          upcomingOnly: true,
          limit: 20,
          offset: 0,
        }),
      }),
    );
  });

  it('supports cancelled reservation filtering', async () => {
    const response = createListResponse({
      reservations: [
        createResponse({
          status: 'cancelled',
          cancelledAt: NOW,
        }),
      ],
    });

    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservations(
        { status: 'cancelled' },
        OWNER_OPTIONS,
      ),
    ).resolves.toEqual(response);

    expect(get).toHaveBeenCalledWith(
      '/reservations',
      expect.objectContaining({
        query: expect.objectContaining({
          status: 'cancelled',
        }),
      }),
    );
  });

  it('supports pagination', async () => {
    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue(
        createListResponse({
          total: 120,
          limit: 100,
          offset: 100,
        }),
      );

    await getReservations(
      {
        limit: 100,
        offset: 100,
      },
      OWNER_OPTIONS,
    );

    expect(get).toHaveBeenCalledWith(
      '/reservations',
      expect.objectContaining({
        query: expect.objectContaining({
          limit: 100,
          offset: 100,
        }),
      }),
    );
  });

  it('accepts an empty reservation list', async () => {
    const response = createListResponse({
      reservations: [],
      total: 0,
    });

    vi.spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservations({}, OWNER_OPTIONS),
    ).resolves.toEqual(response);
  });

  it('rejects an invalid owner token', async () => {
    const get = vi.spyOn(apiClient, 'get');

    await expect(
      getReservations(
        {},
        { ownerToken: 'invalid' },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_OWNER_TOKEN',
    });

    expect(get).not.toHaveBeenCalled();
  });

  it.each([0, -1, 101, 1.5])(
    'rejects invalid page limit %s',
    async (limit) => {
      const get = vi.spyOn(apiClient, 'get');

      await expect(
        getReservations(
          { limit },
          OWNER_OPTIONS,
        ),
      ).rejects.toBeInstanceOf(ApiClientError);

      expect(get).not.toHaveBeenCalled();
    },
  );

  it.each([-1, 0.5])(
    'rejects invalid offset %s',
    async (offset) => {
      const get = vi.spyOn(apiClient, 'get');

      await expect(
        getReservations(
          { offset },
          OWNER_OPTIONS,
        ),
      ).rejects.toBeInstanceOf(ApiClientError);

      expect(get).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    {},
    [],
    {
      ...createListResponse(),
      reservations: null,
    },
    {
      ...createListResponse(),
      reservations: [{}],
    },
    {
      ...createListResponse(),
      total: -1,
    },
    {
      ...createListResponse(),
      simulated: false,
    },
  ])('rejects malformed reservation list %#', async (response) => {
    vi.spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservations({}, OWNER_OPTIONS),
    ).rejects.toMatchObject({
      code: 'INVALID_RESERVATION_RESPONSE',
    });
  });
});

describe('Get individual reservation', () => {
  it('retrieves the requested reservation', async () => {
    const response = createResponse();

    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservation(
        RESERVATION_ID,
        OWNER_OPTIONS,
      ),
    ).resolves.toEqual(response);

    expect(get).toHaveBeenCalledWith(
      `/reservations/${RESERVATION_ID}`,
      expect.objectContaining({
        ownerToken: OWNER_TOKEN,
      }),
    );
  });

  it('rejects invalid reservation identifiers', async () => {
    const get = vi.spyOn(apiClient, 'get');

    await expect(
      getReservation(
        'invalid',
        OWNER_OPTIONS,
      ),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(get).not.toHaveBeenCalled();
  });

  it('rejects responses belonging to another reservation', async () => {
    vi.spyOn(apiClient, 'get')
      .mockResolvedValue(
        createResponse({ id: OTHER_ID }),
      );

    await expect(
      getReservation(
        RESERVATION_ID,
        OWNER_OPTIONS,
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_RESERVATION_RESPONSE',
    });
  });

  it('preserves a reservation not found error', async () => {
    const error = new ApiClientError(
      'RESERVATION_NOT_FOUND',
      'Reservation not found.',
      404,
    );

    vi.spyOn(apiClient, 'get')
      .mockRejectedValue(error);

    await expect(
      getReservation(
        RESERVATION_ID,
        OWNER_OPTIONS,
      ),
    ).rejects.toBe(error);
  });
});

describe('Cancel reservation', () => {
  it('cancels a reservation using PATCH', async () => {
    const response = createResponse({
      status: 'cancelled',
      cancelledAt: NOW,
    });

    const patch = vi
      .spyOn(apiClient, 'patch')
      .mockResolvedValue(response);

    await expect(
      cancelReservation(
        RESERVATION_ID,
        OWNER_OPTIONS,
      ),
    ).resolves.toEqual(response);

    expect(patch).toHaveBeenCalledWith(
      `/reservations/${RESERVATION_ID}/cancel`,
      undefined,
      expect.objectContaining({
        ownerToken: OWNER_TOKEN,
      }),
    );
  });

  it('rejects an invalid reservation identifier', async () => {
    const patch = vi.spyOn(apiClient, 'patch');

    await expect(
      cancelReservation(
        'invalid',
        OWNER_OPTIONS,
      ),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(patch).not.toHaveBeenCalled();
  });

  it('rejects cancellation with an invalid owner token', async () => {
    const patch = vi.spyOn(apiClient, 'patch');

    await expect(
      cancelReservation(
        RESERVATION_ID,
        { ownerToken: 'invalid' },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_OWNER_TOKEN',
    });

    expect(patch).not.toHaveBeenCalled();
  });

  it('rejects an unchanged confirmed response', async () => {
    vi.spyOn(apiClient, 'patch')
      .mockResolvedValue(createResponse());

    await expect(
      cancelReservation(
        RESERVATION_ID,
        OWNER_OPTIONS,
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_RESERVATION_RESPONSE',
    });
  });

  it('rejects cancellation of an unexpected reservation', async () => {
    vi.spyOn(apiClient, 'patch')
      .mockResolvedValue(
        createResponse({
          id: OTHER_ID,
          status: 'cancelled',
          cancelledAt: NOW,
        }),
      );

    await expect(
      cancelReservation(
        RESERVATION_ID,
        OWNER_OPTIONS,
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_RESERVATION_RESPONSE',
    });
  });

  it.each([
    'RESERVATION_ALREADY_CANCELLED',
    'RESERVATION_ALREADY_STARTED',
  ])('preserves cancellation error %s', async (code) => {
    const error = new ApiClientError(
      code,
      'Cancellation unavailable.',
      409,
    );

    vi.spyOn(apiClient, 'patch')
      .mockRejectedValue(error);

    await expect(
      cancelReservation(
        RESERVATION_ID,
        OWNER_OPTIONS,
      ),
    ).rejects.toBe(error);
  });
});

describe('Reservation availability', () => {
  it('retrieves availability without authentication', async () => {
    const query = createAvailabilityQuery();
    const response = createAvailabilityResponse();

    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservationAvailability(query),
    ).resolves.toEqual(response);

    expect(get).toHaveBeenCalledWith(
      `/reservations/availability/${CHARGER_ID}`,
      expect.objectContaining({
        query: expect.objectContaining({
          from: query.from,
          to: query.to,
        }),
      }),
    );

    const options = get.mock.calls[0]?.[1];

    expect(options?.ownerToken).toBeUndefined();
  });

  it('accepts availability with no reserved slots', async () => {
    const response = createAvailabilityResponse({
      reservedSlots: [],
    });

    vi.spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservationAvailability(
        createAvailabilityQuery(),
      ),
    ).resolves.toEqual(response);
  });

  it('forwards request cancellation options', async () => {
    const controller = new AbortController();

    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue(createAvailabilityResponse());

    await getReservationAvailability(
      createAvailabilityQuery(),
      {
        signal: controller.signal,
        timeoutMs: 15_000,
      },
    );

    expect(get).toHaveBeenCalledWith(
      `/reservations/availability/${CHARGER_ID}`,
      expect.objectContaining({
        signal: controller.signal,
        timeoutMs: 15_000,
      }),
    );
  });

  it('rejects an invalid station identifier', async () => {
    const get = vi.spyOn(apiClient, 'get');

    await expect(
      getReservationAvailability({
        ...createAvailabilityQuery(),
        chargerId: 'invalid',
      }),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    'invalid',
    '',
    '2027-01-10T00:00:00',
  ])('rejects invalid range start %s', async (from) => {
    const get = vi.spyOn(apiClient, 'get');

    await expect(
      getReservationAvailability({
        ...createAvailabilityQuery(),
        from,
      }),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(get).not.toHaveBeenCalled();
  });

  it('rejects a reversed availability range', async () => {
    const get = vi.spyOn(apiClient, 'get');

    await expect(
      getReservationAvailability({
        ...createAvailabilityQuery(),
        to: '2027-01-09T00:00:00Z',
      }),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(get).not.toHaveBeenCalled();
  });

  it('rejects an empty availability range', async () => {
    const query = createAvailabilityQuery();

    const get = vi.spyOn(apiClient, 'get');

    await expect(
      getReservationAvailability({
        ...query,
        to: query.from,
      }),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(get).not.toHaveBeenCalled();
  });

  it('rejects availability ranges exceeding 31 days', async () => {
    const get = vi.spyOn(apiClient, 'get');

    await expect(
      getReservationAvailability({
        ...createAvailabilityQuery(),
        to: '2027-03-10T00:00:00Z',
      }),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(get).not.toHaveBeenCalled();
  });

  it('accepts a 31-day availability range', async () => {
    const query = {
      ...createAvailabilityQuery(),
      to: '2027-02-10T00:00:00.000Z',
    };

    const response = createAvailabilityResponse({
      to: query.to,
    });

    vi.spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservationAvailability(query),
    ).resolves.toEqual(response);
  });

  it('rejects availability belonging to another station', async () => {
    vi.spyOn(apiClient, 'get')
      .mockResolvedValue(
        createAvailabilityResponse({
          chargerId: OTHER_ID,
        }),
      );

    await expect(
      getReservationAvailability(
        createAvailabilityQuery(),
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_RESERVATION_RESPONSE',
    });
  });

  it.each([
    null,
    {},
    [],
    {
      ...createAvailabilityResponse(),
      simulated: false,
    },
    {
      ...createAvailabilityResponse(),
      reservedSlots: null,
    },
    {
      ...createAvailabilityResponse(),
      reservedSlots: [
        {
          startsAt: 'invalid',
          endsAt: END,
        },
      ],
    },
    {
      ...createAvailabilityResponse(),
      reservedSlots: [
        {
          startsAt: END,
          endsAt: START,
        },
      ],
    },
    {
      ...createAvailabilityResponse(),
      reservedSlots: [
        {
          startsAt: START,
          endsAt: START,
        },
      ],
    },
  ])('rejects malformed availability response %#', async (response) => {
    vi.spyOn(apiClient, 'get')
      .mockResolvedValue(response);

    await expect(
      getReservationAvailability(
        createAvailabilityQuery(),
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_RESERVATION_RESPONSE',
    });
  });
});
