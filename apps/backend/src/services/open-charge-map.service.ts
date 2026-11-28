
import { z } from 'zod';

import { env } from '../config/env.js';

import {
  CHARGER_DATA_SOURCE,
  CHARGER_COUNTRY_CODE,
  CHARGER_IMPORT_LIMIT,
} from '../types/charger.types.js';

import type {
  ChargerConnectorInput,
  ChargerImportInput,
  ChargerImportOptions,
} from '../types/charger.types.js';

const MAX_IMPORT_LIMIT = 500;

const optionalText = z.string().nullish();

const referenceSchema = z.object({
  Title: optionalText,
});

const connectorSchema = z.object({
  ConnectionTypeID: z.number().int().nullish(),

  ConnectionType: referenceSchema.nullish(),

  PowerKW: z.number().finite().nullish(),

  Quantity: z.number().int().nullish(),

  CurrentType: referenceSchema.nullish(),
});

const addressSchema = z.object({
  Title: optionalText,

  AddressLine1: optionalText,

  AddressLine2: optionalText,

  Town: optionalText,

  StateOrProvince: optionalText,

  Postcode: optionalText,

  Latitude: z.number().finite().min(-90).max(90),

  Longitude: z.number().finite().min(-180).max(180),

  Country: z.object({
    ISOCode: optionalText,
  }).nullish(),
});

const dataProviderSchema = z.object({
  ID: z.number().int().nullish(),
  Title: optionalText,
  WebsiteURL: optionalText,
  License: optionalText,
  IsOpenDataLicensed: z.boolean().nullish(),
});

const chargerSchema = z.object({
  ID: z.number().int().positive().max(2147483647),

  AddressInfo: addressSchema,

  OperatorInfo: referenceSchema.nullish(),

  UsageType: referenceSchema.nullish(),

  UsageCost: optionalText,

  NumberOfPoints: z.number().int().nullish(),

  DataProvider: dataProviderSchema.nullish(),

  DataProviderID: z.number().int().nullish(),

  Connections: z.array(z.unknown()).nullish(),
});

const importOptionsSchema = z.object({
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .default(CHARGER_COUNTRY_CODE),

  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_IMPORT_LIMIT)
    .default(CHARGER_IMPORT_LIMIT),

  latitude: z
    .number()
    .finite()
    .min(-90)
    .max(90)
    .optional(),

  longitude: z
    .number()
    .finite()
    .min(-180)
    .max(180)
    .optional(),

  radiusKm: z
    .number()
    .finite()
    .positive()
    .max(500)
    .optional(),
}).refine(
  (options) =>
    (options.latitude === undefined) ===
    (options.longitude === undefined),
  {
    message:
      'Latitude and longitude must be supplied together.',
  },
).refine(
  (options) =>
    options.radiusKm === undefined ||
    (
      options.latitude !== undefined &&
      options.longitude !== undefined
    ),
  {
    message:
      'A search radius requires geographic coordinates.',
  },
);

type ValidatedImportOptions =
  z.infer<typeof importOptionsSchema>;

type RawCharger = z.infer<typeof chargerSchema>;

export type OpenChargeMapErrorCode =
  | 'OCM_API_KEY_MISSING'
  | 'OCM_INVALID_OPTIONS'
  | 'OCM_API_TIMEOUT'
  | 'OCM_API_UNAVAILABLE'
  | 'OCM_API_HTTP_ERROR'
  | 'OCM_API_INVALID_RESPONSE';

export class OpenChargeMapError extends Error {
  constructor(
    public readonly code: OpenChargeMapErrorCode,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);

    this.name = 'OpenChargeMapError';
  }
}

export interface ChargerAttribution {
  externalId: number;
  providerId: number | null;
  providerName: string | null;
  providerWebsite: string | null;
  license: string | null;
  sourceUrl: string;
}

export interface OpenChargeMapResult {
  countryCode: string;

  chargers: ChargerImportInput[];

  attribution: ChargerAttribution[];

  received: number;
  accepted: number;
  skipped: number;

  fetchedAt: string;
}

function cleanText(
  value: string | null | undefined,
): string | null {
  const cleaned = value?.trim();

  return cleaned || null;
}

