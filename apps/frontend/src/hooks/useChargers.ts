
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  chargerApi,
} from '../services/charger.api';

import {
  ApiClientError,
} from '../services/api.client';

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
// Charger Data Hooks
// ============================================

export type ChargerRequestStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

export interface ChargerQueryResult<T> {
  data: T | null;
  status: ChargerRequestStatus;
  error: ApiClientError | null;

  isLoading: boolean;
  isRefreshing: boolean;
  isError: boolean;

  refresh: () => void;
}

interface RequestSnapshot<T> {
  key: string;
  revision: number;
  data: T | null;
  error: ApiClientError | null;
  status: 'success' | 'error';
}

type ChargerLoader<T> = (
  signal: AbortSignal,
) => Promise<T>;

type CatalogueQuery = Omit<
  ChargerSearchQuery,
  'limit' | 'offset'
>;

export interface CatalogueProgress {
  loaded: number;
  total: number;
  percentage: number;
}

// ============================================
// ERROR NORMALISATION
// ============================================

function normaliseError(
  error: unknown,
): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  return new ApiClientError(
    'CHARGER_REQUEST_FAILED',
    error instanceof Error
      ? error.message
      : 'Unable to retrieve charger data.',
  );
}

// ============================================
// GENERIC CHARGER QUERY
// ============================================

function useChargerQuery<T>(
  key: string,
  loader: ChargerLoader<T>,
  enabled = true,
): ChargerQueryResult<T> {
  const [revision, setRevision] =
    useState(0);

  const [snapshot, setSnapshot] =
    useState<RequestSnapshot<T> | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller =
      new AbortController();

    let active = true;

    async function load(): Promise<void> {
      try {
        const data = await loader(
          controller.signal,
        );

        if (
          !active ||
          controller.signal.aborted
        ) {
          return;
        }

        setSnapshot({
          key,
          revision,
          data,
          error: null,
          status: 'success',
        });
      } catch (error) {
        if (
          !active ||
          controller.signal.aborted
        ) {
          return;
        }

        setSnapshot((previous) => ({
          key,
          revision,

          data:
            previous?.key === key
              ? previous.data
              : null,

          error: normaliseError(error),

          status: 'error',
        }));
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    key,
    loader,
    revision,
    enabled,
  ]);

  const refresh = useCallback(() => {
    setRevision(
      (current) => current + 1,
    );
  }, []);

  const sameQuery =
    snapshot?.key === key;

  const isCurrent =
    sameQuery &&
    snapshot.revision === revision;

  const data =
    enabled && sameQuery
      ? snapshot.data
      : null;

  const status: ChargerRequestStatus =
    !enabled
      ? 'idle'
      : isCurrent
        ? snapshot.status
        : 'loading';

  const error =
    enabled && isCurrent
      ? snapshot.error
      : null;

  return {
    data,
    status,
    error,

    isLoading:
      status === 'loading' &&
      data === null,

    isRefreshing:
      status === 'loading' &&
      data !== null,

    isError:
      status === 'error',

    refresh,
  };
}

// ============================================
// PAGINATED CHARGER SEARCH
// ============================================

export function useChargers(
  query: ChargerSearchQuery = {},
  enabled = true,
): ChargerQueryResult<ChargerSearchResponse> {
  const key = JSON.stringify(query);

  const stableQuery =
    useMemo<ChargerSearchQuery>(
      () => JSON.parse(key),
      [key],
    );

  const loader = useCallback(
    (signal: AbortSignal) =>
      chargerApi.getChargers(
        stableQuery,
        { signal },
      ),

    [stableQuery],
  );

  return useChargerQuery(
    key,
    loader,
    enabled,
  );
}

// ============================================
// CHARGER FILTER OPTIONS
// ============================================

export function useChargerFilters(
  countryCode: SupportedCountry = 'GB',
  enabled = true,
): ChargerQueryResult<ChargerFiltersResponse> {
  const loader = useCallback(
    (signal: AbortSignal) =>
      chargerApi.getFilters(
        countryCode,
        { signal },
      ),

    [countryCode],
  );

  return useChargerQuery(
    countryCode,
    loader,
    enabled,
  );
}

// ============================================
// SINGLE CHARGER DETAILS
// ============================================

export function useChargerDetails(
  chargerId: string | null,
): ChargerQueryResult<ChargerDetails> {
  const loader = useCallback(
    (signal: AbortSignal) => {
      if (!chargerId) {
        return Promise.reject(
          new ApiClientError(
            'INVALID_CHARGER_ID',
            'No charging station selected.',
          ),
        );
      }

      return chargerApi.getChargerDetails(
        chargerId,
        { signal },
      );
    },

    [chargerId],
  );

  return useChargerQuery(
    chargerId ?? '',
    loader,
    chargerId !== null,
  );
}

// ============================================
// NEARBY CHARGERS
// ============================================

export function useNearbyChargers(
  query: NearbyChargersQuery | null,
): ChargerQueryResult<NearbyChargersResponse> {
  const key = JSON.stringify(query);

  const stableQuery =
    useMemo<NearbyChargersQuery | null>(
      () => JSON.parse(key),
      [key],
    );

  const loader = useCallback(
    (signal: AbortSignal) => {
      if (!stableQuery) {
        return Promise.reject(
          new ApiClientError(
            'LOCATION_REQUIRED',
            'A starting location is required.',
          ),
        );
      }

      return chargerApi.getNearby(
        stableQuery,
        { signal },
      );
    },

    [stableQuery],
  );

  return useChargerQuery(
    key,
    loader,
    stableQuery !== null,
  );
}

// ============================================
// FULL CATALOGUE WITH DOWNLOAD PROGRESS
// ============================================

interface CatalogueProgressSnapshot {
  key: string;
  loaded: number;
  total: number;
}

export interface FullCatalogueResult
  extends ChargerQueryResult<ChargerSearchItem[]> {
  progress: CatalogueProgress;
}

export function useFullChargerCatalogue(
  query: CatalogueQuery = {},
  enabled = true,
): FullCatalogueResult {
  const key = JSON.stringify(query);

  const stableQuery =
    useMemo<CatalogueQuery>(
      () => JSON.parse(key),
      [key],
    );

  const [progressSnapshot, setProgressSnapshot] =
    useState<CatalogueProgressSnapshot | null>(
      null,
    );

  const loader = useCallback(
    (signal: AbortSignal) =>
      chargerApi.getAll(
        stableQuery,
        {
          signal,

          onProgress: (loaded, total) => {
            if (signal.aborted) {
              return;
            }

            setProgressSnapshot({
              key,
              loaded,
              total,
            });
          },
        },
      ),

    [key, stableQuery],
  );

  const result = useChargerQuery(
    key,
    loader,
    enabled,
  );

  const loaded =
    !enabled
      ? 0
      : result.status === 'success'
        ? result.data?.length ?? 0
        : progressSnapshot?.key === key
          ? progressSnapshot.loaded
          : 0;

  const total =
    !enabled
      ? 0
      : progressSnapshot?.key === key
        ? progressSnapshot.total
        : result.data?.length ?? 0;

  const percentage =
    total > 0
      ? Math.min(
          100,
          Math.round((loaded / total) * 100),
        )
      : result.status === 'success'
        ? 100
        : 0;

  return {
    ...result,

    progress: {
      loaded,
      total,
      percentage,
    },
  };
}
