
import { z } from 'zod';

import {
  searchChargers,
  findChargerById,
  getConnectorOptions,
  getOperatorOptions,
  getAccessOptions,
  findRoutingCandidates,
  countChargers,
} from '../repositories/charger.repository.js';

import {
  CHARGER_COUNTRY_CODE,
  CHARGER_SORT_FIELDS,
  CHARGER_SORT_DIRECTIONS,
} from '../types/charger.types.js';

import {
  CHARGER_ACCESS_CATEGORIES,
} from './charger-access.service.js';

import type {
  ChargerDetails,
  ChargerRepositorySearchResult,
  ChargerConnectorOption,
  ChargerOperatorOption,
  ChargerAccessOption,
  ChargerSearchItem,
} from '../repositories/charger.repository.js';

const DEFAULT_PAGE_LIMIT = 20;

const MAX_PAGE_LIMIT = 100;

const DEFAULT_ROUTING_LIMIT = 20;

const MAX_ROUTING_LIMIT = 50;

const DEFAULT_ROUTING_RADIUS_KM = 50;

const MAX_RADIUS_KM = 500;

const MAX_OPERATOR_FILTERS = 200;

// ============================================
// SHARED VALIDATION SCHEMAS
// ============================================

const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/)
  .default(CHARGER_COUNTRY_CODE);

const latitudeSchema = z
  .number()
  .finite()
  .min(-90)
  .max(90);

const longitudeSchema = z
  .number()
  .finite()
  .min(-180)
  .max(180);

const radiusSchema = z
  .number()
  .finite()
  .positive()
  .max(MAX_RADIUS_KM);

const filterTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(150);

const optionalFilterSchema =
  filterTextSchema.optional();

const powerSchema = z
  .number()
  .finite()
  .positive()
  .max(10000)
  .optional();

const operatorsSchema = z
  .array(filterTextSchema)
  .max(MAX_OPERATOR_FILTERS)
  .transform((operators) => {
    const uniqueOperators =
      new Map<string, string>();

    for (const operator of operators) {
      const key = operator.toLowerCase();

      if (!uniqueOperators.has(key)) {
        uniqueOperators.set(
          key,
          operator,
        );
      }
    }

    return [...uniqueOperators.values()];
  })
  .optional();

const accessCategoriesSchema = z
  .array(
    z.enum(CHARGER_ACCESS_CATEGORIES),
  )
  .max(CHARGER_ACCESS_CATEGORIES.length)
  .transform(
    (categories) => [...new Set(categories)],
  )
  .optional();

const sortFieldSchema = z
  .enum(CHARGER_SORT_FIELDS)
  .optional();

const sortDirectionSchema = z
  .enum(CHARGER_SORT_DIRECTIONS)
  .optional();

const sharedFilterFields = {
  countryCode: countryCodeSchema,

  operator: optionalFilterSchema,

  operators: operatorsSchema,

  accessCategories: accessCategoriesSchema,

  connectorType: optionalFilterSchema,

  minPowerKw: powerSchema,
};

// ============================================
// CHARGER SEARCH VALIDATION
// ============================================

export const chargerSearchSchema = z
  .object({
    ...sharedFilterFields,

    search: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional(),

    city: optionalFilterSchema,

    latitude: latitudeSchema.optional(),

    longitude: longitudeSchema.optional(),

    radiusKm: radiusSchema.optional(),

    sortBy: sortFieldSchema,

    sortDirection: sortDirectionSchema,

    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_PAGE_LIMIT)
      .default(DEFAULT_PAGE_LIMIT),

    offset: z
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .default(0),
  })
  .strict()
  .refine(
    (query) =>
      (query.latitude === undefined) ===
      (query.longitude === undefined),
    {
      message:
        'Latitude and longitude must be supplied together.',
    },
  )
  .refine(
    (query) =>
      query.radiusKm === undefined ||
      (
        query.latitude !== undefined &&
        query.longitude !== undefined
      ),
    {
      message:
        'A search radius requires geographic coordinates.',
    },
  )
  .refine(
    (query) =>
      query.sortBy !== 'distance' ||
      (
        query.latitude !== undefined &&
        query.longitude !== undefined
      ),
    {
      path: ['sortBy'],

      message:
        'Distance sorting requires geographic coordinates.',
    },
  )
  .refine(
    (query) =>
      query.operator === undefined ||
      query.operators === undefined,
    {
      path: ['operators'],

      message:
        'Use either operator or operators, not both.',
    },
  );

// ============================================
// ROUTING CANDIDATE VALIDATION
// ============================================

export const routingCandidateSchema = z
  .object({
    ...sharedFilterFields,

    latitude: latitudeSchema,

    longitude: longitudeSchema,

    radiusKm: radiusSchema.default(
      DEFAULT_ROUTING_RADIUS_KM,
    ),

    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_ROUTING_LIMIT)
      .default(DEFAULT_ROUTING_LIMIT),
  })
  .strict()
  .refine(
    (query) =>
      query.operator === undefined ||
      query.operators === undefined,
    {
      path: ['operators'],

      message:
        'Use either operator or operators, not both.',
    },
  );

const chargerIdSchema = z.uuid();

// ============================================
// SERVICE ERRORS
// ============================================

