
import { DateTime } from 'luxon';
import { z } from 'zod';

import { env } from '../config/env.js';

import {
  ENERGY_INTERVAL_MINUTES,
} from '../types/energy.types.js';

import type {
  EnergyDateRange,
  GenerationInterval,
} from '../types/energy.types.js';

const INTERVAL_MS = ENERGY_INTERVAL_MINUTES * 60 * 1000;

// Carbon Intensity API uses minute-precision UTC timestamps.
// Normalise them before applying strict ISO validation.
const carbonTimestampSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') {
      return value;
    }

    return value.replace(
      /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(Z|[+-]\d{2}:\d{2})$/,
      '$1:00$2',
    );
  },
  z.iso.datetime({ offset: true }),
);

const generationMixEntrySchema = z.object({
  fuel: z.string().trim().min(1),
  perc: z.number().finite().min(0).max(100),
});

const generationIntervalSchema = z.object({
  from: carbonTimestampSchema,
  to: carbonTimestampSchema,
  generationmix: z.array(generationMixEntrySchema).min(1),
});

const carbonResponseSchema = z.object({
  data: z.array(z.unknown()),
});

export type CarbonApiErrorCode =
  | 'INVALID_DATE_RANGE'
  | 'CARBON_API_TIMEOUT'
  | 'CARBON_API_UNAVAILABLE'
  | 'CARBON_API_HTTP_ERROR'
  | 'CARBON_API_INVALID_RESPONSE';

export class CarbonApiError extends Error {
  constructor(
    public readonly code: CarbonApiErrorCode,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);

    this.name = 'CarbonApiError';
  }
}

function parseDate(value: string): DateTime {
  return DateTime.fromISO(value, {
    zone: 'utc',
    setZone: true,
  }).toUTC();
}

function formatApiDate(value: DateTime): string {
  return value.toUTC().toFormat("yyyy-MM-dd'T'HH:mm'Z'");
}

function validateDateRange(range: EnergyDateRange): {
  from: DateTime;
  to: DateTime;
} {
  const from = parseDate(range.from);
  const to = parseDate(range.to);

  if (
    !from.isValid ||
    !to.isValid ||
    from.toMillis() >= to.toMillis()
  ) {
    throw new CarbonApiError(
      'INVALID_DATE_RANGE',
      'The supplied energy date range is invalid.',
      400,
    );
  }

  if (
    from.toMillis() % INTERVAL_MS !== 0 ||
    to.toMillis() % INTERVAL_MS !== 0
  ) {
    throw new CarbonApiError(
      'INVALID_DATE_RANGE',
      'Energy date ranges must align with 30-minute intervals.',
      400,
    );
  }

  return { from, to };
}

function normaliseIntervals(
  rawIntervals: unknown[],
  rangeFrom: number,
  rangeTo: number,
): GenerationInterval[] {
  const intervals = new Map<number, GenerationInterval>();

  let rejectedIntervals = 0;

  for (const rawInterval of rawIntervals) {
    const result =
      generationIntervalSchema.safeParse(rawInterval);

    if (!result.success) {
      rejectedIntervals += 1;
      continue;
    }

    const interval = result.data;

    const from = parseDate(interval.from);
    const to = parseDate(interval.to);

    if (!from.isValid || !to.isValid) {
      rejectedIntervals += 1;
      continue;
    }

    const fromMs = from.toMillis();
    const toMs = to.toMillis();

    // The upstream API can include boundary intervals
    // outside the requested analysis range.
    if (
      fromMs < rangeFrom ||
      toMs > rangeTo
    ) {
      continue;
    }

    if (
      toMs - fromMs !== INTERVAL_MS ||
      fromMs % INTERVAL_MS !== 0
    ) {
      rejectedIntervals += 1;
      continue;
    }

    const generationmix = interval.generationmix.map(
      (entry) => ({
        fuel: entry.fuel.toLowerCase(),
        perc: entry.perc,
      }),
    );

    const uniqueSources = new Set(
      generationmix.map((entry) => entry.fuel),
    );

    if (uniqueSources.size !== generationmix.length) {
      rejectedIntervals += 1;
      continue;
    }

    const totalPercentage = generationmix.reduce(
      (total, entry) => total + entry.perc,
      0,
    );

    // Allow minor rounding differences in upstream data.
    if (Math.abs(totalPercentage - 100) > 2) {
      rejectedIntervals += 1;
      continue;
    }

    if (intervals.has(fromMs)) {
      continue;
    }

    intervals.set(fromMs, {
      from: new Date(fromMs).toISOString(),
      to: new Date(toMs).toISOString(),
      generationmix,
    });
  }

  if (
    intervals.size === 0 &&
    rejectedIntervals > 0
  ) {
    throw new CarbonApiError(
      'CARBON_API_INVALID_RESPONSE',
      'The energy data provider returned no valid intervals.',
      502,
    );
  }

  if (env.NODE_ENV === 'development') {
    console.log(
      `[Carbon API] Received: ${rawIntervals.length}, ` +
      `accepted: ${intervals.size}, ` +
      `invalid: ${rejectedIntervals}`,
    );
  }

  return [...intervals.values()].sort(
    (first, second) =>
      Date.parse(first.from) - Date.parse(second.from),
  );
}

export async function fetchGenerationMix(
  range: EnergyDateRange,
): Promise<GenerationInterval[]> {
  const { from, to } = validateDateRange(range);

  const baseUrl = env.CARBON_INTENSITY_API_URL.replace(
    /\/+$/,
    '',
  );

  const url =
    `${baseUrl}/generation/` +
    `${formatApiDate(from)}/${formatApiDate(to)}`;

  const signal = AbortSignal.timeout(
    env.API_REQUEST_TIMEOUT_MS,
  );

  let response: globalThis.Response;

  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal,
    });
  } catch {
    if (signal.aborted) {
      throw new CarbonApiError(
        'CARBON_API_TIMEOUT',
        'The energy data provider did not respond in time.',
        504,
      );
    }

    throw new CarbonApiError(
      'CARBON_API_UNAVAILABLE',
      'The energy data provider is currently unavailable.',
      503,
    );
  }

  if (response.status === 204) {
    return [];
  }

  if (!response.ok) {
    throw new CarbonApiError(
      'CARBON_API_HTTP_ERROR',
      `The energy data provider returned HTTP ${response.status}.`,
      502,
    );
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    if (signal.aborted) {
      throw new CarbonApiError(
        'CARBON_API_TIMEOUT',
        'The energy data provider did not respond in time.',
        504,
      );
    }

    throw new CarbonApiError(
      'CARBON_API_INVALID_RESPONSE',
      'The energy data provider returned invalid JSON.',
      502,
    );
  }

  const result = carbonResponseSchema.safeParse(payload);

  if (!result.success) {
    throw new CarbonApiError(
      'CARBON_API_INVALID_RESPONSE',
      'The energy data provider returned an unexpected response.',
      502,
    );
  }

  return normaliseIntervals(
    result.data.data,
    from.toMillis(),
    to.toMillis(),
  );
}
