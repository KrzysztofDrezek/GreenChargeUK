
import type { PoolClient } from 'pg';

import { getPool } from '../database/pool.js';

import {
  CHARGER_COUNTRY_CODE,
  CHARGER_DATA_SOURCE,
  CHARGER_SORT_FIELDS,
  CHARGER_SORT_DIRECTIONS,
} from '../types/charger.types.js';

import type {
  Charger,
  ChargerConnector,
  ChargerImportInput,
  ChargerSearchQuery,
  ChargerWithDistance,
  ChargerFilters,
} from '../types/charger.types.js';

import {
  classifyChargerAccess,
  isValidAccessCategory,
} from '../services/charger-access.service.js';

import type {
  ChargerAccessClassification,
} from '../services/charger-access.service.js';

import type {
  ChargerAttribution,
} from '../services/open-charge-map.service.js';

import type {
  ValidatedCharger,
} from '../services/charger-quality.service.js';

const EARTH_RADIUS_KM = 6371.0088;

const DEFAULT_PAGE_LIMIT = 20;

const MAX_PAGE_LIMIT = 100;

const MAX_ROUTING_CANDIDATES = 50;

const MAX_OPERATOR_FILTERS = 200;

interface ChargerIdRow {
  id: string;
}

interface ChargerCountRow {
  count: string;
}

interface ChargerSaveResult {
  id: string;
  inserted: boolean;
  connectorsImported: number;
}

interface ConnectorRow {
  id: string;
  charger_id: string;
  connector_type: string;
  power_kw: number | null;
  quantity: number | null;
  current_type: string | null;
}

interface ChargerRow {
  id: string;
  external_id: number;
  name: string;
  operator: string | null;
  address: string | null;
  city: string | null;
  postcode: string | null;
  country_code: string;
  latitude: number;
  longitude: number;
  number_of_points: number | null;
  usage_type: string | null;
  usage_cost: string | null;
  source: string;
  provider_id: number | null;
  provider_name: string | null;
  provider_website: string | null;
  data_license: string | null;
  source_url: string | null;
  last_synced_at: Date;
  created_at: Date;
  distance_km: number | null;
  connectors: ConnectorRow[];
}

export interface ChargerBatchSaveResult {
  inserted: number;
  updated: number;
  connectorsImported: number;
}

export interface ChargerDatabaseSummary {
  chargers: number;
  connectors: number;
  reservations: number;
}

export type ChargerRepositorySearchQuery =
  ChargerSearchQuery;

export interface ChargerDetails extends Charger {
  access?: ChargerAccessClassification;

  attribution: {
    providerId: number | null;
    providerName: string | null;
    providerWebsite: string | null;
    license: string | null;
    sourceUrl: string | null;
  };
}

export interface ChargerSearchItem
  extends ChargerWithDistance {
  access?: ChargerAccessClassification;

  attribution: ChargerDetails['attribution'];
}

