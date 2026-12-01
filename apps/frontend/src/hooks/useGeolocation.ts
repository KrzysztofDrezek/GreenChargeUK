
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  isValidLocationCoordinates,
} from '../services/geocoding.api';

import type {
  SelectedLocation,
} from '../types/geocoding.types';

// ============================================
// GEOLOCATION TYPES
// ============================================

export type GeolocationStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

export type GeolocationErrorCode =
  | 'NOT_SUPPORTED'
  | 'INSECURE_CONTEXT'
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'INVALID_COORDINATES'
  | 'UNKNOWN_ERROR';

export interface GeolocationError {
  code: GeolocationErrorCode;
  message: string;
}

export interface DevicePosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

interface GeolocationState {
  status: GeolocationStatus;
  position: DevicePosition | null;
  error: GeolocationError | null;
}

export interface UseGeolocationResult {
  status: GeolocationStatus;

  position: DevicePosition | null;

  error: GeolocationError | null;

  isSupported: boolean;
  isSecureContext: boolean;

  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;

  requestLocation: (
    options?: PositionOptions,
  ) => Promise<DevicePosition | null>;

  cancel: () => void;

  reset: () => void;

  toSelectedLocation: (
    position: DevicePosition,
    displayName?: string,
  ) => SelectedLocation;
}

// ============================================
// DEFAULT CONFIGURATION
// ============================================

const DEFAULT_POSITION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 20_000,
  maximumAge: 30_000,
};

function createInitialState(): GeolocationState {
  return {
    status: 'idle',
    position: null,
    error: null,
  };
}

// ============================================
// BROWSER CAPABILITIES
// ============================================

function supportsGeolocation(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'geolocation' in navigator
  );
}

function hasSecureContext(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true
  );
}

// ============================================
// ERROR HANDLING
// ============================================

function mapGeolocationError(
  error: GeolocationPositionError,
): GeolocationError {
  switch (error.code) {
    case 1:
      return {
        code: 'PERMISSION_DENIED',
        message:
          'Location permission was denied. You can enter an address instead.',
      };

    case 2:
      return {
        code: 'POSITION_UNAVAILABLE',
        message:
          'Your current location could not be determined.',
      };

    case 3:
      return {
        code: 'TIMEOUT',
        message:
          'Location request timed out. Please try again.',
      };

    default:
      return {
        code: 'UNKNOWN_ERROR',
        message:
          'An unexpected location error occurred.',
      };
  }
}

// ============================================
// LOCATION CONVERSION
// ============================================

export function devicePositionToSelectedLocation(
  position: DevicePosition,
  displayName = 'Current location',
): SelectedLocation {
  if (
    !isValidLocationCoordinates(
      position.latitude,
      position.longitude,
    )
  ) {
    throw new Error(
      'Invalid device location coordinates.',
    );
  }

  return {
    id: `gps:${position.timestamp}`,

    displayName,

    latitude: position.latitude,
    longitude: position.longitude,

    countryCode: null,

    source: 'gps',

    postcode: null,
    city: null,
    street: null,
    houseNumber: null,

    provider: null,
  };
}

// ============================================
// GEOLOCATION HOOK
// ============================================

