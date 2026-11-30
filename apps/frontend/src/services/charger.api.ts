
import { apiClient } from './api.client';

import type {
  ApiQuery,
} from './api.client';

import { env } from '../config/env';

import {
  CHARGER_PAGINATION,
} from '../types/charger.types';

import type {
  ChargerDetails,
  ChargerSearchItem,
  ChargerSearchQuery,
  ChargerSearchResponse,
  ChargerFiltersResponse,
  NearbyChargersQuery,
  NearbyChargersResponse,
} from '../types/charger.types';

import type {
  SupportedCountry,
} from '../types/settings.types';

// ============================================
// GREENCHARGE UK
// Charger API Service
// ============================================

const CHARGER_ENDPOINTS = {
  catalogue: '/chargers',
  filters: '/chargers/filters',
  nearby: '/chargers/nearby',
} as const;

const MAX_CONCURRENT_REQUESTS = 4;

// ============================================
// REQUEST OPTIONS
// ============================================

interface ChargerRequestOptions {
  signal?: AbortSignal;
}

interface ChargerCatalogueOptions
  extends ChargerRequestOptions {
  onProgress?: (
    loaded: number,
    total: number,
  ) => void;
}

type FullCatalogueQuery = Omit<
  ChargerSearchQuery,
  'limit' | 'offset'
>;

// ============================================
// SEARCH QUERY PARAMETERS
// ============================================

function buildSearchQuery(
  query: ChargerSearchQuery,
): ApiQuery {
  return {
    countryCode:
      query.countryCode ?? env.defaultCountry,

    search: query.search?.trim() || undefined,

    city: query.city?.trim() || undefined,

    latitude: query.latitude,

    longitude: query.longitude,

    radiusKm: query.radiusKm,

    operator: query.operator?.trim() || undefined,

    operators: query.operators,

    accessCategories:
      query.accessCategories,

    connectorType:
      query.connectorType?.trim() || undefined,

    minPowerKw: query.minPowerKw,

    sortBy: query.sortBy ?? 'name',

    sortDirection:
      query.sortDirection ?? 'asc',

    limit:
      query.limit ??
      CHARGER_PAGINATION.defaultPageSize,

    offset: query.offset ?? 0,
  };
}

// ============================================
// SEARCH CHARGERS
// ============================================

export async function getChargers(
  query: ChargerSearchQuery = {},
  options: ChargerRequestOptions = {},
): Promise<ChargerSearchResponse> {
  return apiClient.get<ChargerSearchResponse>(
    CHARGER_ENDPOINTS.catalogue,
    {
      query: buildSearchQuery(query),

      signal: options.signal,
    },
  );
}

// ============================================
// CHARGER DETAILS
// ============================================

export async function getChargerDetails(
  chargerId: string,
  options: ChargerRequestOptions = {},
): Promise<ChargerDetails> {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
      .test(chargerId)
  ) {
    throw new TypeError(
      'Invalid charger identifier.',
    );
  }

  return apiClient.get<ChargerDetails>(
    `${CHARGER_ENDPOINTS.catalogue}/${encodeURIComponent(chargerId)}`,
    {
      signal: options.signal,
    },
  );
}

// ============================================
// CHARGER FILTER OPTIONS
// ============================================

export async function getChargerFilters(
  countryCode: SupportedCountry =
    env.defaultCountry,

  options: ChargerRequestOptions = {},
): Promise<ChargerFiltersResponse> {
  return apiClient.get<ChargerFiltersResponse>(
    CHARGER_ENDPOINTS.filters,
    {
      query: {
        countryCode,
      },

      signal: options.signal,
    },
  );
}

// ============================================
// NEARBY CHARGERS
// ============================================

export async function getNearbyChargers(
  query: NearbyChargersQuery,
  options: ChargerRequestOptions = {},
): Promise<NearbyChargersResponse> {
  return apiClient.get<NearbyChargersResponse>(
    CHARGER_ENDPOINTS.nearby,
    {
      query: {
        countryCode:
          query.countryCode ??
          env.defaultCountry,

        latitude: query.latitude,

        longitude: query.longitude,

        radiusKm:
          query.radiusKm ??
          CHARGER_PAGINATION.defaultRadiusKm,

        limit:
          query.limit ??
          CHARGER_PAGINATION.nearbyDefaultLimit,

        operators: query.operators,

        accessCategories:
          query.accessCategories,

        connectorType:
          query.connectorType,

        minPowerKw: query.minPowerKw,
      },

      signal: options.signal,
    },
  );
}

// ============================================
// FULL CHARGER CATALOGUE
// ============================================

export async function getAllChargers(
  query: FullCatalogueQuery = {},
  options: ChargerCatalogueOptions = {},
): Promise<ChargerSearchItem[]> {
  const pageSize =
    CHARGER_PAGINATION.maximumPageSize;

  const controller = new AbortController();

  function abortRequest(): void {
    controller.abort();
  }

  if (options.signal?.aborted) {
    controller.abort();
  }

  options.signal?.addEventListener(
    'abort',
    abortRequest,
    { once: true },
  );

  try {
    const firstPage = await getChargers(
      {
        ...query,
        limit: pageSize,
        offset: 0,
      },
      {
        signal: controller.signal,
      },
    );

    const total = firstPage.total;

    const chargersById = new Map<
      string,
      ChargerSearchItem
    >();

    function addChargers(
      chargers: ChargerSearchItem[],
    ): void {
      for (const charger of chargers) {
        chargersById.set(
          charger.id,
          charger,
        );
      }

      options.onProgress?.(
        chargersById.size,
        total,
      );
    }

    addChargers(firstPage.chargers);

    if (total <= pageSize) {
      return Array.from(
        chargersById.values(),
      );
    }

    // Prepare remaining page offsets.

    const offsets: number[] = [];

    for (
      let offset = pageSize;
      offset < total;
      offset += pageSize
    ) {
      offsets.push(offset);
    }

    // Fetch pages in controlled batches.

    for (
      let index = 0;
      index < offsets.length;
      index += MAX_CONCURRENT_REQUESTS
    ) {
      const batch = offsets.slice(
        index,
        index + MAX_CONCURRENT_REQUESTS,
      );

      const responses = await Promise.all(
        batch.map((offset) =>
          getChargers(
            {
              ...query,
              limit: pageSize,
              offset,
            },
            {
              signal: controller.signal,
            },
          ),
        ),
      );

      for (const response of responses) {
        addChargers(response.chargers);
      }
    }

    return Array.from(
      chargersById.values(),
    );
  } catch (error) {
    controller.abort();

    throw error;
  } finally {
    options.signal?.removeEventListener(
      'abort',
      abortRequest,
    );
  }
}

// ============================================
// CHARGER API SERVICE
// ============================================

export const chargerApi = {
  getChargers,

  getChargerDetails,

  getFilters: getChargerFilters,

  getNearby: getNearbyChargers,

  getAll: getAllChargers,
};