export interface ChargerRepositorySearchResult {
  chargers: ChargerSearchItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ChargerConnectorOption {
  connectorType: string;
  stationCount: number;
  maximumPowerKw: number | null;
}

export interface ChargerOperatorOption {
  operator: string;
  stationCount: number;
}

export interface RoutingCandidateQuery
  extends ChargerFilters {
  latitude: number;
  longitude: number;

  radiusKm?: number;
  limit?: number;
}

// ============================================
// DATABASE WRITE OPERATIONS
// ============================================

async function saveCharger(
  client: PoolClient,
  charger: ChargerImportInput,
  attribution: ChargerAttribution,
): Promise<ChargerSaveResult> {
  const values = [
    charger.externalId,
    charger.name,
    charger.operator,
    charger.address,
    charger.city,
    charger.postcode,
    charger.countryCode,
    charger.latitude,
    charger.longitude,
    charger.numberOfPoints,
    charger.usageType,
    charger.usageCost,
    charger.source,
    attribution.providerId,
    attribution.providerName,
    attribution.providerWebsite,
    attribution.license,
    attribution.sourceUrl,
  ];

  const insertResult =
    await client.query<ChargerIdRow>(
      `
      INSERT INTO public.chargers (
        external_id,
        name,
        operator,
        address,
        city,
        postcode,
        country_code,
        latitude,
        longitude,
        number_of_points,
        usage_type,
        usage_cost,
        source,
        provider_id,
        provider_name,
        provider_website,
        data_license,
        source_url,
        last_synced_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12,
        $13, $14, $15, $16, $17, $18,
        NOW()
      )
      ON CONFLICT (external_id)
      DO NOTHING
      RETURNING id
      `,
      values,
    );

  const inserted = insertResult.rows.length > 0;

  let chargerId = insertResult.rows[0]?.id;

  if (!inserted) {
    const updateResult =
      await client.query<ChargerIdRow>(
        `
        UPDATE public.chargers
        SET
          name = $2,
          operator = $3,
          address = $4,
          city = $5,
          postcode = $6,
          country_code = $7,
          latitude = $8,
          longitude = $9,
          number_of_points = $10,
          usage_type = $11,
          usage_cost = $12,
          source = $13,
          provider_id = $14,
          provider_name = $15,
          provider_website = $16,
          data_license = $17,
          source_url = $18,
          last_synced_at = NOW()
        WHERE external_id = $1
        RETURNING id
        `,
        values,
      );

    chargerId = updateResult.rows[0]?.id;
  }

  if (!chargerId) {
    throw new Error(
      `Unable to save charger ${charger.externalId}.`,
    );
  }

  // Preserve existing connectors when the source
  // returns no connector information.

  if (charger.connectors.length > 0) {
    await client.query(
      `
      DELETE FROM public.charger_connectors
      WHERE charger_id = $1
      `,
      [chargerId],
    );
  }

  let connectorsImported = 0;

  for (const connector of charger.connectors) {
    await client.query(
      `
      INSERT INTO public.charger_connectors (
        charger_id,
        connector_type,
        power_kw,
        quantity,
        current_type
      )
      VALUES ($1, $2, $3, $4, $5)
      `,
      [
        chargerId,
        connector.connectorType,
        connector.powerKw,
        connector.quantity,
        connector.currentType,
      ],
    );

    connectorsImported += 1;
  }

  return {
    id: chargerId,
    inserted,
    connectorsImported,
  };
}

export async function saveChargerBatch(
  chargers: ValidatedCharger[],
): Promise<ChargerBatchSaveResult> {
  const result: ChargerBatchSaveResult = {
    inserted: 0,
    updated: 0,
    connectorsImported: 0,
  };

  if (chargers.length === 0) {
    return result;
  }

  const orderedChargers = [...chargers].sort(
    (first, second) =>
      first.charger.externalId -
      second.charger.externalId,
  );

  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    for (const entry of orderedChargers) {
      if (
        entry.charger.externalId !==
        entry.attribution.externalId
      ) {
        throw new Error(
          'Charger attribution does not match the station ID.',
        );
      }

      const saved = await saveCharger(
        client,
        entry.charger,
        entry.attribution,
      );

      if (saved.inserted) {
        result.inserted += 1;
      } else {
        result.updated += 1;
      }

      result.connectorsImported +=
        saved.connectorsImported;
    }

    await client.query('COMMIT');

    return result;
  } catch (error: unknown) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError: unknown) {
      console.error(
        '[Charger Repository] Rollback failed:',
        rollbackError instanceof Error
          ? rollbackError.message
          : 'Unknown rollback error',
      );
    }

    throw error;
  } finally {
    client.release();
  }
}

// ============================================
// DATABASE STATISTICS
// ============================================

