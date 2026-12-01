
import type {
  JourneyFormValues,
  JourneyPlanResponse,
} from '../types/journey.types';

export const JOURNEY_STORAGE_KEY =
  'greenchargeuk.journeys';

export const JOURNEY_STORAGE_VERSION = 1;
export const MAXIMUM_SAVED_JOURNEYS = 10;

export interface SavedJourney {
  id: string;
  createdAt: string;
  updatedAt: string;
  form: JourneyFormValues;
  plan: JourneyPlanResponse;
}

export interface JourneyStorageData {
  version: number;
  activeJourneyId: string | null;
  journeys: SavedJourney[];
}

export type JourneyStorageResult =
  | {
      success: true;
      data: JourneyStorageData;
    }
  | {
      success: false;
      error: string;
    };

export type SaveJourneyResult =
  | {
      success: true;
      journey: SavedJourney;
      data: JourneyStorageData;
    }
  | {
      success: false;
      error: string;
    };

const STORAGE_UNAVAILABLE =
  'Saved journey storage is unavailable.';

const STORAGE_INVALID =
  'Saved journey data could not be read.';

const STORAGE_WRITE_FAILED =
  'Unable to save journeys. Browser storage may be full or unavailable.';

function createEmptyStorage(): JourneyStorageData {
  return {
    version: JOURNEY_STORAGE_VERSION,
    activeJourneyId: null,
    journeys: [],
  };
}

function getStorage(): Storage | null {
  try {
    return typeof window === 'undefined'
      ? null
      : window.localStorage;
  } catch {
    return null;
  }
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value))
  );
}

function isJourneyForm(
  value: unknown,
): value is JourneyFormValues {
  return (
    isRecord(value) &&
    isRecord(value.origin) &&
    isRecord(value.destination) &&
    isRecord(value.vehicle) &&
    isRecord(value.preferences) &&
    Array.isArray(value.waypoints) &&
    isTimestamp(value.departureAt)
  );
}

function isJourneyPlan(
  value: unknown,
): value is JourneyPlanResponse {
  return (
    isRecord(value) &&
    (
      value.status === 'complete' ||
      value.status === 'partial' ||
      value.status === 'infeasible'
    ) &&
    value.countryCode === 'GB' &&
    isRecord(value.origin) &&
    isRecord(value.destination) &&
    isRecord(value.vehicle) &&
    isRecord(value.batteryModel) &&
    isRecord(value.summary) &&
    isRecord(value.originalRoute) &&
    (
      value.plannedRoute === null ||
      isRecord(value.plannedRoute)
    ) &&
    Array.isArray(value.waypoints) &&
    Array.isArray(value.candidates) &&
    Array.isArray(value.chargingStops) &&
    Array.isArray(value.timeline) &&
    Array.isArray(value.warnings) &&
    isTimestamp(value.calculatedAt) &&
    value.simulatedReservations === true
  );
}

function isSavedJourney(
  value: unknown,
): value is SavedJourney {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    isTimestamp(value.createdAt) &&
    isTimestamp(value.updatedAt) &&
    isJourneyForm(value.form) &&
    isJourneyPlan(value.plan)
  );
}

function isJourneyStorageData(
  value: unknown,
): value is JourneyStorageData {
  return (
    isRecord(value) &&
    value.version === JOURNEY_STORAGE_VERSION &&
    (
      value.activeJourneyId === null ||
      typeof value.activeJourneyId === 'string'
    ) &&
    Array.isArray(value.journeys) &&
    value.journeys.every(isSavedJourney)
  );
}

function normaliseStorage(
  data: JourneyStorageData,
): JourneyStorageData {
  const unique = new Map<string, SavedJourney>();

  for (const journey of data.journeys) {
    const existing = unique.get(journey.id);

    if (
      !existing ||
      Date.parse(journey.updatedAt) >
      Date.parse(existing.updatedAt)
    ) {
      unique.set(journey.id, journey);
    }
  }

  const journeys = [...unique.values()]
    .sort((a, b) =>
      Date.parse(b.updatedAt) -
      Date.parse(a.updatedAt),
    )
    .slice(0, MAXIMUM_SAVED_JOURNEYS);

  const activeJourneyId =
    journeys.some(
      (journey) => journey.id === data.activeJourneyId,
    )
      ? data.activeJourneyId
      : null;

  return {
    version: JOURNEY_STORAGE_VERSION,
    activeJourneyId,
    journeys,
  };
}

