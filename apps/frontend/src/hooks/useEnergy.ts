
import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  energyApi,
} from '../services/energy.api';

import {
  ApiClientError,
} from '../services/api.client';

import type {
  ChargingDuration,
} from '../types/settings.types';

import type {
  EnergyMixResponse,
  BestChargingWindowResponse,
} from '../types/energy.types';

// ============================================
// GREENCHARGE UK
// Energy Data Hooks
// ============================================

// ============================================
// REQUEST STATE
// ============================================

export type EnergyRequestStatus =
  | 'loading'
  | 'success'
  | 'error';

export interface EnergyRequestState<T> {
  data: T | null;
  status: EnergyRequestStatus;
  error: ApiClientError | null;
}

export interface EnergyQueryResult<T>
  extends EnergyRequestState<T> {
  isLoading: boolean;
  isRefreshing: boolean;
  isError: boolean;
  refresh: () => void;
}

export interface UseEnergyResult {
  mix: EnergyQueryResult<EnergyMixResponse>;

  bestWindow:
    EnergyQueryResult<BestChargingWindowResponse>;

  refreshAll: () => void;
}

type EnergyLoader<T> = (
  signal: AbortSignal,
) => Promise<T>;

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
    'ENERGY_REQUEST_FAILED',

    error instanceof Error
      ? error.message
      : 'Unable to retrieve energy data.',
  );
}

// ============================================
// GENERIC ENERGY QUERY
// ============================================

function useEnergyQuery<T>(
  loader: EnergyLoader<T>,
): EnergyQueryResult<T> {
  const [revision, setRevision] =
    useState(0);

  const [request, setRequest] = useState<{
    loader: EnergyLoader<T>;
    revision: number;
    state: EnergyRequestState<T>;
  } | null>(null);

  // ==========================================
  // DATA FETCHING
  // ==========================================

  useEffect(() => {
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

        setRequest({
          loader,
          revision,

          state: {
            data,
            status: 'success',
            error: null,
          },
        });
      } catch (error) {
        if (
          !active ||
          controller.signal.aborted
        ) {
          return;
        }

        const apiError =
          normaliseError(error);

        setRequest((previous) => ({
          loader,
          revision,

          state: {
            data:
              previous?.loader === loader
                ? previous.state.data
                : null,

            status: 'error',
            error: apiError,
          },
        }));
      }
    }

    void load();

    return () => {
      active = false;

      controller.abort();
    };
  }, [
    loader,
    revision,
  ]);

  // ==========================================
  // MANUAL REFRESH
  // ==========================================

  const refresh = useCallback(() => {
    setRevision(
      (current) => current + 1,
    );
  }, []);

  // ==========================================
  // DERIVED REQUEST STATE
  // ==========================================

  const sameQuery =
    request?.loader === loader;

  const isCurrent =
    sameQuery &&
    request?.revision === revision;

  const data =
    sameQuery
      ? request.state.data
      : null;

  const status: EnergyRequestStatus =
    isCurrent
      ? request.state.status
      : 'loading';

  const error =
    isCurrent
      ? request.state.error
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
// THREE-DAY ENERGY MIX
// ============================================

function loadEnergyMix(
  signal: AbortSignal,
): Promise<EnergyMixResponse> {
  return energyApi.getMix({
    signal,
  });
}

export function useEnergyMix():
  EnergyQueryResult<EnergyMixResponse> {
  return useEnergyQuery(
    loadEnergyMix,
  );
}

// ============================================
// BEST CHARGING WINDOW
// ============================================

export function useBestChargingWindow(
  duration: ChargingDuration,
): EnergyQueryResult<BestChargingWindowResponse> {
  const loader = useCallback(
    (signal: AbortSignal) =>
      energyApi.getBestWindow(
        duration,
        { signal },
      ),

    [duration],
  );

  return useEnergyQuery(loader);
}

// ============================================
// COMBINED ENERGY HOOK
// ============================================

export function useEnergy(
  duration: ChargingDuration,
): UseEnergyResult {
  const mix =
    useEnergyMix();

  const bestWindow =
    useBestChargingWindow(duration);

  const refreshMix = mix.refresh;

  const refreshBestWindow =
    bestWindow.refresh;

  const refreshAll = useCallback(() => {
    refreshMix();

    refreshBestWindow();
  }, [
    refreshMix,
    refreshBestWindow,
  ]);

  return {
    mix,
    bestWindow,
    refreshAll,
  };
}