export async function countChargers(
  countryCode?: string,
): Promise<number> {
  const pool = getPool();

  if (countryCode !== undefined) {
    const result =
      await pool.query<ChargerCountRow>(
        `
        SELECT COUNT(*) AS count
        FROM public.chargers
        WHERE country_code = $1
        `,
        [countryCode.trim().toUpperCase()],
      );

    return Number(
      result.rows[0]?.count ?? 0,
    );
  }

  const result =
    await pool.query<ChargerCountRow>(
      `
      SELECT COUNT(*) AS count
      FROM public.chargers
      `,
    );

  return Number(
    result.rows[0]?.count ?? 0,
  );
}

export async function getChargerDatabaseSummary():
  Promise<ChargerDatabaseSummary> {
  const result = await getPool().query<{
    chargers: string;
    connectors: string;
    reservations: string;
  }>(
    `
    SELECT
      (
        SELECT COUNT(*)
        FROM public.chargers
      ) AS chargers,
      (
        SELECT COUNT(*)
        FROM public.charger_connectors
      ) AS connectors,
      (
        SELECT COUNT(*)
        FROM public.reservations
      ) AS reservations
    `,
  );

  const summary = result.rows[0];

  return {
    chargers: Number(
      summary?.chargers ?? 0,
    ),

    connectors: Number(
      summary?.connectors ?? 0,
    ),

    reservations: Number(
      summary?.reservations ?? 0,
    ),
  };
}

// ============================================
// DATABASE ROW MAPPING
// ============================================

function mapConnector(
  row: ConnectorRow,
): ChargerConnector {
  return {
    id: row.id,

    chargerId: row.charger_id,

    connectorType: row.connector_type,

    powerKw: row.power_kw,

    quantity: row.quantity,

    currentType: row.current_type,
  };
}

function mapCharger(
  row: ChargerRow,
): ChargerDetails {
  return {
    id: row.id,

    externalId: row.external_id,

    name: row.name,

    operator: row.operator,

    address: row.address,

    city: row.city,

    postcode: row.postcode,

    countryCode: row.country_code,

    latitude: row.latitude,

    longitude: row.longitude,

    numberOfPoints: row.number_of_points,

    usageType: row.usage_type,

    usageCost: row.usage_cost,

    source: CHARGER_DATA_SOURCE,

    lastSyncedAt:
      row.last_synced_at.toISOString(),

    createdAt:
      row.created_at.toISOString(),

    connectors:
      row.connectors.map(mapConnector),

    access: classifyChargerAccess(
      row.usage_type,
    ),

    attribution: {
      providerId: row.provider_id,

      providerName: row.provider_name,

      providerWebsite: row.provider_website,

      license: row.data_license,

      sourceUrl: row.source_url,
    },
  };
}

function mapSearchItem(
  row: ChargerRow,
): ChargerSearchItem {
  return {
    ...mapCharger(row),

    distanceKm: row.distance_km,
  };
}

// ============================================
// VALIDATION AND NORMALISATION
// ============================================

function normaliseCountryCode(
  countryCode?: string,
): string {
  const result =
    countryCode?.trim().toUpperCase() ??
    CHARGER_COUNTRY_CODE;

  if (!/^[A-Z]{2}$/.test(result)) {
    throw new RangeError(
      'Invalid country code.',
    );
  }

  return result;
}

function escapeLikePattern(
  value: string,
): string {
  return value.replace(
    /[\\%_]/g,
    '\\$&',
  );
}

function validateCoordinates(
  latitude?: number,
  longitude?: number,
): void {
  if (
    (latitude === undefined) !==
    (longitude === undefined)
  ) {
    throw new RangeError(
      'Latitude and longitude must be supplied together.',
    );
  }

  if (
    latitude !== undefined &&
    (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    )
  ) {
    throw new RangeError(
      'Invalid latitude.',
    );
  }

  if (
    longitude !== undefined &&
    (
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    )
  ) {
    throw new RangeError(
      'Invalid longitude.',
    );
  }
}