export function useGeolocation(): UseGeolocationResult {
  const [state, setState] =
    useState<GeolocationState>(
      createInitialState,
    );

  const mountedRef = useRef(true);

  const requestIdRef = useRef(0);

  const pendingCancelRef =
    useRef<(() => void) | null>(null);

  const isSupported =
    supportsGeolocation();

  const isSecureContext =
    hasSecureContext();

  // ==========================================
  // COMPONENT LIFECYCLE
  // ==========================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;

      pendingCancelRef.current?.();
      pendingCancelRef.current = null;
    };
  }, []);

  // ==========================================
  // CANCEL ACTIVE REQUEST
  // ==========================================

  const cancel = useCallback(() => {
    requestIdRef.current += 1;

    pendingCancelRef.current?.();
    pendingCancelRef.current = null;

    if (mountedRef.current) {
      setState((previous) => ({
        ...previous,
        status:
          previous.status === 'loading'
            ? 'idle'
            : previous.status,
      }));
    }
  }, []);

  // ==========================================
  // REQUEST CURRENT LOCATION
  // ==========================================

  const requestLocation = useCallback(
    (
      options: PositionOptions = {},
    ): Promise<DevicePosition | null> => {
      if (!mountedRef.current) {
        return Promise.resolve(null);
      }

      const requestId =
        ++requestIdRef.current;

      pendingCancelRef.current?.();
      pendingCancelRef.current = null;

      if (!supportsGeolocation()) {
        setState({
          status: 'error',
          position: null,
          error: {
            code: 'NOT_SUPPORTED',
            message:
              'Geolocation is not supported by this browser.',
          },
        });

        return Promise.resolve(null);
      }

      if (!hasSecureContext()) {
        setState({
          status: 'error',
          position: null,
          error: {
            code: 'INSECURE_CONTEXT',
            message:
              'Location access requires a secure HTTPS connection.',
          },
        });

        return Promise.resolve(null);
      }

      setState({
        status: 'loading',
        position: null,
        error: null,
      });

      return new Promise<DevicePosition | null>(
        (resolve) => {
          const isCurrentRequest = () =>
            mountedRef.current &&
            requestId === requestIdRef.current;

          const finish = (
            position: DevicePosition | null,
          ) => {
            if (
              requestId === requestIdRef.current
            ) {
              pendingCancelRef.current = null;
            }

            resolve(position);
          };

          const fail = (
            error: GeolocationError,
          ) => {
            if (isCurrentRequest()) {
              setState({
                status: 'error',
                position: null,
                error,
              });
            }

            finish(null);
          };

          pendingCancelRef.current = () => {
            resolve(null);
          };

          try {
            navigator.geolocation.getCurrentPosition(
              (result) => {
                if (!isCurrentRequest()) {
                  finish(null);
                  return;
                }

                const {
                  latitude,
                  longitude,
                  accuracy,
                } = result.coords;

                if (
                  !isValidLocationCoordinates(
                    latitude,
                    longitude,
                  ) ||
                  !Number.isFinite(accuracy) ||
                  accuracy < 0
                ) {
                  fail({
                    code: 'INVALID_COORDINATES',
                    message:
                      'The device returned invalid location data.',
                  });

                  return;
                }

                const position: DevicePosition = {
                  latitude,
                  longitude,
                  accuracy,
                  timestamp: result.timestamp,
                };

                setState({
                  status: 'success',
                  position,
                  error: null,
                });

                finish(position);
              },

              (error) => {
                fail(
                  mapGeolocationError(error),
                );
              },

              {
                ...DEFAULT_POSITION_OPTIONS,
                ...options,
              },
            );
          } catch {
            fail({
              code: 'UNKNOWN_ERROR',
              message:
                'Unable to request the current location.',
            });
          }
        },
      );
    },
    [],
  );

  // ==========================================
  // RESET
  // ==========================================

  const reset = useCallback(() => {
    requestIdRef.current += 1;

    pendingCancelRef.current?.();
    pendingCancelRef.current = null;

    if (mountedRef.current) {
      setState(createInitialState());
    }
  }, []);

  // ==========================================
  // SELECTED LOCATION CONVERSION
  // ==========================================

  const toSelectedLocation = useCallback(
    (
      position: DevicePosition,
      displayName?: string,
    ): SelectedLocation =>
      devicePositionToSelectedLocation(
        position,
        displayName,
      ),
    [],
  );

  // ==========================================
  // PUBLIC HOOK CONTRACT
  // ==========================================

  return {
    status: state.status,

    position: state.position,

    error: state.error,

    isSupported,
    isSecureContext,

    isLoading: state.status === 'loading',
    isSuccess: state.status === 'success',
    isError: state.status === 'error',

    requestLocation,

    cancel,
    reset,

    toSelectedLocation,
  };
}
