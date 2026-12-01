
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  routingApi,
} from '../services/routing.api';

import {
  ApiClientError,
} from '../services/api.client';

import type {
  RecommendedChargersQuery,
  RecommendedChargersResponse,
  ChargerRouteQuery,
  ChargerRouteResponse,
  RoutingRequestStatus,
} from '../types/routing.types';

// ============================================
// SHARED ROUTING TYPES
// ============================================

interface RoutingState<TData, TQuery> {
  status: RoutingRequestStatus;

  data: TData | null;
  error: ApiClientError | null;

  lastQuery: TQuery | null;
}

type RoutingExecutor<TData, TQuery> = (
  query: TQuery,
  options: {
    signal: AbortSignal;
  },
) => Promise<TData>;

export interface RoutingQueryResult<
  TData,
  TQuery,
> {
  status: RoutingRequestStatus;

  data: TData | null;
  error: ApiClientError | null;

  lastQuery: TQuery | null;

  isIdle: boolean;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;

  execute: (
    query: TQuery,
  ) => Promise<TData | null>;

  retry: () => Promise<TData | null>;

  cancel: () => void;

  reset: () => void;
}

// ============================================
// INITIAL STATE
// ============================================

function createInitialState<
  TData,
  TQuery,
>(): RoutingState<TData, TQuery> {
  return {
    status: 'idle',

    data: null,
    error: null,

    lastQuery: null,
  };
}

// ============================================
// ERROR NORMALISATION
// ============================================

function normaliseRoutingError(
  error: unknown,
): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  return new ApiClientError(
    'ROUTING_INTERNAL_ERROR',
    'An unexpected routing error occurred.',
    500,
  );
}

// ============================================
// SHARED ROUTING QUERY HOOK
// ============================================

function useRoutingQuery<
  TData,
  TQuery,
>(
  executor: RoutingExecutor<TData, TQuery>,
): RoutingQueryResult<TData, TQuery> {
  const [state, setState] =
    useState<RoutingState<TData, TQuery>>(
      createInitialState<TData, TQuery>,
    );

  const controllerRef =
    useRef<AbortController | null>(null);

  const mountedRef =
    useRef(true);

  const requestIdRef =
    useRef(0);

  const lastQueryRef =
    useRef<TQuery | null>(null);

  // ==========================================
  // COMPONENT LIFECYCLE
  // ==========================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      requestIdRef.current += 1;

      controllerRef.current?.abort();

      controllerRef.current = null;
    };
  }, []);

  // ==========================================
  // EXECUTE ROUTING REQUEST
  // ==========================================

  const execute = useCallback(
    async (
      query: TQuery,
    ): Promise<TData | null> => {
      if (!mountedRef.current) {
        return null;
      }

      // Cancel the previous request.

      controllerRef.current?.abort();

      const controller =
        new AbortController();

      controllerRef.current = controller;

      const requestId =
        ++requestIdRef.current;

      const requestQuery =
        structuredClone(query);

      lastQueryRef.current =
        requestQuery;

      setState({
        status: 'loading',

        data: null,
        error: null,

        lastQuery: requestQuery,
      });

      try {
        const response =
          await executor(
            requestQuery,
            {
              signal: controller.signal,
            },
          );

        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          requestId !== requestIdRef.current
        ) {
          return null;
        }

        setState({
          status: 'success',

          data: response,
          error: null,

          lastQuery: requestQuery,
        });

        return response;
      } catch (error) {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          requestId !== requestIdRef.current
        ) {
          return null;
        }

        const apiError =
          normaliseRoutingError(error);

        if (apiError.isAborted) {
          setState({
            status: 'idle',

            data: null,
            error: null,

            lastQuery: requestQuery,
          });

          return null;
        }

        setState({
          status: 'error',

          data: null,
          error: apiError,

          lastQuery: requestQuery,
        });

        return null;
      } finally {
        if (
          requestId === requestIdRef.current
        ) {
          controllerRef.current = null;
        }
      }
    },
    [executor],
  );

  // ==========================================
  // CANCEL REQUEST
  // ==========================================

  const cancel = useCallback(() => {
    requestIdRef.current += 1;

    controllerRef.current?.abort();

    controllerRef.current = null;

    if (!mountedRef.current) {
      return;
    }

    setState((previous) => {
      if (previous.status !== 'loading') {
        return previous;
      }

      return {
        ...previous,

        status: 'idle',

        data: null,
        error: null,
      };
    });
  }, []);

  // ==========================================
  // RETRY REQUEST
  // ==========================================

  const retry = useCallback(
    async (): Promise<TData | null> => {
      const query = lastQueryRef.current;

      if (query === null) {
        return null;
      }

      return execute(query);
    },
    [execute],
  );

  // ==========================================
  // RESET ROUTING STATE
  // ==========================================

  const reset = useCallback(() => {
    requestIdRef.current += 1;

    controllerRef.current?.abort();

    controllerRef.current = null;

    lastQueryRef.current = null;

    if (mountedRef.current) {
      setState(
        createInitialState<TData, TQuery>(),
      );
    }
  }, []);

  // ==========================================
  // PUBLIC CONTRACT
  // ==========================================

  return {
    status: state.status,

    data: state.data,
    error: state.error,

    lastQuery: state.lastQuery,

    isIdle:
      state.status === 'idle',

    isLoading:
      state.status === 'loading',

    isSuccess:
      state.status === 'success',

    isError:
      state.status === 'error',

    execute,

    retry,

    cancel,

    reset,
  };
}

// ============================================
// RECOMMENDED CHARGERS HOOK
// ============================================

export function useRecommendedChargers() {
  const routing = useRoutingQuery<
    RecommendedChargersResponse,
    RecommendedChargersQuery
  >(
    routingApi.getRecommendedChargers,
  );

  const data = routing.data;

  return {
    ...routing,

    search: routing.execute,

    chargers: data?.chargers ?? [],

    candidateCount:
      data?.candidateCount ?? 0,

    routedCount:
      data?.routedCount ?? 0,

    requestedCount:
      data?.requestedCount ?? 0,

    routingStatus:
      data?.status ?? null,

    distanceType:
      data?.distanceType ?? null,

    warning:
      data?.warning ?? null,

    isEmpty:
      routing.isSuccess &&
      data?.chargers.length === 0,

    isPartial:
      data?.status === 'partial',

    isFallback:
      data?.status === 'fallback',

    hasRoadRoutes:
      data?.distanceType === 'road' &&
      data.routedCount > 0,
  };
}

// ============================================
// SINGLE CHARGER ROUTE HOOK
// ============================================

export function useChargerRoute() {
  const routing = useRoutingQuery<
    ChargerRouteResponse,
    ChargerRouteQuery
  >(
    routingApi.getChargerRoute,
  );

  const route = routing.data;

  return {
    ...routing,

    calculateRoute: routing.execute,

    route,

    geometry:
      route?.geometry ?? null,

    routeCoordinates:
      route?.geometry.coordinates ?? [],

    distanceKm:
      route?.distanceKm ?? null,

    distanceMeters:
      route?.distanceMeters ?? null,

    durationMinutes:
      route?.durationMinutes ?? null,

    durationSeconds:
      route?.durationSeconds ?? null,

    chargingStartsAt:
      route?.chargingStartsAt ?? null,

    suggestedDepartureAt:
      route?.suggestedDepartureAt ?? null,

    departureTimePassed:
      route?.departureTimePassed ?? false,

    bufferMinutes:
      route?.bufferMinutes ?? null,

    liveTrafficIncluded: false as const,

    hasRoute:
      routing.isSuccess &&
      route !== null,
  };
}