// ============================================
// SHARED SELECT EXPRESSIONS
// ============================================

const CONNECTORS_SELECT = `
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', cc.id,
          'charger_id', cc.charger_id,
          'connector_type', cc.connector_type,
          'power_kw', cc.power_kw,
          'quantity', cc.quantity,
          'current_type', cc.current_type
        )
        ORDER BY
          cc.connector_type,
          cc.power_kw DESC NULLS LAST,
          cc.id
      )
      FROM public.charger_connectors cc
      WHERE cc.charger_id = c.id
    ),
    '[]'::jsonb
  ) AS connectors
`;

// Keep this SQL classification consistent with
// classifyChargerAccess in charger-access.service.ts.

const NORMALISED_USAGE_TYPE = `
  REGEXP_REPLACE(
    REGEXP_REPLACE(
      LOWER(
        REGEXP_REPLACE(
          COALESCE(c.usage_type, ''),
          '^[[:space:]]+|[[:space:]]+$',
          '',
          'g'
        )
      ),
      '[[:space:]]+',
      ' ',
      'g'
    ),
    '[[:space:]]*[-–—][[:space:]]*',
    ' - ',
    'g'
  )
`;

const ACCESS_CATEGORY_EXPRESSION = `
  CASE
    WHEN ${NORMALISED_USAGE_TYPE} IN (
      'public',
      'public - pay at location'
    )
      THEN 'public'

    WHEN ${NORMALISED_USAGE_TYPE} =
      'public - membership required'
      THEN 'membership'

    WHEN ${NORMALISED_USAGE_TYPE} IN (
      'public - notice required',
      'privately owned - notice required'
    )
      THEN 'prior_notice'

    WHEN ${NORMALISED_USAGE_TYPE} IN (
      'private - for staff, visitors or customers',
      'private - restricted access'
    )
      THEN 'restricted'

    ELSE 'unknown'
  END
`;

const MAXIMUM_POWER_EXPRESSION = `
  (
    SELECT MAX(power_connector.power_kw)
    FROM public.charger_connectors power_connector
    WHERE power_connector.charger_id = c.id
  )
`;

// ============================================
// SAFE SORTING
// ============================================

function createOrderBy(
  query: ChargerRepositorySearchQuery,
): string {
  const sortBy = query.sortBy;

  const sortDirection =
    query.sortDirection;

  if (
    sortBy !== undefined &&
    !CHARGER_SORT_FIELDS.includes(sortBy)
  ) {
    throw new RangeError(
      'Invalid charger sort field.',
    );
  }

  if (
    sortDirection !== undefined &&
    !CHARGER_SORT_DIRECTIONS.includes(
      sortDirection,
    )
  ) {
    throw new RangeError(
      'Invalid charger sort direction.',
    );
  }

  const effectiveSort =
    sortBy ??
    (
      query.latitude !== undefined
        ? 'distance'
        : 'name'
    );

  if (
    effectiveSort === 'distance' &&
    query.latitude === undefined
  ) {
    throw new RangeError(
      'Distance sorting requires geographic coordinates.',
    );
  }

  const effectiveDirection =
    sortDirection ??
    (
      effectiveSort === 'power'
        ? 'desc'
        : 'asc'
    );

  const direction =
    effectiveDirection === 'desc'
      ? 'DESC'
      : 'ASC';

  const sortExpressions = {
    name: 'LOWER(c.name)',

    operator: 'LOWER(c.operator)',

    distance: 'c.distance_km',

    power: MAXIMUM_POWER_EXPRESSION,
  } as const;

  const expression =
    sortExpressions[effectiveSort];

  return `
    ${expression} ${direction} NULLS LAST,
    LOWER(c.name) ASC,
    c.id ASC
  `;
}

// ============================================
// CHARGER SEARCH
// ============================================

