
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  geocodingApi,
} from '../services/geocoding.api';

import {
  ApiClientError,
} from '../services/api.client';

import type {
  GeocodingQuery,
  GeocodingLocation,
  GeocodingResponse,
  GeocodingStatus,
  SelectedLocation,
} from '../types/geocoding.types';

// ============================================
// STATE TYPES
// ============================================

interface GeocodingState {
  status: GeocodingStatus;

  data: GeocodingResponse | null;

  error: ApiClientError | null;

  lastQuery: GeocodingQuery | null;
}

export interface UseGeocodingResult {
  status: GeocodingStatus;

  data: GeocodingResponse | null;

  results: GeocodingLocation[];

  error: ApiClientError | null;

  lastQuery: GeocodingQuery | null;

  isIdle: boolean;
  isLoading: boolean;
  isSuccess: boolean;
  isEmpty: boolean;
  isError: boolean;

  search: (
    query: GeocodingQuery,
  ) => Promise<GeocodingResponse | null>;

  retry: () => Promise<GeocodingResponse | null>;

  cancel: () => void;

  reset: () => void;

  selectLocation: (
    location: GeocodingLocation,
  ) => SelectedLocation;
}

// ============================================
// INITIAL STATE
// ============================================

function createInitialState(): GeocodingState {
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

function normaliseError(
  error: unknown,
): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  return new ApiClientError(
    'GEOCODING_INTERNAL_ERROR',
    'An unexpected location search error occurred.',
    500,
  );
}

// ============================================
// GEOCODING HOOK
// ============================================

export function useGeocoding(): UseGeocodingResult {
  const [state, setState] =
    useState<GeocodingState>(
      createInitialState,
    );

  const controllerRef =
    useRef<AbortController | null>(null);

  const requestIdRef =
    useRef(0);

  const mountedRef =
    useRef(true);

  const lastQueryRef =
    useRef<GeocodingQuery | null>(null);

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
  // CANCEL ACTIVE REQUEST
  // ==========================================

  const cancel = useCallback(() => {
    requestIdRef.current += 1;

    controllerRef.current?.abort();

    controllerRef.current = null;

    if (!mountedRef.current) {
      return;
    }

    setState((previous) => ({
      ...previous,

      status:
        previous.status === 'loading'
          ? 'idle'
          : previous.status,
    }));
  }, []);

  // ==========================================
  // SEARCH LOCATIONS
  // ==========================================

  const search = useCallback(
    async (
      query: GeocodingQuery,
    ): Promise<GeocodingResponse | null> => {
      if (!mountedRef.current) {
        return null;
      }

      // Cancel any previous search.

      controllerRef.current?.abort();

      const controller =
        new AbortController();

      controllerRef.current = controller;

      const requestId =
        ++requestIdRef.current;

      const requestQuery = {
        ...query,
      };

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
          await geocodingApi.searchLocations(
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
          status:
            response.results.length > 0
              ? 'success'
              : 'empty',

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
          normaliseError(error);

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
    [],
  );

  // ==========================================
  // RETRY LAST REQUEST
  // ==========================================

  const retry = useCallback(
    async (): Promise<GeocodingResponse | null> => {
      const query =
        lastQueryRef.current;

      if (!query) {
        return null;
      }

      return search(query);
    },
    [search],
  );

  // ==========================================
  // RESET SEARCH
  // ==========================================

  const reset = useCallback(() => {
    requestIdRef.current += 1;

    controllerRef.current?.abort();

    controllerRef.current = null;

    lastQueryRef.current = null;

    if (mountedRef.current) {
      setState(createInitialState());
    }
  }, []);

  // ==========================================
  // LOCATION SELECTION
  // ==========================================

  const selectLocation = useCallback(
    (
      location: GeocodingLocation,
    ): SelectedLocation => {
      return geocodingApi.toSelectedLocation(
        location,
      );
    },
    [],
  );

  // ==========================================
  // PUBLIC HOOK CONTRACT
  // ==========================================

  return {
    status: state.status,

    data: state.data,

    results: state.data?.results ?? [],

    error: state.error,

    lastQuery: state.lastQuery,

    isIdle: state.status === 'idle',

    isLoading: state.status === 'loading',

    isSuccess: state.status === 'success',

    isEmpty: state.status === 'empty',

    isError: state.status === 'error',

    search,

    retry,

    cancel,

    reset,

    selectLocation,
  };
}
