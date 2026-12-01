
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { ApiClientError } from '../services/api.client';
import { reservationApi } from '../services/reservation.api';

import {
  getOrCreateReservationOwner,
  isReservationOwnerStorageEvent,
  readReservationOwnerToken,
} from '../services/reservationOwner.storage';

import {
  getReservationErrorMessage,
} from '../utils/reservation.utils';

import type {
  CreateReservationRequest,
  DemoReservation,
  ReservationListQuery,
  ReservationListResponse,
  ReservationAvailabilityQuery,
  ReservationAvailabilityResponse,
  ReservationOwnerResult,
  ReservationRequestStatus,
} from '../types/reservation.types';

// ============================================
// SHARED REQUEST STATE
// ============================================

interface QueryState<T> {
  key: string;
  data: T | null;
  status: ReservationRequestStatus;
  error: string | null;
}

function createQueryState<T>(
  key = '',
): QueryState<T> {
  return {
    key,
    data: null,
    status: 'idle',
    error: null,
  };
}

function isAborted(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    error.isAborted
  );
}

// ============================================
// ANONYMOUS OWNER
// ============================================

export function useReservationOwner() {
  const [owner, setOwner] =
    useState<ReservationOwnerResult>(() => {
      const token = readReservationOwnerToken();

      return token
        ? { token, status: 'available' }
        : { token: null, status: 'unavailable' };
    });

  const refresh = useCallback(() => {
    const result = getOrCreateReservationOwner();

    setOwner(result);

    return result;
  }, []);

  useEffect(() => {
    const initialise = () => {
      refresh();
    };

    const handleStorage = (
      event: StorageEvent,
    ): void => {
      if (isReservationOwnerStorageEvent(event)) {
        const token = readReservationOwnerToken();

        setOwner(
          token
            ? { token, status: 'available' }
            : { token: null, status: 'unavailable' },
        );
      }
    };

    window.addEventListener(
      'storage',
      handleStorage,
    );

    const timer = window.setTimeout(initialise, 0);

    return () => {
      window.clearTimeout(timer);

      window.removeEventListener(
        'storage',
        handleStorage,
      );
    };
  }, [refresh]);

  return {
    owner,
    ownerToken: owner.token,
    ownerAvailable: owner.status === 'available',
    refresh,
  };
}

// ============================================
// OWN RESERVATIONS
// ============================================