export async function searchChargers(
  query: ChargerRepositorySearchQuery = {},
): Promise<ChargerRepositorySearchResult> {
  validateCoordinates(
    query.latitude,
    query.longitude,
  );

  const countryCode =
    normaliseCountryCode(
      query.countryCode,
    );

  const limit =
    query.limit ?? DEFAULT_PAGE_LIMIT;

  const offset =
    query.offset ?? 0;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_PAGE_LIMIT
  ) {
    throw new RangeError(
      'Invalid search limit.',
    );
  }

  if (
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    throw new RangeError(
      'Invalid search offset.',
    );
  }

  if (
    query.radiusKm !== undefined &&
    (
      !Number.isFinite(query.radiusKm) ||
      query.radiusKm <= 0 ||
      query.radiusKm > 500 ||
      query.latitude === undefined
    )
  ) {
    throw new RangeError(
      'Invalid search radius.',
    );
  }

  if (
    query.minPowerKw !== undefined &&
    (
      !Number.isFinite(query.minPowerKw) ||
      query.minPowerKw <= 0
    )
  ) {
    throw new RangeError(
      'Invalid minimum charging power.',
    );
  }

  const orderBy = createOrderBy(query);

  const values: Array<
    string | number | string[]
  > = [];

  const conditions: string[] = [];

  function addParameter(
    value: string | number | string[],
  ): string {
    values.push(value);

    return `$${values.length}`;
  }

  const countryParameter =
    addParameter(countryCode);

  conditions.push(
    `c.country_code = ${countryParameter}`,
  );

  // ==========================================
  // TEXT SEARCH
  // ==========================================

  const search = query.search?.trim();

  if (search) {
    const searchParameter =
      addParameter(
        `%${escapeLikePattern(search)}%`,
      );

    conditions.push(`
      (
        c.name ILIKE ${searchParameter}
        OR c.address ILIKE ${searchParameter}
        OR c.city ILIKE ${searchParameter}
        OR c.postcode ILIKE ${searchParameter}
        OR c.operator ILIKE ${searchParameter}
      )
    `);
  }

  const city = query.city?.trim();

  if (city) {
    const cityParameter =
      addParameter(
        `%${escapeLikePattern(city)}%`,
      );

    conditions.push(
      `c.city ILIKE ${cityParameter}`,
    );
  }

  // ==========================================
  // SINGLE OPERATOR FILTER
  // Backwards compatibility.
  // ==========================================

  const operator =
    query.operator?.trim();

  if (operator) {
    const operatorParameter =
      addParameter(operator);

    conditions.push(`
      LOWER(c.operator) =
      LOWER(${operatorParameter})
    `);
  }

  // ==========================================
  // MULTIPLE OPERATOR FILTER
  // ==========================================

  if (query.operators !== undefined) {
    if (
      !Array.isArray(query.operators) ||
      query.operators.length >
        MAX_OPERATOR_FILTERS ||
      query.operators.some(
        (item) =>
          typeof item !== 'string' ||
          item.trim().length === 0 ||
          item.trim().length > 150,
      )
    ) {
      throw new RangeError(
        'Invalid operator filters.',
      );
    }

    const operators = [
      ...new Set(
        query.operators.map(
          (item) =>
            item.trim().toLowerCase(),
        ),
      ),
    ];

    if (operators.length === 0) {
      conditions.push('FALSE');
    } else {
      const operatorsParameter =
        addParameter(operators);

      conditions.push(`
        LOWER(TRIM(c.operator)) =
        ANY(${operatorsParameter}::text[])
      `);
    }
  }

  // ==========================================
  // MULTIPLE ACCESS CATEGORY FILTER
  // ==========================================

  if (
    query.accessCategories !== undefined
  ) {
    if (
      !Array.isArray(query.accessCategories) ||
      query.accessCategories.length > 5 ||
      query.accessCategories.some(
        (category) =>
          !isValidAccessCategory(category),
      )
    ) {
      throw new RangeError(
        'Invalid access category filters.',
      );
    }

    const accessCategories = [
      ...new Set(query.accessCategories),
    ];

    if (accessCategories.length === 0) {
      conditions.push('FALSE');
    } else {
      const accessParameter =
        addParameter(accessCategories);

      conditions.push(`
        (${ACCESS_CATEGORY_EXPRESSION})
        = ANY(${accessParameter}::text[])
      `);
    }
  }

  // ==========================================
  // CONNECTOR AND POWER FILTER
  // Both must match the same connector.
  // ==========================================

  const connectorConditions: string[] = [
    'cc.charger_id = c.id',
  ];

  const connectorType =
    query.connectorType?.trim();

  if (connectorType) {
    const connectorParameter =
      addParameter(connectorType);

    connectorConditions.push(`
      LOWER(cc.connector_type) =
      LOWER(${connectorParameter})
    `);
  }

  if (query.minPowerKw !== undefined) {
    const powerParameter =
      addParameter(query.minPowerKw);

    connectorConditions.push(
      `cc.power_kw >= ${powerParameter}`,
    );
  }

  if (connectorConditions.length > 1) {
    conditions.push(`
      EXISTS (
        SELECT 1
        FROM public.charger_connectors cc
        WHERE
          ${connectorConditions.join(' AND ')}
      )
    `);
  }

  // ==========================================
  // GEOGRAPHIC DISTANCE
  // ==========================================

  let distanceExpression =
    'NULL::double precision';

  if (
    query.latitude !== undefined &&
    query.longitude !== undefined
  ) {
    const latitudeParameter =
      addParameter(query.latitude);

    const longitudeParameter =
      addParameter(query.longitude);

    distanceExpression = `
      (
        ${EARTH_RADIUS_KM} * 2 * ASIN(
          SQRT(
            LEAST(
              1.0,
              GREATEST(
                0.0,
                POWER(
                  SIN(
                    RADIANS(
                      c.latitude -
                      ${latitudeParameter}::double precision
                    ) / 2
                  ),
                  2
                )
                +
                COS(
                  RADIANS(
                    ${latitudeParameter}::double precision
                  )
                )
                *
                COS(RADIANS(c.latitude))
                *
                POWER(
                  SIN(
                    RADIANS(
                      c.longitude -
                      ${longitudeParameter}::double precision
                    ) / 2
                  ),
                  2
                )
              )
            )
          )
        )
      )
    `;

    if (query.radiusKm !== undefined) {
      const radiusParameter =
        addParameter(query.radiusKm);

      conditions.push(`
        ${distanceExpression}
        <= ${radiusParameter}::double precision
      `);
    }
  }

  // ==========================================
  // COUNT MATCHING STATIONS
  // ==========================================

  const whereClause =
    conditions.join(' AND ');

  const baseQuery = `
    SELECT
      c.*,
      ${distanceExpression} AS distance_km
    FROM public.chargers c
    WHERE ${whereClause}
  `;

  const countResult =
    await getPool().query<ChargerCountRow>(
      `
      SELECT COUNT(*) AS count
      FROM (
        ${baseQuery}
      ) AS matching_chargers
      `,
      [...values],
    );

  const total = Number(
    countResult.rows[0]?.count ?? 0,
  );

  // ==========================================
  // PAGINATED SEARCH RESULTS
  // ==========================================

  const limitParameter =
    addParameter(limit);

  const offsetParameter =
    addParameter(offset);

  const result =
    await getPool().query<ChargerRow>(
      `
      SELECT
        c.*,
        ${CONNECTORS_SELECT}
      FROM (
        ${baseQuery}
      ) AS c
      ORDER BY ${orderBy}
      LIMIT ${limitParameter}
      OFFSET ${offsetParameter}
      `,
      values,
    );

  return {
    chargers:
      result.rows.map(mapSearchItem),

    total,

    limit,

    offset,
  };
}

