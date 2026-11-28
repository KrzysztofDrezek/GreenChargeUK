
import { randomBytes } from 'node:crypto';

import { z } from 'zod';

const API_URL =
  'http://localhost:3001/api';

const HOUR_MS =
  60 * 60 * 1000;

const OWNER_TOKEN =
  randomBytes(32).toString('hex');

const OTHER_OWNER_TOKEN =
  randomBytes(32).toString('hex');

const chargerSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  usageType: z.string().nullable(),
});

const chargerListSchema = z.object({
  chargers: z.array(chargerSchema),
});

const reservationSchema = z.object({
  id: z.uuid(),
  chargerId: z.uuid(),
  bookingReference: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  durationHours: z.number(),
  status: z.enum([
    'confirmed',
    'cancelled',
  ]),
  simulated: z.literal(true),
});

const reservationListSchema = z.object({
  reservations: z.array(
    reservationSchema,
  ),
  total: z.number(),
  simulated: z.literal(true),
});

const availabilitySchema = z.object({
  chargerId: z.uuid(),
  from: z.string(),
  to: z.string(),
  simulated: z.literal(true),

  reservedSlots: z.array(
    z.object({
      startsAt: z.string(),
      endsAt: z.string(),
    }),
  ),
});

const apiResponseSchema = z.object({
  success: z.boolean(),
  data: z.unknown().optional(),

  error: z.object({
    code: z.string(),
    message: z.string(),
  }).optional(),
});

type Reservation =
  z.infer<typeof reservationSchema>;

interface ApiResult {
  status: number;
  success: boolean;
  data?: unknown;

  error?: {
    code: string;
    message: string;
  };
}

interface CreatedReservation {
  id: string;
  ownerToken: string;
}

const createdReservations:
  CreatedReservation[] = [];

const cancelledReservations =
  new Set<string>();

let passed = 0;

let failed = 0;

// ============================================
// HTTP CLIENT
// ============================================

async function apiRequest(
  path: string,

  method = 'GET',

  ownerToken?: string,

  body?: unknown,
): Promise<ApiResult> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (ownerToken) {
    headers.Authorization =
      `Bearer ${ownerToken}`;
  }

  if (body !== undefined) {
    headers['Content-Type'] =
      'application/json';
  }

  const response = await fetch(
    `${API_URL}${path}`,
    {
      method,
      headers,

      ...(body !== undefined
        ? {
            body: JSON.stringify(body),
          }
        : {}),

      signal:
        AbortSignal.timeout(30000),
    },
  );

  const payload: unknown =
    await response.json();

  const parsed =
    apiResponseSchema.parse(payload);

  return {
    status: response.status,

    ...parsed,
  };
}

// ============================================
// ASSERTIONS
// ============================================