export function useReservationList(
  ownerToken: string | null,
  query: ReservationListQuery = {},
) {
  const [revision, setRevision] = useState(0);

  const {
    status,
    upcomingOnly,
    limit = 20,
    offset = 0,
  } = query;

  const key = JSON.stringify([
    ownerToken,
    status,
    upcomingOnly,
    limit,
    offset,
    revision,
  ]);

  const [state, setState] =
    useState<QueryState<ReservationListResponse>>(
      createQueryState,
    );

  useEffect(() => {
    if (!ownerToken) {
      return;
    }

    const controller = new AbortController();

    let active = true;

    void reservationApi.getAll(
      {
        status,
        upcomingOnly,
        limit,
        offset,
      },
      {
        ownerToken,
        signal: controller.signal,
      },
    ).then((data) => {
      if (!active) {
        return;
      }

      setState({
        key,
        data,
        status: 'success',
        error: null,
      });
    }).catch((error: unknown) => {
      if (!active || isAborted(error)) {
        return;
      }

      setState({
        key,
        data: null,
        status: 'error',
        error: getReservationErrorMessage(error),
      });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    key,
    ownerToken,
    status,
    upcomingOnly,
    limit,
    offset,
  ]);

  const refresh = useCallback(() => {
    setRevision((previous) => previous + 1);
  }, []);

  const current =
    ownerToken && state.key === key
      ? state
      : null;

  const requestStatus: ReservationRequestStatus =
    !ownerToken
      ? 'idle'
      : current?.status ?? 'loading';

  return {
    data: current?.data ?? null,
    reservations: current?.data?.reservations ?? [],
    total: current?.data?.total ?? 0,
    status: requestStatus,
    error: current?.error ?? null,
    isLoading: requestStatus === 'loading',
    isError: requestStatus === 'error',
    refresh,
  };
}

// ============================================
// PUBLIC STATION AVAILABILITY
// ============================================

export function useReservationAvailability(
  query: ReservationAvailabilityQuery | null,
) {
  const [revision, setRevision] = useState(0);

  const chargerId = query?.chargerId ?? null;
  const from = query?.from ?? null;
  const to = query?.to ?? null;

  const key = JSON.stringify([
    chargerId,
    from,
    to,
    revision,
  ]);

  const [state, setState] =
    useState<QueryState<ReservationAvailabilityResponse>>(
      createQueryState,
    );

  const enabled = Boolean(
    chargerId && from && to,
  );

  useEffect(() => {
    if (!chargerId || !from || !to) {
      return;
    }

    const controller = new AbortController();

    let active = true;

    void reservationApi.getAvailability(
      {
        chargerId,
        from,
        to,
      },
      {
        signal: controller.signal,
      },
    ).then((data) => {
      if (!active) {
        return;
      }

      setState({
        key,
        data,
        status: 'success',
        error: null,
      });
    }).catch((error: unknown) => {
      if (!active || isAborted(error)) {
        return;
      }

      setState({
        key,
        data: null,
        status: 'error',
        error: getReservationErrorMessage(error),
      });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    key,
    chargerId,
    from,
    to,
  ]);

  const refresh = useCallback(() => {
    setRevision((previous) => previous + 1);
  }, []);

  const current =
    enabled && state.key === key
      ? state
      : null;

  const status: ReservationRequestStatus =
    !enabled
      ? 'idle'
      : current?.status ?? 'loading';

  return {
    data: current?.data ?? null,
    status,
    error: current?.error ?? null,
    isLoading: status === 'loading',
    isError: status === 'error',
    isAvailable: status === 'success',
    refresh,
  };
}

// ============================================
// RESERVATION MUTATIONS
// ============================================

type MutationAction = 'create' | 'cancel';

interface MutationState {
  action: MutationAction | null;
  status: ReservationRequestStatus;
  data: DemoReservation | null;
  error: string | null;
  errorCode: string | null;
}

function createMutationState(): MutationState {
  return {
    action: null,
    status: 'idle',
    data: null,
    error: null,
    errorCode: null,
  };
}

interface MutationOptions {
  ownerToken: string | null;
  onSettled?: () => void;
}

export function useReservationMutations({
  ownerToken,
  onSettled,
}: MutationOptions) {
  const [state, setState] =
    useState<MutationState>(createMutationState);

  const busyRef = useRef(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const execute = useCallback(
    async (
      action: MutationAction,
      operation: (
        token: string,
      ) => Promise<DemoReservation>,
    ): Promise<DemoReservation | null> => {
      if (busyRef.current) {
        return null;
      }

      const currentOwner = getOrCreateReservationOwner();

      if (
        !ownerToken ||
        currentOwner.status !== 'available' ||
        currentOwner.token !== ownerToken
      ) {
        setState({
          action,
          status: 'error',
          data: null,
          error: 'Your local reservation identity has changed or is unavailable. Refresh the page before continuing.',
          errorCode: 'INVALID_OWNER_TOKEN',
        });

        return null;
      }

      busyRef.current = true;

      setState({
        action,
        status: 'loading',
        data: null,
        error: null,
        errorCode: null,
      });

      try {
        const reservation = await operation(ownerToken);

        if (
          mountedRef.current &&
          readReservationOwnerToken() === ownerToken
        ) {
          setState({
            action,
            status: 'success',
            data: reservation,
            error: null,
            errorCode: null,
          });

          return reservation;
        }

        if (mountedRef.current) {
          setState(createMutationState());
        }

        return null;
      } catch (error: unknown) {
        if (mountedRef.current) {
          if (readReservationOwnerToken() !== ownerToken) {
            setState(createMutationState());
          } else {
            setState({
              action,
              status: 'error',
              data: null,
              error: getReservationErrorMessage(error),
              errorCode:
                error instanceof ApiClientError
                  ? error.code
                  : null,
            });
          }
        }

        return null;
      } finally {
        busyRef.current = false;

        if (mountedRef.current) {
          onSettled?.();
        }
      }
    },
    [ownerToken, onSettled],
  );

  const create = useCallback(
    (request: CreateReservationRequest) =>
      execute(
        'create',
        (token) =>
          reservationApi.create(request, {
            ownerToken: token,
          }),
      ),
    [execute],
  );

  const cancel = useCallback(
    (reservationId: string) =>
      execute(
        'cancel',
        (token) =>
          reservationApi.cancel(reservationId, {
            ownerToken: token,
          }),
      ),
    [execute],
  );

  const clear = useCallback(() => {
    if (!busyRef.current) {
      setState(createMutationState());
    }
  }, []);

  return {
    ...state,
    isLoading: state.status === 'loading',
    isCreating:
      state.status === 'loading' &&
      state.action === 'create',
    isCancelling:
      state.status === 'loading' &&
      state.action === 'cancel',
    isSuccess: state.status === 'success',
    isError: state.status === 'error',
    create,
    cancel,
    clear,
  };
}

// ============================================
// COMBINED RESERVATION HOOK
// ============================================

interface UseReservationsOptions {
  listQuery?: ReservationListQuery;
  availabilityQuery?: ReservationAvailabilityQuery | null;
}

export function useReservations({
  listQuery = {},
  availabilityQuery = null,
}: UseReservationsOptions = {}) {
  const owner = useReservationOwner();

  const list = useReservationList(
    owner.ownerToken,
    listQuery,
  );

  const availability =
    useReservationAvailability(availabilityQuery);

  const refreshList = list.refresh;
  const refreshAvailability = availability.refresh;

  const refreshAll = useCallback(() => {
    refreshList();
    refreshAvailability();
  }, [
    refreshList,
    refreshAvailability,
  ]);

  const mutations = useReservationMutations({
    ownerToken: owner.ownerToken,
    onSettled: refreshAll,
  });

  return {
    ownerAvailable: owner.ownerAvailable,
    refreshOwner: owner.refresh,
    list,
    availability,
    mutations,
    refreshAll,
    createReservation: mutations.create,
    cancelReservation: mutations.cancel,
    clearMutation: mutations.clear,
    isCreating: mutations.isCreating,
    isCancelling: mutations.isCancelling,
    isMutating: mutations.isLoading,
  };
}