// ============================================
// INDIVIDUAL CHARGER DETAILS
// ============================================

export async function findChargerById(
  id: string,
): Promise<ChargerDetails | null> {
  const result =
    await getPool().query<ChargerRow>(
      `
      SELECT
        c.*,
        NULL::double precision AS distance_km,
        ${CONNECTORS_SELECT}
      FROM public.chargers c
      WHERE c.id = $1
      LIMIT 1
      `,
      [id],
    );

  const charger = result.rows[0];

  return charger
    ? mapCharger(charger)
    : null;
}

// ============================================
// FILTER OPTIONS
// ============================================

export async function getConnectorOptions(
  countryCode?: string,
): Promise<ChargerConnectorOption[]> {
  const country =
    normaliseCountryCode(countryCode);

  const result = await getPool().query<{
    connector_type: string;
    station_count: string;
    maximum_power_kw: string | null;
  }>(
    `
    SELECT
      cc.connector_type,
      COUNT(DISTINCT c.id) AS station_count,
      MAX(cc.power_kw) AS maximum_power_kw
    FROM public.charger_connectors cc
    INNER JOIN public.chargers c
      ON c.id = cc.charger_id
    WHERE c.country_code = $1
    GROUP BY cc.connector_type
    ORDER BY
      station_count DESC,
      cc.connector_type ASC
    `,
    [country],
  );

  return result.rows.map((row) => ({
    connectorType: row.connector_type,

    stationCount: Number(
      row.station_count,
    ),

    maximumPowerKw:
      row.maximum_power_kw === null
        ? null
        : Number(row.maximum_power_kw),
  }));
}