function assert(
  condition: boolean,

  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertStatus(
  result: ApiResult,

  expectedStatus: number,

  expectedErrorCode?: string,
): void {
  assert(
    result.status === expectedStatus,

    `Expected HTTP ${expectedStatus}, received ${result.status}. ${result.error?.code ?? ''}`,
  );

  assert(
    result.success ===
      (expectedStatus < 400),

    'Unexpected API success flag.',
  );

  if (expectedErrorCode) {
    assert(
      result.error?.code ===
        expectedErrorCode,

      `Expected ${expectedErrorCode}, received ${result.error?.code ?? 'none'}.`,
    );
  }
}

async function runTest(
  name: string,

  action: () => Promise<void>,
): Promise<void> {
  try {
    await action();

    passed += 1;

    console.log(
      `[PASS] ${name}`,
    );
  } catch (error: unknown) {
    failed += 1;

    console.error(
      `[FAIL] ${name}`,

      error instanceof Error
        ? error.message
        : 'Unknown error',
    );
  }
}

// ============================================
// RESERVATION HELPERS
// ============================================

function addHours(
  timestamp: string,

  hours: number,
): string {
  return new Date(
    Date.parse(timestamp) +
      hours * HOUR_MS,
  ).toISOString();
}

async function submitReservation(
  chargerId: string,

  startsAt: string,

  durationHours: number,

  ownerToken = OWNER_TOKEN,

  accessConfirmed = false,
): Promise<ApiResult> {
  const result = await apiRequest(
    '/reservations',

    'POST',

    ownerToken,

    {
      chargerId,
      startsAt,
      durationHours,
      accessConfirmed,
    },
  );

  // Track every successfully created booking,
  // including unexpected successes.

  if (result.status === 201) {
    const identifier = z.object({
      id: z.uuid(),
    }).parse(result.data);

    createdReservations.push({
      id: identifier.id,
      ownerToken,
    });
  }

  return result;
}

async function createBooking(
  chargerId: string,

  startsAt: string,

  durationHours: number,

  ownerToken = OWNER_TOKEN,
): Promise<Reservation> {
  const result =
    await submitReservation(
      chargerId,

      startsAt,

      durationHours,

      ownerToken,
    );

  assertStatus(result, 201);

  return reservationSchema.parse(
    result.data,
  );
}

async function cancelBooking(
  reservationId: string,

  ownerToken = OWNER_TOKEN,
): Promise<Reservation> {
  const result = await apiRequest(
    `/reservations/${reservationId}/cancel`,

    'PATCH',

    ownerToken,
  );

  assertStatus(result, 200);

  cancelledReservations.add(
    reservationId,
  );

  return reservationSchema.parse(
    result.data,
  );
}

// ============================================
// SELECT PUBLIC CHARGERS
// ============================================

async function selectChargers():
  Promise<{
    first: z.infer<typeof chargerSchema>;
    second: z.infer<typeof chargerSchema>;
  }> {
  const result = await apiRequest(
    '/chargers?accessCategories=public&limit=2',
  );

  assertStatus(result, 200);

  const { chargers } =
    chargerListSchema.parse(
      result.data,
    );

  const first = chargers[0];

  const second = chargers[1];

  assert(
    first !== undefined &&
    second !== undefined,

    'At least two public charging stations are required.',
  );

  assert(
    first.id !== second.id,

    'Two distinct charging stations are required.',
  );

  return {
    first,
    second,
  };
}

// ============================================
// CLEANUP
// ============================================

async function cleanup():
  Promise<void> {
  console.log(
    '\nCancelling test reservations...',
  );

  let cleanupFailures = 0;

  for (const entry of createdReservations) {
    if (
      cancelledReservations.has(
        entry.id,
      )
    ) {
      continue;
    }

    try {
      const result =
        await apiRequest(
          `/reservations/${entry.id}/cancel`,

          'PATCH',

          entry.ownerToken,
        );

      if (
        result.status === 200 ||
        (
          result.status === 409 &&
          result.error?.code ===
            'RESERVATION_ALREADY_CANCELLED'
        )
      ) {
        cancelledReservations.add(
          entry.id,
        );

        console.log(
          `[CLEANUP PASS] ${entry.id}`,
        );
      } else {
        cleanupFailures += 1;

        console.error(
          `[CLEANUP FAIL] ${entry.id}`,
        );
      }
    } catch (error: unknown) {
      cleanupFailures += 1;

      console.error(
        `[CLEANUP FAIL] ${entry.id}`,

        error instanceof Error
          ? error.message
          : 'Unknown error',
      );
    }
  }

  console.log(
    `Test reservations created: ${createdReservations.length}`,
  );

  console.log(
    `Test reservations cancelled: ${cancelledReservations.size}`,
  );

  if (cleanupFailures > 0) {
    process.exitCode = 1;
  }
}

// ============================================
// INTEGRATION TESTS
// ============================================

async function main():
  Promise<void> {
  console.log(
    '============================================',
  );

  console.log(
    'GreenChargeUK Reservation Integration Check',
  );

  console.log(
    '============================================',
  );

  const health =
    await apiRequest('/health');

  assertStatus(health, 200);

  const {
    first,
    second,
  } = await selectChargers();

  console.log(
    `Station A: ${first.name}`,
  );

  console.log(
    `Station B: ${second.name}`,
  );

  // Use a randomly selected future day to
  // reduce interference with existing bookings.

  const randomDayOffset =
    30 + randomBytes(2).readUInt16BE(0) % 335;

  const testDate = new Date(
    Date.now() +
      randomDayOffset * 24 * HOUR_MS,
  );

  testDate.setUTCHours(
    10,
    0,
    0,
    0,
  );

  const startsAt =
    testDate.toISOString();

  const endsAt =
    addHours(startsAt, 2);

  const calendarPath =
    `/reservations/availability/${first.id}`;

  const calendarQuery =
    new URLSearchParams({
      from: addHours(startsAt, -1),

      to: addHours(startsAt, 14),
    }).toString();

  let firstReservation:
    Reservation | undefined;

  await runTest(
    '01 - New owner has no reservations',

    async () => {
      const result =
        await apiRequest(
          '/reservations',

          'GET',

          OWNER_TOKEN,
        );

      assertStatus(result, 200);

      const data =
        reservationListSchema.parse(
          result.data,
        );

      assert(
        data.total === 0,

        'New owner should have no reservations.',
      );
    },
  );

  await runTest(
    '02 - Missing owner token is rejected',

    async () => {
      const result =
        await apiRequest(
          '/reservations',
        );

      assertStatus(
        result,

        401,

        'INVALID_OWNER_TOKEN',
      );
    },
  );

  await runTest(
    '03 - Create a future reservation',

    async () => {
      firstReservation =
        await createBooking(
          first.id,

          startsAt,

          2,
        );

      assert(
        firstReservation.status ===
          'confirmed',

        'Reservation should be confirmed.',
      );

      assert(
        firstReservation.endsAt ===
          endsAt,

        'Incorrect reservation end time.',
      );

      assert(
        /^GC-[A-Z0-9]{8}$/.test(
          firstReservation.bookingReference,
        ),

        'Invalid booking reference.',
      );
    },
  );

  await runTest(
    '04 - Owner can retrieve own reservation',

    async () => {
      assert(
        firstReservation !== undefined,

        'Initial reservation was not created.',
      );

      const result =
        await apiRequest(
          `/reservations/${firstReservation.id}`,

          'GET',

          OWNER_TOKEN,
        );

      assertStatus(result, 200);

      const reservation =
        reservationSchema.parse(
          result.data,
        );

      assert(
        reservation.id ===
          firstReservation.id,

        'Incorrect reservation returned.',
      );
    },
  );

  await runTest(
    '05 - Other owner cannot read reservation',

    async () => {
      assert(
        firstReservation !== undefined,

        'Initial reservation was not created.',
      );

      const result =
        await apiRequest(
          `/reservations/${firstReservation.id}`,

          'GET',

          OTHER_OWNER_TOKEN,
        );

      assertStatus(
        result,

        404,

        'RESERVATION_NOT_FOUND',
      );
    },
  );

  await runTest(
    '06 - Other owner cannot cancel reservation',

    async () => {
      assert(
        firstReservation !== undefined,

        'Initial reservation was not created.',
      );

      const result =
        await apiRequest(
          `/reservations/${firstReservation.id}/cancel`,

          'PATCH',

          OTHER_OWNER_TOKEN,
        );

      assertStatus(
        result,

        404,

        'RESERVATION_NOT_FOUND',
      );
    },
  );

  await runTest(
    '07 - Identical reservation is rejected',

    async () => {
      const result =
        await submitReservation(
          first.id,

          startsAt,

          2,

          OTHER_OWNER_TOKEN,
        );

      assertStatus(
        result,

        409,

        'RESERVATION_CONFLICT',
      );
    },
  );

  await runTest(
    '08 - Partially overlapping reservation is rejected',

    async () => {
      const result =
        await submitReservation(
          first.id,

          addHours(startsAt, 1),

          2,

          OTHER_OWNER_TOKEN,
        );

      assertStatus(
        result,

        409,

        'RESERVATION_CONFLICT',
      );
    },
  );

  await runTest(
    '09 - Adjacent reservation is accepted',

    async () => {
      await createBooking(
        first.id,

        endsAt,

        2,

        OTHER_OWNER_TOKEN,
      );
    },
  );

  await runTest(
    '10 - Same period on another charger is accepted',

    async () => {
      await createBooking(
        second.id,

        startsAt,

        2,
      );
    },
  );

  await runTest(
    '11 - Reservation in the past is rejected',

    async () => {
      const result =
        await submitReservation(
          first.id,

          new Date(
            Date.now() - HOUR_MS,
          ).toISOString(),

          2,
        );

      assertStatus(
        result,

        400,

        'RESERVATION_IN_PAST',
      );
    },
  );

  await runTest(
    '12 - Reservation longer than six hours is rejected',

    async () => {
      const result =
        await submitReservation(
          first.id,

          startsAt,

          7,
        );

      assertStatus(
        result,

        400,

        'INVALID_RESERVATION_INPUT',
      );
    },
  );

  await runTest(
    '13 - Public calendar includes reserved period',

    async () => {
      const result =
        await apiRequest(
          `${calendarPath}?${calendarQuery}`,
        );

      assertStatus(result, 200);

      const data =
        availabilitySchema.parse(
          result.data,
        );

      assert(
        data.reservedSlots.some(
          (slot) =>
            slot.startsAt === startsAt &&
            slot.endsAt === endsAt,
        ),

        'Reserved period missing from calendar.',
      );
    },
  );

  await runTest(
    '14 - Owner reservation list is isolated',

    async () => {
      assert(
        firstReservation !== undefined,

        'Initial reservation was not created.',
      );

      const result =
        await apiRequest(
          '/reservations',

          'GET',

          OTHER_OWNER_TOKEN,
        );

      assertStatus(result, 200);

      const data =
        reservationListSchema.parse(
          result.data,
        );

      assert(
        !data.reservations.some(
          (reservation) =>
            reservation.id ===
              firstReservation?.id,
        ),

        'Another owner reservation was exposed.',
      );
    },
  );

  await runTest(
    '15 - Owner can cancel a future reservation',

    async () => {
      assert(
        firstReservation !== undefined,

        'Initial reservation was not created.',
      );

      const cancelled =
        await cancelBooking(
          firstReservation.id,
        );

      assert(
        cancelled.status === 'cancelled',

        'Reservation should be cancelled.',
      );
    },
  );

  await runTest(
    '16 - Repeated cancellation is rejected',

    async () => {
      assert(
        firstReservation !== undefined,

        'Initial reservation was not created.',
      );

      const result =
        await apiRequest(
          `/reservations/${firstReservation.id}/cancel`,

          'PATCH',

          OWNER_TOKEN,
        );

      assertStatus(
        result,

        409,

        'RESERVATION_ALREADY_CANCELLED',
      );
    },
  );

  await runTest(
    '17 - Cancelled period becomes available',

    async () => {
      const result =
        await apiRequest(
          `${calendarPath}?${calendarQuery}`,
        );

      assertStatus(result, 200);

      const data =
        availabilitySchema.parse(
          result.data,
        );

      assert(
        !data.reservedSlots.some(
          (slot) =>
            Date.parse(slot.startsAt) <
              Date.parse(endsAt) &&
            Date.parse(slot.endsAt) >
              Date.parse(startsAt),
        ),

        'Cancelled period remains blocked.',
      );
    },
  );

  await runTest(
    '18 - Cancelled period can be booked again',

    async () => {
      await createBooking(
        first.id,

        startsAt,

        2,

        OTHER_OWNER_TOKEN,
      );
    },
  );

  await runTest(
    '19 - Concurrent bookings cannot overlap',

    async () => {
      const concurrentStart =
        addHours(startsAt, 8);

      const results =
        await Promise.allSettled([
          submitReservation(
            first.id,

            concurrentStart,

            2,

            OWNER_TOKEN,
          ),

          submitReservation(
            first.id,

            concurrentStart,

            2,

            OTHER_OWNER_TOKEN,
          ),
        ]);

      const responses: ApiResult[] = [];

      for (const result of results) {
        assert(
          result.status === 'fulfilled',

          'Concurrent HTTP request failed.',
        );

        responses.push(
          result.value,
        );
      }

      const successful =
        responses.filter(
          (response) =>
            response.status === 201,
        );

      const conflicts =
        responses.filter(
          (response) =>
            response.status === 409 &&
            response.error?.code ===
              'RESERVATION_CONFLICT',
        );

      assert(
        successful.length === 1,

        'Exactly one concurrent booking must succeed.',
      );

      assert(
        conflicts.length === 1,

        'Exactly one concurrent booking must be rejected.',
      );
    },
  );

  await runTest(
    '20 - Reservation tokens are not exposed',

    async () => {
      const result =
        await apiRequest(
          '/reservations',

          'GET',

          OWNER_TOKEN,
        );

      assertStatus(result, 200);

      const serialized =
        JSON.stringify(result.data);

      assert(
        !serialized.includes(OWNER_TOKEN),

        'Raw owner token exposed.',
      );

      assert(
        !serialized.includes('ownerTokenHash'),

        'Owner token hash field exposed.',
      );
    },
  );
}

// ============================================
// EXECUTION
// ============================================

async function execute():
  Promise<void> {
  try {
    await main();
  } catch (error: unknown) {
    failed += 1;

    console.error(
      '[FATAL]',

      error instanceof Error
        ? error.message
        : 'Unknown error',
    );
  } finally {
    await cleanup();

    console.log(
      '\n============================================',
    );

    console.log(
      `Passed: ${passed}`,
    );

    console.log(
      `Failed: ${failed}`,
    );

    console.log(
      '============================================',
    );

    if (failed > 0) {
      process.exitCode = 1;
    }
  }
}

void execute();