export function loadSavedJourneys(): JourneyStorageResult {
  const storage = getStorage();

  if (!storage) {
    return {
      success: false,
      error: STORAGE_UNAVAILABLE,
    };
  }

  try {
    const raw = storage.getItem(JOURNEY_STORAGE_KEY);

    if (raw === null) {
      return {
        success: true,
        data: createEmptyStorage(),
      };
    }

    const parsed: unknown = JSON.parse(raw);

    if (!isJourneyStorageData(parsed)) {
      return {
        success: false,
        error: STORAGE_INVALID,
      };
    }

    return {
      success: true,
      data: normaliseStorage(parsed),
    };
  } catch {
    return {
      success: false,
      error: STORAGE_INVALID,
    };
  }
}

function writeStorage(
  data: JourneyStorageData,
): JourneyStorageResult {
  const storage = getStorage();

  if (!storage) {
    return {
      success: false,
      error: STORAGE_UNAVAILABLE,
    };
  }

  try {
    const normalised = normaliseStorage(data);
    const serialised = JSON.stringify(normalised);

    storage.setItem(
      JOURNEY_STORAGE_KEY,
      serialised,
    );

    if (
      storage.getItem(JOURNEY_STORAGE_KEY) !==
      serialised
    ) {
      return {
        success: false,
        error: STORAGE_WRITE_FAILED,
      };
    }

    return {
      success: true,
      data: normalised,
    };
  } catch {
    return {
      success: false,
      error: STORAGE_WRITE_FAILED,
    };
  }
}

export function getSavedJourney(
  journeyId: string,
): SavedJourney | null {
  const result = loadSavedJourneys();

  if (!result.success) {
    return null;
  }

  return result.data.journeys.find(
    (journey) => journey.id === journeyId,
  ) ?? null;
}

export function getActiveJourney(): SavedJourney | null {
  const result = loadSavedJourneys();

  if (
    !result.success ||
    !result.data.activeJourneyId
  ) {
    return null;
  }

  return result.data.journeys.find(
    (journey) =>
      journey.id === result.data.activeJourneyId,
  ) ?? null;
}

export function saveJourney(
  form: JourneyFormValues,
  plan: JourneyPlanResponse,
  existingJourneyId?: string,
): SaveJourneyResult {
  if (
    !isJourneyForm(form) ||
    !isJourneyPlan(plan)
  ) {
    return {
      success: false,
      error: 'The journey contains invalid data.',
    };
  }

  const current = loadSavedJourneys();

  if (!current.success) {
    return current;
  }

  try {
    const timestamp = new Date().toISOString();

    const existing = existingJourneyId
      ? current.data.journeys.find(
          (journey) => journey.id === existingJourneyId,
        )
      : current.data.journeys.find(
          (journey) =>
            journey.plan.calculatedAt === plan.calculatedAt &&
            JSON.stringify(journey.form) === JSON.stringify(form),
        );

    const journey: SavedJourney = {
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
      form,
      plan,
    };

    const journeys = [
      journey,
      ...current.data.journeys.filter(
        (item) => item.id !== journey.id,
      ),
    ];

    const result = writeStorage({
      version: JOURNEY_STORAGE_VERSION,
      activeJourneyId: journey.id,
      journeys,
    });

    if (!result.success) {
      return result;
    }

    return {
      success: true,
      journey,
      data: result.data,
    };
  } catch {
    return {
      success: false,
      error: STORAGE_WRITE_FAILED,
    };
  }
}

export function setActiveJourney(
  journeyId: string | null,
): JourneyStorageResult {
  const current = loadSavedJourneys();

  if (!current.success) {
    return current;
  }

  if (
    journeyId !== null &&
    !current.data.journeys.some(
      (journey) => journey.id === journeyId,
    )
  ) {
    return {
      success: false,
      error: 'The selected journey no longer exists.',
    };
  }

  return writeStorage({
    ...current.data,
    activeJourneyId: journeyId,
  });
}

export function deleteSavedJourney(
  journeyId: string,
): JourneyStorageResult {
  const current = loadSavedJourneys();

  if (!current.success) {
    return current;
  }

  return writeStorage({
    ...current.data,
    activeJourneyId:
      current.data.activeJourneyId === journeyId
        ? null
        : current.data.activeJourneyId,
    journeys: current.data.journeys.filter(
      (journey) => journey.id !== journeyId,
    ),
  });
}

export function isJourneyStorageEvent(
  event: StorageEvent,
): boolean {
  return (
    event.key === JOURNEY_STORAGE_KEY ||
    event.key === null
  );
}

export const journeyStorage = {
  load: loadSavedJourneys,
  getById: getSavedJourney,
  getActive: getActiveJourney,
  save: saveJourney,
  setActive: setActiveJourney,
  remove: deleteSavedJourney,
  isStorageEvent: isJourneyStorageEvent,
};