export async function getOperatorOptions(
  countryCode?: string,
): Promise<ChargerOperatorOption[]> {
  const country =
    normaliseCountryCode(countryCode);

  const result = await getPool().query<{
    operator: string;
    station_count: string;
  }>(
    `
    SELECT
      operator,
      COUNT(*) AS station_count
    FROM public.chargers
    WHERE country_code = $1
    AND operator IS NOT NULL
    AND TRIM(operator) <> ''
    GROUP BY operator
    ORDER BY
      station_count DESC,
      operator ASC
    `,
    [country],
  );

  return result.rows.map((row) => ({
    operator: row.operator,

    stationCount: Number(
      row.station_count,
    ),
  }));
}

// ============================================
// ACCESS CATEGORY OPTIONS
// ============================================

export interface ChargerAccessOption {
  category:
    ChargerAccessClassification['category'];

  stationCount: number;
}

export async function getAccessOptions(
  countryCode?: string,
): Promise<ChargerAccessOption[]> {
  const country =
    normaliseCountryCode(countryCode);

  const result = await getPool().query<{
    category:
      ChargerAccessClassification['category'];

    station_count: string;
  }>(
    `
    SELECT
      ${ACCESS_CATEGORY_EXPRESSION}
        AS category,

      COUNT(*) AS station_count

    FROM public.chargers c

    WHERE c.country_code = $1

    GROUP BY 1

    ORDER BY
      station_count DESC,
      category ASC
    `,
    [country],
  );

  return result.rows.map((row) => ({
    category: row.category,

    stationCount: Number(
      row.station_count,
    ),
  }));
}

// ============================================
// ROUTING CANDIDATE SELECTION
// ============================================

export async function findRoutingCandidates(
  query: RoutingCandidateQuery,
): Promise<ChargerSearchItem[]> {
  const limit = query.limit ?? 20;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_ROUTING_CANDIDATES
  ) {
    throw new RangeError(
      'Invalid routing candidate limit.',
    );
  }

  const result = await searchChargers({
    ...query,

    radiusKm: query.radiusKm ?? 50,

    sortBy: 'distance',

    sortDirection: 'asc',

    limit,

    offset: 0,
  });

  return result.chargers;
}