function positiveIntegerOrNull(
  value: number | null | undefined,
): number | null {
  return (
    value !== undefined &&
    value !== null &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= 2147483647
  )
    ? value
    : null;
}

function validPowerOrNull(
  value: number | null | undefined,
): number | null {
  if (
    value === undefined ||
    value === null ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 999999.99
  ) {
    return null;
  }

  const rounded = Math.round(value * 100) / 100;

  return rounded > 0 ? rounded : null;
}

function normaliseConnectors(
  rawConnectors: unknown[],
): ChargerConnectorInput[] {
  const connectors: ChargerConnectorInput[] = [];

  for (const rawConnector of rawConnectors) {
    const result = connectorSchema.safeParse(
      rawConnector,
    );

    if (!result.success) {
      continue;
    }

    const connector = result.data;

    const connectorType =
      cleanText(connector.ConnectionType?.Title);

    if (!connectorType) {
      continue;
    }

    connectors.push({
      connectorType,

      powerKw: validPowerOrNull(
        connector.PowerKW,
      ),

      quantity: positiveIntegerOrNull(
        connector.Quantity,
      ),

      currentType: cleanText(
        connector.CurrentType?.Title,
      ),
    });
  }

  return connectors;
}

function normaliseCharger(
  raw: RawCharger,
  countryCode: string,
): ChargerImportInput | null {
  const address = raw.AddressInfo;

  const actualCountryCode =
    cleanText(address.Country?.ISOCode)
      ?.toUpperCase() ?? countryCode;

  if (actualCountryCode !== countryCode) {
    return null;
  }

  const name =
    cleanText(address.Title) ??
    cleanText(address.AddressLine1) ??
    `OCM-${raw.ID}`;

  const addressParts = [
    cleanText(address.AddressLine1),
    cleanText(address.AddressLine2),
  ].filter(
    (value): value is string => value !== null,
  );

  return {
    externalId: raw.ID,

    name,

    operator: cleanText(
      raw.OperatorInfo?.Title,
    ),

    address:
      addressParts.length > 0
        ? addressParts.join(', ')
        : null,

    city: cleanText(address.Town),

    postcode: cleanText(address.Postcode),

    countryCode: actualCountryCode,

    latitude: address.Latitude,

    longitude: address.Longitude,

    numberOfPoints: positiveIntegerOrNull(
      raw.NumberOfPoints,
    ),

    usageType: cleanText(
      raw.UsageType?.Title,
    ),

    usageCost: cleanText(raw.UsageCost),

    source: CHARGER_DATA_SOURCE,

    connectors: normaliseConnectors(
      raw.Connections ?? [],
    ),
  };
}

function createAttribution(
  raw: RawCharger,
): ChargerAttribution {
  return {
    externalId: raw.ID,

    providerId:
      raw.DataProvider?.ID ??
      raw.DataProviderID ??
      null,

    providerName: cleanText(
      raw.DataProvider?.Title,
    ),

    providerWebsite: cleanText(
      raw.DataProvider?.WebsiteURL,
    ),

    license: cleanText(
      raw.DataProvider?.License,
    ),

    sourceUrl:
      `https://openchargemap.org/site/poi/details/${raw.ID}`,
  };
}

function createRequestUrl(
  options: ValidatedImportOptions,
): URL {
  const baseUrl = env.OPEN_CHARGE_MAP_API_URL
    .replace(/\/+$/, '');

  const url = new URL(`${baseUrl}/poi/`);

  url.searchParams.set('output', 'json');

  url.searchParams.set(
    'countrycode',
    options.countryCode,
  );

  url.searchParams.set(
    'maxresults',
    String(options.limit),
  );

  url.searchParams.set('compact', 'false');

  url.searchParams.set('verbose', 'true');

  url.searchParams.set('opendata', 'true');

  url.searchParams.set('includecomments', 'false');

  url.searchParams.set('client', 'GreenChargeUK');

  url.searchParams.set('distanceunit', 'km');

  if (
    options.latitude !== undefined &&
    options.longitude !== undefined
  ) {
    url.searchParams.set(
      'latitude',
      String(options.latitude),
    );

    url.searchParams.set(
      'longitude',
      String(options.longitude),
    );

    if (options.radiusKm !== undefined) {
      url.searchParams.set(
        'distance',
        String(options.radiusKm),
      );
    }
  }

  return url;
}

