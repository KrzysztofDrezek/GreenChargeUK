import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ApiClientError,
} from '../services/api.client';
import {
  journeyApi,
} from '../services/journey.api';
import {
  JOURNEY_LIMITS,
  JOURNEY_DEFAULTS,
  createDefaultJourneyForm,
  createDefaultJourneyDeparture,
} from '../types/journey.types';
import type {
  JourneyFormValues,
  JourneyVehicle,
  JourneyPreferences,
  JourneyPlanRequest,
  JourneyPlanResponse,
  JourneyRequestStatus,
  JourneyValidationIssue,
  JourneyWaypointInput,
} from '../types/journey.types';
import { hasSavedVehiclePreferences, loadVehiclePreferences } from '../utils/vehicle.storage';
import { journeyStorage } from '../services/journey.storage';
import type { SavedJourney, JourneyStorageData, JourneyStorageResult } from '../services/journey.storage';
import type {
  SelectedLocation,
} from '../types/geocoding.types';
// PUBLIC OPTIONS
export interface UseJourneyPlannerOptions {
  preferredOperators?: readonly string[];
  initialForm?: JourneyFormValues;
}
// INTERNAL REQUEST STATE
interface JourneyPlannerState {
  status: JourneyRequestStatus;
  data: JourneyPlanResponse | null;
  error: ApiClientError | null;
  validationIssues: JourneyValidationIssue[];
  lastRequest: JourneyPlanRequest | null;
  submittedFormSignature: string | null;
  startedAt: number | null;
  completedAt: number | null;
}
// PUBLIC HOOK RESULT
export interface UseJourneyPlannerResult {
  savedJourneys: readonly SavedJourney[];
  activeJourneyId: string | null;
  storageError: string | null;
  openSavedJourney: (journey: SavedJourney) => boolean;
  deleteSavedJourney: (journeyId: string) => boolean;
  form: JourneyFormValues;
  data: JourneyPlanResponse | null;
  status: JourneyRequestStatus;
  error: ApiClientError | null;
  validationIssues: JourneyValidationIssue[];
  lastRequest: JourneyPlanRequest | null;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
  isStale: boolean;
  hasResult: boolean;
  canPlan: boolean;
  canRetry: boolean;
  canAddWaypoint: boolean;
  startedAt: number | null;
  completedAt: number | null;
  executionTimeMs: number | null;
  setOrigin: (
    location: SelectedLocation | null,
  ) => void;
  setDestination: (
    location: SelectedLocation | null,
  ) => void;
  swapLocations: () => void;
  setDepartureAt: (
    departureAt: string,
  ) => void;
  updateVehicle: (
    updates: Partial<JourneyVehicle>,
  ) => void;
  updatePreferences: (
    updates: Partial<JourneyPreferences>,
  ) => void;
  addWaypoint: () => void;
  removeWaypoint: (
    waypointId: string,
  ) => void;
  updateWaypointLocation: (
    waypointId: string,
    location: SelectedLocation | null,
  ) => void;
  updateWaypointDuration: (
    waypointId: string,
    durationMinutes: number,
  ) => void;
  moveWaypoint: (
    waypointId: string,
    direction: 'up' | 'down',
  ) => void;
  setPreferredOperators: (
    operators: readonly string[],
  ) => void;
  replaceForm: (
    form: JourneyFormValues,
  ) => void;
  validate: () => JourneyValidationIssue[];
  plan: () => Promise<
    JourneyPlanResponse | null
  >;
  retry: () => Promise<
    JourneyPlanResponse | null
  >;
  cancel: () => void;
  clearResult: () => void;
  resetDeparture: () => void;
  reset: () => void;
}
// INITIAL REQUEST STATE
function createInitialState():
  JourneyPlannerState {
  return {
    status: 'idle',
    data: null,
    error: null,
    validationIssues: [],
    lastRequest: null,
    submittedFormSignature: null,
    startedAt: null,
    completedAt: null,
  };
}
// FORM HELPERS
function stateFromSavedJourney(journey: SavedJourney): JourneyPlannerState {
  return {
    ...createInitialState(),
    status: 'success',
    data: journey.plan,
    submittedFormSignature: getFormSignature(journey.form),
  };
}
function getFormSignature(
  form: JourneyFormValues,
): string {
  return JSON.stringify(form);
}
function cloneForm(
  form: JourneyFormValues,
): JourneyFormValues {
  return {
    ...form,
    origin: form.origin
      ? { ...form.origin }
      : null,
    destination: form.destination
      ? { ...form.destination }
      : null,
    waypoints: form.waypoints.map(
      (waypoint) => ({
        ...waypoint,
        location: waypoint.location
          ? { ...waypoint.location }
          : null,
      }),
    ),
    vehicle: {
      ...form.vehicle,
      connectorTypes: [
        ...form.vehicle.connectorTypes,
      ],
    },
    preferences: {
      ...form.preferences,
      preferredOperators: [
        ...(form.preferences.preferredOperators ?? []),
      ],
    },
  };
}
function createJourneyFormWithVehiclePreferences(
  operators?: readonly string[],
): JourneyFormValues {
  const form = createDefaultJourneyForm(operators);
  if (!hasSavedVehiclePreferences()) {
    return form;
  }
  const saved = loadVehiclePreferences();
  const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value));
  const vehicle: JourneyVehicle = {
    ...form.vehicle,
    batteryCapacityKwh: clamp(saved.batteryCapacityKwh,
      JOURNEY_LIMITS.minimumBatteryCapacityKwh, JOURNEY_LIMITS.maximumBatteryCapacityKwh),
    estimatedRangeKm: clamp(saved.batteryCapacityKwh / saved.consumptionKwhPer100Km * 100,
      JOURNEY_LIMITS.minimumEstimatedRangeKm, JOURNEY_LIMITS.maximumEstimatedRangeKm),
    maximumChargingPowerKw: clamp(saved.maximumChargingPowerKw,
      JOURNEY_LIMITS.minimumVehicleChargingPowerKw, JOURNEY_LIMITS.maximumVehicleChargingPowerKw),
    chargingEfficiencyPercentage: clamp(saved.chargingEfficiencyPercentage,
      JOURNEY_LIMITS.minimumChargingEfficiencyPercentage, JOURNEY_LIMITS.maximumChargingEfficiencyPercentage),
    minimumSocPercentage: clamp(saved.minimumArrivalSocPercentage,
      JOURNEY_LIMITS.minimumReservePercentage, JOURNEY_LIMITS.maximumReservePercentage),
    targetSocPercentage: clamp(saved.targetChargingSocPercentage,
      JOURNEY_LIMITS.minimumTargetSocPercentage, JOURNEY_LIMITS.maximumTargetSocPercentage),
  };
  return {
    ...form,
    vehicle,
    preferences: {
      ...form.preferences,
      minimumChargingPowerKw: Math.min(
        form.preferences.minimumChargingPowerKw ?? JOURNEY_DEFAULTS.minimumChargingPowerKw,
        vehicle.maximumChargingPowerKw,
      ),
    },
  };
}