export type ChargerServiceErrorCode =
  | 'INVALID_CHARGER_QUERY'
  | 'INVALID_CHARGER_ID'
  | 'INVALID_COUNTRY_CODE'
  | 'INVALID_ROUTING_QUERY'
  | 'CHARGER_NOT_FOUND'
  | 'CHARGER_DATABASE_ERROR';

export interface ChargerValidationIssue {
  field: string;

  message: string;
}

export class ChargerServiceError extends Error {
  constructor(
    public readonly code: ChargerServiceErrorCode,

    message: string,

    public readonly statusCode: number,

    public readonly details:
      ChargerValidationIssue[] = [],
  ) {
    super(message);

    this.name = 'ChargerServiceError';
  }
}

// ============================================
// SERVICE RESPONSE TYPES
// ============================================

export interface ChargerFilterOptions {
  countryCode: string;

  stationCount: number;

  connectorTypes: ChargerConnectorOption[];

  operators: ChargerOperatorOption[];

  accessCategories: ChargerAccessOption[];
}

export interface ChargerRoutingCandidates {
  countryCode: string;

  origin: {
    latitude: number;

    longitude: number;
  };

  radiusKm: number;

  candidateLimit: number;

  candidateCount: number;

  distanceType: 'straight_line';

  chargers: ChargerSearchItem[];
}

// ============================================
// ERROR HANDLING
// ============================================

function mapValidationIssues(
  error: z.ZodError,
): ChargerValidationIssue[] {
  return error.issues.map((issue) => ({
    field:
      issue.path.map(String).join('.') ||
      'query',

    message: issue.message,
  }));
}

function handleDatabaseError(
  error: unknown,
): never {
  if (error instanceof ChargerServiceError) {
    throw error;
  }

  console.error(
    '[Charger Service] Database operation failed:',

    error instanceof Error
      ? error.message
      : 'Unknown database error',
  );

  throw new ChargerServiceError(
    'CHARGER_DATABASE_ERROR',

    'Charging station data is currently unavailable.',

    503,
  );
}

// ============================================
// SEARCH AND FILTER CHARGERS
// ============================================

export async function getChargers(
  input: unknown = {},
): Promise<ChargerRepositorySearchResult> {
  const validation =
    chargerSearchSchema.safeParse(input);

  if (!validation.success) {
    throw new ChargerServiceError(
      'INVALID_CHARGER_QUERY',

      'Invalid charging station search parameters.',

      400,

      mapValidationIssues(validation.error),
    );
  }

  try {
    return await searchChargers(
      validation.data,
    );
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}

// ============================================
// INDIVIDUAL CHARGER
// ============================================

export async function getChargerById(
  input: unknown,
): Promise<ChargerDetails> {
  const validation =
    chargerIdSchema.safeParse(input);

  if (!validation.success) {
    throw new ChargerServiceError(
      'INVALID_CHARGER_ID',

      'Invalid charging station identifier.',

      400,

      mapValidationIssues(validation.error),
    );
  }

  try {
    const charger = await findChargerById(
      validation.data,
    );

    if (!charger) {
      throw new ChargerServiceError(
        'CHARGER_NOT_FOUND',

        'The requested charging station was not found.',

        404,
      );
    }

    return charger;
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}

// ============================================
// DYNAMIC FILTER OPTIONS
// ============================================

export async function getChargerFilters(
  input: unknown = CHARGER_COUNTRY_CODE,
): Promise<ChargerFilterOptions> {
  const validation =
    countryCodeSchema.safeParse(input);

  if (!validation.success) {
    throw new ChargerServiceError(
      'INVALID_COUNTRY_CODE',

      'Invalid country code.',

      400,

      mapValidationIssues(validation.error),
    );
  }

  const countryCode = validation.data;

  try {
    const [
      stationCount,
      connectorTypes,
      operators,
      accessOptions,
    ] = await Promise.all([
      countChargers(countryCode),

      getConnectorOptions(countryCode),

      getOperatorOptions(countryCode),

      getAccessOptions(countryCode),
    ]);

    const categoryCounts = new Map(
      accessOptions.map(
        (option) => [
          option.category,
          option.stationCount,
        ],
      ),
    );

    const accessCategories:
      ChargerAccessOption[] =
        CHARGER_ACCESS_CATEGORIES.map(
          (category) => ({
            category,

            stationCount:
              categoryCounts.get(category) ?? 0,
          }),
        );

    return {
      countryCode,

      stationCount,

      connectorTypes,

      operators,

      accessCategories,
    };
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}

// ============================================
// ROUTING CANDIDATES
// ============================================

export async function getRoutingCandidates(
  input: unknown,
): Promise<ChargerRoutingCandidates> {
  const validation =
    routingCandidateSchema.safeParse(input);

  if (!validation.success) {
    throw new ChargerServiceError(
      'INVALID_ROUTING_QUERY',

      'Invalid routing candidate parameters.',

      400,

      mapValidationIssues(validation.error),
    );
  }

  const query = validation.data;

  try {
    const chargers =
      await findRoutingCandidates(query);

    return {
      countryCode: query.countryCode,

      origin: {
        latitude: query.latitude,

        longitude: query.longitude,
      },

      radiusKm: query.radiusKm,

      candidateLimit: query.limit,

      candidateCount: chargers.length,

      distanceType: 'straight_line',

      chargers,
    };
  } catch (error: unknown) {
    return handleDatabaseError(error);
  }
}