export async function fetchOpenChargeMapChargers(
  options: ChargerImportOptions = {},
): Promise<OpenChargeMapResult> {
  const validation =
    importOptionsSchema.safeParse(options);

  if (!validation.success) {
    throw new OpenChargeMapError(
      'OCM_INVALID_OPTIONS',
      'The supplied charger import options are invalid.',
      400,
    );
  }

  if (!env.OPEN_CHARGE_MAP_API_KEY) {
    throw new OpenChargeMapError(
      'OCM_API_KEY_MISSING',
      'Open Charge Map API key is not configured.',
      503,
    );
  }

  const validatedOptions = validation.data;

  const url = createRequestUrl(validatedOptions);

  const signal = AbortSignal.timeout(
    env.API_REQUEST_TIMEOUT_MS,
  );

  let response: Response;

  try {
    response = await fetch(url, {
      method: 'GET',

      headers: {
        Accept: 'application/json',

        'X-API-Key':
          env.OPEN_CHARGE_MAP_API_KEY,
      },

      redirect: 'error',

      signal,
    });
  } catch {
    if (signal.aborted) {
      throw new OpenChargeMapError(
        'OCM_API_TIMEOUT',
        'The charger data provider did not respond in time.',
        504,
      );
    }

    throw new OpenChargeMapError(
      'OCM_API_UNAVAILABLE',
      'The charger data provider is currently unavailable.',
      503,
    );
  }

  if (!response.ok) {
    throw new OpenChargeMapError(
      'OCM_API_HTTP_ERROR',
      `The charger data provider returned HTTP ${response.status}.`,
      502,
    );
  }

  let payload: unknown = [];

  if (response.status !== 204) {
    try {
      payload = await response.json();
    } catch {
      if (signal.aborted) {
        throw new OpenChargeMapError(
          'OCM_API_TIMEOUT',
          'The charger data provider did not respond in time.',
          504,
        );
      }

      throw new OpenChargeMapError(
        'OCM_API_INVALID_RESPONSE',
        'The charger data provider returned invalid JSON.',
        502,
      );
    }
  }

  const result = z.array(z.unknown()).safeParse(
    payload,
  );

  if (!result.success) {
    throw new OpenChargeMapError(
      'OCM_API_INVALID_RESPONSE',
      'The charger data provider returned an unexpected response.',
      502,
    );
  }

  const chargers: ChargerImportInput[] = [];

  const attribution: ChargerAttribution[] = [];

  const externalIds = new Set<number>();

  for (const rawCharger of result.data) {
    const parsed = chargerSchema.safeParse(
      rawCharger,
    );

    if (!parsed.success) {
      continue;
    }

    if (
      parsed.data.DataProvider
        ?.IsOpenDataLicensed === false
    ) {
      continue;
    }

    const charger = normaliseCharger(
      parsed.data,
      validatedOptions.countryCode,
    );

    if (
      !charger ||
      externalIds.has(charger.externalId)
    ) {
      continue;
    }

    externalIds.add(charger.externalId);

    chargers.push(charger);

    attribution.push(
      createAttribution(parsed.data),
    );
  }

  const received = result.data.length;

  const accepted = chargers.length;

  const skipped = received - accepted;

  if (received > 0 && accepted === 0) {
    throw new OpenChargeMapError(
      'OCM_API_INVALID_RESPONSE',
      'The charger data provider returned no usable charging stations.',
      502,
    );
  }

  if (env.NODE_ENV === 'development') {
    console.log(
      `[Open Charge Map] Country: ${validatedOptions.countryCode}, ` +
      `received: ${received}, ` +
      `accepted: ${accepted}, ` +
      `skipped: ${skipped}`,
    );
  }

  return {
    countryCode: validatedOptions.countryCode,

    chargers,

    attribution,

    received,

    accepted,

    skipped,

    fetchedAt: new Date().toISOString(),
  };
}