function normaliseOperators(
  operators: readonly string[],
): string[] {
  return [
    ...new Set(
      operators
        .map((operator) => operator.trim())
        .filter(Boolean),
    ),
  ].slice(0, 50);
}
function createWaypoint(
  id: string,
): JourneyWaypointInput {
  return {
    id,
    location: null,
    stopDurationMinutes: 0,
  };
}
// ERROR NORMALISATION
function normaliseJourneyError(
  error: unknown,
): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }
  return new ApiClientError(
    'JOURNEY_CLIENT_ERROR',
    'The journey could not be planned. Please try again.',
    0,
  );
}
// MAIN HOOK
export function useJourneyPlanner(
  options: UseJourneyPlannerOptions = {},
): UseJourneyPlannerResult {
  const [initial] = useState(() => {
    const storage = journeyStorage.load();
    const active = storage.success
      ? storage.data.journeys.find((item) => item.id === storage.data.activeJourneyId)
      : undefined;
    return { storage, active: options.initialForm ? undefined : active };
  });
  const [savedData, setSavedData] = useState<JourneyStorageData>(() =>
    initial.storage.success ? initial.storage.data : {
      version: 1, activeJourneyId: null, journeys: [],
    },
  );
  const [storageError, setStorageError] = useState<string | null>(
    initial.storage.success ? null : initial.storage.error,
  );
  const [form, setForm] = useState<JourneyFormValues>(() =>
    initial.active ? cloneForm(initial.active.form) :
      options.initialForm ? cloneForm(options.initialForm) :
        createJourneyFormWithVehiclePreferences(options.preferredOperators),
  );
  const [state, setState] = useState<JourneyPlannerState>(() =>
    initial.active ? stateFromSavedJourney(initial.active) : createInitialState(),
  );
  const formRef = useRef(form);
  const stateRef = useRef(state);
  const controllerRef =
    useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const waypointIdRef = useRef(0);
  const preferredOperatorsRef = useRef(
    options.preferredOperators ?? [],
  );
  // STATE SYNCHRONISATION
  const applyStorageResult = useCallback((result: JourneyStorageResult): boolean => {
    if (!result.success) {
      setStorageError(result.error);
      return false;
    }
    setSavedData(result.data);
    setStorageError(null);
    return true;
  }, []);
  const commitState = useCallback(
    (
      updater: (
        previous: JourneyPlannerState,
      ) => JourneyPlannerState,
    ): void => {
      const nextState = updater(
        stateRef.current,
      );
      stateRef.current = nextState;
      setState(nextState);
    },
    [],
  );
  const commitForm = useCallback(
    (
      updater: (
        previous: JourneyFormValues,
      ) => JourneyFormValues,
    ): void => {
      const nextForm = updater(
        formRef.current,
      );
      formRef.current = nextForm;
      setForm(nextForm);
      commitState((previous) => {
        if (previous.status === 'loading') {
          return previous;
        }
        return {
          ...previous,
          error: null,
          validationIssues: [],
          status: previous.data
            ? 'success'
            : 'idle',
        };
      });
    },
    [commitState],
  );
  // CLEANUP
  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, []);
  useEffect(() => {
    preferredOperatorsRef.current =
      options.preferredOperators ?? [];
  }, [options.preferredOperators]);
  // ORIGIN AND DESTINATION
  const setOrigin = useCallback(
    (
      location: SelectedLocation | null,
    ): void => {
      commitForm((previous) => ({
        ...previous,
        origin: location,
      }));
    },
    [commitForm],
  );
  const setDestination = useCallback(
    (
      location: SelectedLocation | null,
    ): void => {
      commitForm((previous) => ({
        ...previous,
        destination: location,
      }));
    },
    [commitForm],
  );
  const swapLocations = useCallback(
    (): void => {
      commitForm((previous) => ({
        ...previous,
        origin: previous.destination,
        destination: previous.origin,
      }));
    },
    [commitForm],
  );
  // DEPARTURE
  const setDepartureAt = useCallback(
    (departureAt: string): void => {
      commitForm((previous) => ({
        ...previous,
        departureAt,
      }));
    },
    [commitForm],
  );
  const resetDeparture = useCallback(
    (): void => {
      setDepartureAt(
        createDefaultJourneyDeparture(),
      );
    },
    [setDepartureAt],
  );
  // VEHICLE CONFIGURATION
  const updateVehicle = useCallback(
    (
      updates: Partial<JourneyVehicle>,
    ): void => {
      commitForm((previous) => {
        const vehicle = {
          ...previous.vehicle,
          ...updates,
        };
        if (updates.connectorTypes) {
          vehicle.connectorTypes = [
            ...new Set(
              updates.connectorTypes,
            ),
          ];
        }
        let preferences =
          previous.preferences;
        const minimumPower =
          preferences.minimumChargingPowerKw ??
          JOURNEY_DEFAULTS.minimumChargingPowerKw;
        if (
          Number.isFinite(
            vehicle.maximumChargingPowerKw,
          ) &&
          vehicle.maximumChargingPowerKw >= 0 &&
          minimumPower >
            vehicle.maximumChargingPowerKw
        ) {
          preferences = {
            ...preferences,
            minimumChargingPowerKw:
              vehicle.maximumChargingPowerKw,
          };
        }
        return {
          ...previous,
          vehicle,
          preferences,
        };
      });
    },
    [commitForm],
  );
  // JOURNEY PREFERENCES
  const updatePreferences = useCallback(
    (
      updates: Partial<JourneyPreferences>,
    ): void => {
      commitForm((previous) => ({
        ...previous,
        preferences: {
          ...previous.preferences,
          ...updates,
          preferredOperators:
            updates.preferredOperators
              ? normaliseOperators(
                  updates.preferredOperators,
                )
              : previous.preferences.preferredOperators,
        },
      }));
    },
    [commitForm],
  );
  const setPreferredOperators = useCallback(
    (
      operators: readonly string[],
    ): void => {
      const preferredOperators =
        normaliseOperators(operators);
      commitForm((previous) => ({
        ...previous,
        preferences: {
          ...previous.preferences,
          preferredOperators,
          preferredOperatorsOnly:
            preferredOperators.length > 0 &&
            (
              previous.preferences.preferredOperatorsOnly ??
              false
            ),
        },
      }));
    },
    [commitForm],
  );
  // ADD WAYPOINT
  const addWaypoint = useCallback(
    (): void => {
      if (
        formRef.current.waypoints.length >=
        JOURNEY_LIMITS.maximumWaypoints
      ) {
        return;
      }
      let id: string;
      do {
        waypointIdRef.current += 1;
        id = `waypoint-${waypointIdRef.current}`;
      } while (
        formRef.current.waypoints.some(
          (waypoint) => waypoint.id === id,
        )
      );
      commitForm((previous) => ({
        ...previous,
        waypoints: [
          ...previous.waypoints,
          createWaypoint(id),
        ],
      }));
    },
    [commitForm],
  );
  // REMOVE WAYPOINT
  const removeWaypoint = useCallback(
    (waypointId: string): void => {
      commitForm((previous) => ({
        ...previous,
        waypoints: previous.waypoints.filter(
          (waypoint) =>
            waypoint.id !== waypointId,
        ),
      }));
    },
    [commitForm],
  );
  // UPDATE WAYPOINT LOCATION
  const updateWaypointLocation = useCallback(
    (
      waypointId: string,
      location: SelectedLocation | null,
    ): void => {
      commitForm((previous) => ({
        ...previous,
        waypoints: previous.waypoints.map(
          (waypoint) =>
            waypoint.id === waypointId
              ? {
                  ...waypoint,
                  location,
                }
              : waypoint,
        ),
      }));
    },
    [commitForm],
  );
  // UPDATE WAYPOINT DURATION
  const updateWaypointDuration = useCallback(
    (
      waypointId: string,
      durationMinutes: number,
    ): void => {
      commitForm((previous) => ({
        ...previous,
        waypoints: previous.waypoints.map(
          (waypoint) =>
            waypoint.id === waypointId
              ? {
                  ...waypoint,
                  stopDurationMinutes:
                    durationMinutes,
                }
              : waypoint,
        ),
      }));
    },
    [commitForm],
  );
  // REORDER WAYPOINTS
  const moveWaypoint = useCallback(
    (
      waypointId: string,
      direction: 'up' | 'down',
    ): void => {
      commitForm((previous) => {
        const currentIndex =
          previous.waypoints.findIndex(
            (waypoint) =>
              waypoint.id === waypointId,
          );
        if (currentIndex < 0) {
          return previous;
        }
        const targetIndex =
          direction === 'up'
            ? currentIndex - 1
            : currentIndex + 1;
        if (
          targetIndex < 0 ||
          targetIndex >= previous.waypoints.length
        ) {
          return previous;
        }
        const waypoints = [
          ...previous.waypoints,
        ];
        const current =
          waypoints[currentIndex];
        const target =
          waypoints[targetIndex];
        if (!current || !target) {
          return previous;
        }
        waypoints[currentIndex] = target;
        waypoints[targetIndex] = current;
        return {
          ...previous,
          waypoints,
        };
      });
    },
    [commitForm],
  );
  // REPLACE FORM
  const replaceForm = useCallback(
    (nextForm: JourneyFormValues): void => {
      commitForm(
        () => cloneForm(nextForm),
      );
    },
    [commitForm],
  );
  // VALIDATE CURRENT FORM
  const validate = useCallback(
    (): JourneyValidationIssue[] => {
      const issues =
        journeyApi.validateForm(
          formRef.current,
        );
      commitState((previous) => ({
        ...previous,
        validationIssues: issues,
      }));
      return issues;
    },
    [commitState],
  );
  // EXECUTE JOURNEY REQUEST
  const execute = useCallback(
    async (
      request: JourneyPlanRequest,
      submittedForm: JourneyFormValues,
    ): Promise<JourneyPlanResponse | null> => {
      if (controllerRef.current) {
        return null;
      }
      const controller =
        new AbortController();
      const requestId =
        ++requestIdRef.current;
      const startedAt = Date.now();
      controllerRef.current = controller;
      commitState((previous) => ({
        ...previous,
        status: 'loading',
        error: null,
        validationIssues: [],
        lastRequest: request,
        startedAt,
        completedAt: null,
      }));
      try {
        const data =
          await journeyApi.planJourney(
            request,
            {
              signal: controller.signal,
            },
          );
        if (
          controller.signal.aborted ||
          requestId !== requestIdRef.current
        ) {
          return null;
        }
        commitState(() => ({
          status: 'success',
          data,
          error: null,
          validationIssues: [],
          lastRequest: request,
          submittedFormSignature: getFormSignature(submittedForm),
          startedAt,
          completedAt: Date.now(),
        }));
        const saved = journeyStorage.save(submittedForm, data);
        applyStorageResult(saved);
        return data;
      } catch (error: unknown) {
        if (
          controller.signal.aborted ||
          requestId !== requestIdRef.current
        ) {
          return null;
        }
        const apiError =
          normaliseJourneyError(error);
        commitState((previous) => ({
          ...previous,
          status: 'error',
          error: apiError,
          validationIssues:
            apiError.details,
          completedAt: Date.now(),
        }));
        return null;
      } finally {
        if (
          requestId === requestIdRef.current
        ) {
          controllerRef.current = null;
        }
      }
    },
    [commitState, applyStorageResult],
  );
  // PLAN CURRENT JOURNEY
  const plan = useCallback(
    async (): Promise<JourneyPlanResponse | null> => {
      if (controllerRef.current) {
        return null;
      }
      const currentForm = cloneForm(
        formRef.current,
      );
      let request: JourneyPlanRequest;
      try {
        request =
          journeyApi.buildRequest(currentForm);
      } catch (error: unknown) {
        const apiError =
          normaliseJourneyError(error);
        commitState((previous) => ({
          ...previous,
          status: 'error',
          error: apiError,
          validationIssues:
            apiError.details,
        }));
        return null;
      }
      return execute(
        request,
        currentForm,
      );
    },
    [
      commitState,
      execute,
    ],
  );
  // RETRY
  const retry = useCallback(
    async (): Promise<JourneyPlanResponse | null> => {
      return plan();
    },
    [plan],
  );
  // CANCEL ACTIVE REQUEST
  const cancel = useCallback(
    (): void => {
      if (!controllerRef.current) {
        return;
      }
      requestIdRef.current += 1;
      controllerRef.current.abort();
      controllerRef.current = null;
      commitState((previous) => ({
        ...previous,
        status: previous.data
          ? 'success'
          : 'idle',
        error: null,
        validationIssues: [],
        completedAt: Date.now(),
      }));
    },
    [commitState],
  );
  // CLEAR RESULT
  const openSavedJourney = useCallback((journey: SavedJourney): boolean => {
    if (controllerRef.current) return false;
    if (!applyStorageResult(journeyStorage.setActive(journey.id))) return false;
    commitForm(() => cloneForm(journey.form));
    commitState(() => stateFromSavedJourney(journey));
    return true;
  }, [applyStorageResult, commitForm, commitState]);
  const deleteSavedJourney = useCallback((journeyId: string): boolean => {
    if (controllerRef.current) return false;
    const result = journeyStorage.remove(journeyId);
    if (!applyStorageResult(result)) return false;
    if (savedData.activeJourneyId === journeyId) {
      commitState(() => createInitialState());
    }
    return true;
  }, [applyStorageResult, savedData.activeJourneyId, commitState]);
  const clearResult = useCallback(
    (): void => {
      cancel();
      applyStorageResult(journeyStorage.setActive(null));
      commitState(
        () => createInitialState(),
      );
    },
    [
      cancel,
      commitState,
      applyStorageResult,
    ],
  );
  // RESET COMPLETE PLANNER
  const reset = useCallback(
    (): void => {
      cancel();
      applyStorageResult(journeyStorage.setActive(null));
      waypointIdRef.current = 0;
      commitForm(
        () =>
          createJourneyFormWithVehiclePreferences(
            preferredOperatorsRef.current,
          ),
      );
      commitState(
        () => createInitialState(),
      );
    },
    [
      cancel,
      commitForm,
      commitState,
      applyStorageResult,
    ],
  );
  // DERIVED STATE
  const isLoading =
    state.status === 'loading';
  const isStale =
    state.data !== null &&
    state.submittedFormSignature !==
      getFormSignature(form);
  const canPlan =
    !isLoading &&
    form.origin !== null &&
    form.destination !== null &&
    form.waypoints.every(
      (waypoint) =>
        waypoint.location !== null,
    );
  const executionTimeMs =
    state.startedAt !== null &&
    state.completedAt !== null
      ? Math.max(
          0,
          state.completedAt -
            state.startedAt,
        )
      : null;
  // PUBLIC RESULT
  return {
    savedJourneys: savedData.journeys,
    activeJourneyId: savedData.activeJourneyId,
    storageError,
    openSavedJourney,
    deleteSavedJourney,
    form,
    data: state.data,
    status: state.status,
    error: state.error,
    validationIssues:
      state.validationIssues,
    lastRequest: state.lastRequest,
    isLoading,
    isSuccess:
      state.status === 'success',
    isError:
      state.status === 'error',
    isStale,
    hasResult:
      state.data !== null,
    canPlan,
    canRetry:
      state.status === 'error' &&
      canPlan,
    canAddWaypoint:
      form.waypoints.length <
      JOURNEY_LIMITS.maximumWaypoints,
    startedAt: state.startedAt,
    completedAt: state.completedAt,
    executionTimeMs,
    setOrigin,
    setDestination,
    swapLocations,
    setDepartureAt,
    updateVehicle,
    updatePreferences,
    addWaypoint,
    removeWaypoint,
    updateWaypointLocation,
    updateWaypointDuration,
    moveWaypoint,
    setPreferredOperators,
    replaceForm,
    validate,
    plan,
    retry,
    cancel,
    clearResult,
    resetDeparture,
    reset,
  };
}
