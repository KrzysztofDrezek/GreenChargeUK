
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  JOURNEY_STORAGE_KEY,
  JOURNEY_STORAGE_VERSION,
  MAXIMUM_SAVED_JOURNEYS,
  loadSavedJourneys,
  getSavedJourney,
  getActiveJourney,
  saveJourney,
  setActiveJourney,
  deleteSavedJourney,
  isJourneyStorageEvent,
} from './journey.storage';

import {
  createDefaultJourneyForm,
} from '../types/journey.types';

import type {
  JourneyFormValues,
  JourneyPlanResponse,
} from '../types/journey.types';

const NOW = '2027-01-10T08:00:00.000Z';
const DEPARTURE = '2027-01-11T09:00:00.000Z';

function createForm(): JourneyFormValues {
  return {
    ...createDefaultJourneyForm(),
    departureAt: DEPARTURE,
    origin: {
      id: 'origin-1',
      displayName: 'Dover, United Kingdom',
      latitude: 51.1279,
      longitude: 1.3134,
      countryCode: 'GB',
      source: 'map',
      postcode: null,
      city: 'Dover',
      street: null,
      houseNumber: null,
      provider: null,
    },
    destination: {
      id: 'destination-1',
      displayName: 'Newcastle, United Kingdom',
      latitude: 54.9783,
      longitude: -1.6178,
      countryCode: 'GB',
      source: 'map',
      postcode: null,
      city: 'Newcastle',
      street: null,
      houseNumber: null,
      provider: null,
    },
  };
}

// Minimal fixture for the storage validation contract.
// Journey calculations are tested separately.
function createPlan(
  overrides: Partial<JourneyPlanResponse> = {},
): JourneyPlanResponse {
  const form = createForm();

  const fixture = {
    status: 'complete',
    countryCode: 'GB',
    origin: form.origin,
    destination: form.destination,
    vehicle: form.vehicle,
    batteryModel: {},
    summary: {
      destinationReachable: true,
      reserveMaintained: true,
    },
    originalRoute: {
      geometry: {
        type: 'LineString',
        coordinates: [
          [1.3134, 51.1279],
          [-1.6178, 54.9783],
        ],
      },
    },
    plannedRoute: {
      geometry: {
        type: 'LineString',
        coordinates: [
          [1.3134, 51.1279],
          [-1.6178, 54.9783],
        ],
      },
    },
    waypoints: [],
    candidates: [],
    chargingStops: [],
    timeline: [],
    warnings: [],
    calculatedAt: NOW,
    simulatedReservations: true,
    liveTrafficIncluded: false,
    liveChargerAvailabilityIncluded: false,
  };

  return {
    ...fixture,
    ...overrides,
  } as JourneyPlanResponse;
}

function saveTestJourney(
  form = createForm(),
  plan = createPlan(),
) {
  const result = saveJourney(form, plan);

  if (!result.success) {
    throw new Error(result.error);
  }

  return result.journey;
}

function readJourneys() {
  const result = loadSavedJourneys();

  if (!result.success) {
    throw new Error(result.error);
  }

  return result.data;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Journey storage initialisation', () => {
  it('returns empty storage for a new browser', () => {
    expect(loadSavedJourneys()).toEqual({
      success: true,
      data: {
        version: JOURNEY_STORAGE_VERSION,
        activeJourneyId: null,
        journeys: [],
      },
    });
  });

  it('does not create storage during an empty read', () => {
    loadSavedJourneys();

    expect(
      localStorage.getItem(JOURNEY_STORAGE_KEY),
    ).toBeNull();
  });

  it('returns no active journey initially', () => {
    expect(getActiveJourney()).toBeNull();
  });

  it('returns null for an unknown journey', () => {
    expect(
      getSavedJourney('unknown-id'),
    ).toBeNull();
  });
});

describe('Saving journeys', () => {
  it('saves a successfully calculated journey', () => {
    const result = saveJourney(
      createForm(),
      createPlan(),
    );

    expect(result.success).toBe(true);

    expect(readJourneys().journeys).toHaveLength(1);
  });

  it('generates a journey identifier', () => {
    const journey = saveTestJourney();

    expect(journey.id).toBeTruthy();
  });

  it('stores creation and update timestamps', () => {
    const journey = saveTestJourney();

    expect(journey.createdAt).toBe(NOW);
    expect(journey.updatedAt).toBe(NOW);
  });

  it('automatically activates a saved journey', () => {
    const journey = saveTestJourney();

    expect(
      readJourneys().activeJourneyId,
    ).toBe(journey.id);
  });

  it('persists the complete journey form', () => {
    const form = createForm();

    const journey = saveTestJourney(form);

    expect(
      getSavedJourney(journey.id)?.form,
    ).toEqual(form);
  });

  it('persists vehicle configuration', () => {
    const form = createForm();

    const journey = saveTestJourney(form);

    expect(
      getSavedJourney(journey.id)?.form.vehicle,
    ).toEqual(form.vehicle);
  });

  it('persists journey preferences', () => {
    const form = createForm();

    const journey = saveTestJourney(form);

    expect(
      getSavedJourney(journey.id)?.form.preferences,
    ).toEqual(form.preferences);
  });

  it('persists the complete plan response', () => {
    const plan = createPlan();

    const journey = saveTestJourney(
      createForm(),
      plan,
    );

    expect(
      getSavedJourney(journey.id)?.plan,
    ).toEqual(plan);
  });

  it('preserves original and planned route geometry', () => {
    const plan = createPlan();

    const journey = saveTestJourney(
      createForm(),
      plan,
    );

    const restored = getSavedJourney(journey.id);

    expect(
      restored?.plan.originalRoute,
    ).toEqual(plan.originalRoute);

    expect(
      restored?.plan.plannedRoute,
    ).toEqual(plan.plannedRoute);
  });

  it('preserves the original forecast calculation time', () => {
    const journey = saveTestJourney();

    vi.advanceTimersByTime(3_600_000);

    expect(
      getSavedJourney(journey.id)?.plan.calculatedAt,
    ).toBe(NOW);
  });

  it('supports partial journey plans', () => {
    const journey = saveTestJourney(
      createForm(),
      createPlan({ status: 'partial' }),
    );

    expect(journey.plan.status).toBe('partial');
  });

  it('supports infeasible journey results', () => {
    const journey = saveTestJourney(
      createForm(),
      createPlan({
        status: 'infeasible',
        plannedRoute: null,
      }),
    );

    expect(journey.plan.status).toBe('infeasible');
  });

  it('rejects a form without an origin', () => {
    const result = saveJourney(
      {
        ...createForm(),
        origin: null,
      },
      createPlan(),
    );

    expect(result.success).toBe(false);
    expect(readJourneys().journeys).toHaveLength(0);
  });

  it('rejects a form without a destination', () => {
    const result = saveJourney(
      {
        ...createForm(),
        destination: null,
      },
      createPlan(),
    );

    expect(result.success).toBe(false);
  });

  it('rejects an invalid departure timestamp', () => {
    const result = saveJourney(
      {
        ...createForm(),
        departureAt: 'invalid',
      },
      createPlan(),
    );

    expect(result.success).toBe(false);
  });

  it('rejects an invalid calculation timestamp', () => {
    const result = saveJourney(
      createForm(),
      createPlan({
        calculatedAt: 'invalid',
      }),
    );

    expect(result.success).toBe(false);
  });
});

describe('Journey updates and deduplication', () => {
  it('does not duplicate an identical calculation', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(1000);

    const second = saveTestJourney();

    expect(second.id).toBe(first.id);
    expect(readJourneys().journeys).toHaveLength(1);
  });

  it('preserves the original creation timestamp', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(5000);

    const second = saveTestJourney();

    expect(second.createdAt).toBe(first.createdAt);

    expect(
      Date.parse(second.updatedAt),
    ).toBeGreaterThan(
      Date.parse(first.updatedAt),
    );
  });

  it('updates a journey using its existing identifier', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(1000);

    const updatedForm = {
      ...createForm(),
      departureAt: '2027-01-12T10:00:00.000Z',
    };

    const result = saveJourney(
      updatedForm,
      createPlan({
        calculatedAt: new Date().toISOString(),
      }),
      first.id,
    );

    expect(result.success).toBe(true);
    expect(readJourneys().journeys).toHaveLength(1);

    expect(
      getSavedJourney(first.id)?.form.departureAt,
    ).toBe(updatedForm.departureAt);
  });

  it('creates a new entry for a different calculation', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(1000);

    const second = saveTestJourney(
      createForm(),
      createPlan({
        calculatedAt: new Date().toISOString(),
      }),
    );

    expect(second.id).not.toBe(first.id);
    expect(readJourneys().journeys).toHaveLength(2);
  });

  it('sorts journeys by most recent update', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(1000);

    const second = saveTestJourney(
      createForm(),
      createPlan({
        calculatedAt: new Date().toISOString(),
      }),
    );

    const journeys = readJourneys().journeys;

    expect(journeys[0]?.id).toBe(second.id);
    expect(journeys[1]?.id).toBe(first.id);
  });
});

describe('Active journey management', () => {
  it('restores the active journey from persistent storage', () => {
    const journey = saveTestJourney();

    expect(getActiveJourney()).toEqual(journey);
  });

  it('allows switching between saved journeys', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(1000);

    saveTestJourney(
      createForm(),
      createPlan({
        calculatedAt: new Date().toISOString(),
      }),
    );

    expect(setActiveJourney(first.id).success).toBe(true);

    expect(getActiveJourney()?.id).toBe(first.id);
  });

  it('deactivates a journey without deleting it', () => {
    const journey = saveTestJourney();

    expect(setActiveJourney(null).success).toBe(true);

    expect(getActiveJourney()).toBeNull();

    expect(
      getSavedJourney(journey.id),
    ).not.toBeNull();
  });

  it('rejects an unknown active journey identifier', () => {
    const journey = saveTestJourney();

    const result = setActiveJourney('unknown-id');

    expect(result.success).toBe(false);

    expect(getActiveJourney()?.id).toBe(journey.id);
  });

  it('does not recalculate a journey when restoring it', () => {
    const journey = saveTestJourney();

    vi.advanceTimersByTime(86_400_000);

    const restored = getActiveJourney();

    expect(restored?.plan).toEqual(journey.plan);
    expect(restored?.plan.calculatedAt).toBe(NOW);
  });

  it('removes an invalid active journey reference', () => {
    localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      JSON.stringify({
        version: JOURNEY_STORAGE_VERSION,
        activeJourneyId: 'missing-id',
        journeys: [],
      }),
    );

    expect(readJourneys().activeJourneyId).toBeNull();
  });
});

describe('Deleting saved journeys', () => {
  it('removes the selected journey', () => {
    const journey = saveTestJourney();

    expect(
      deleteSavedJourney(journey.id).success,
    ).toBe(true);

    expect(getSavedJourney(journey.id)).toBeNull();
    expect(readJourneys().journeys).toHaveLength(0);
  });

  it('clears the active reference when deleting its journey', () => {
    const journey = saveTestJourney();

    deleteSavedJourney(journey.id);

    expect(getActiveJourney()).toBeNull();
    expect(readJourneys().activeJourneyId).toBeNull();
  });

  it('preserves other journeys after deletion', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(1000);

    const second = saveTestJourney(
      createForm(),
      createPlan({
        calculatedAt: new Date().toISOString(),
      }),
    );

    deleteSavedJourney(first.id);

    expect(
      getSavedJourney(second.id),
    ).not.toBeNull();

    expect(getActiveJourney()?.id).toBe(second.id);
    expect(readJourneys().journeys).toHaveLength(1);
  });

  it('handles deletion of an unknown journey', () => {
    const journey = saveTestJourney();

    expect(
      deleteSavedJourney('unknown-id').success,
    ).toBe(true);

    expect(
      getSavedJourney(journey.id),
    ).not.toBeNull();
  });

  it('does not modify reservation ownership data', () => {
    const ownerToken = 'ab'.repeat(32);

    localStorage.setItem(
      'greenchargeuk.reservation.owner',
      ownerToken,
    );

    const journey = saveTestJourney();

    deleteSavedJourney(journey.id);

    expect(
      localStorage.getItem(
        'greenchargeuk.reservation.owner',
      ),
    ).toBe(ownerToken);
  });

  it('does not modify application settings', () => {
    localStorage.setItem(
      'greenchargeuk.settings',
      '{"theme":"dark"}',
    );

    const journey = saveTestJourney();

    deleteSavedJourney(journey.id);

    expect(
      localStorage.getItem('greenchargeuk.settings'),
    ).toBe('{"theme":"dark"}');
  });
});

describe('Saved journey limits', () => {
  it('retains no more than the configured maximum', () => {
    for (
      let index = 0;
      index < MAXIMUM_SAVED_JOURNEYS + 3;
      index += 1
    ) {
      vi.advanceTimersByTime(1000);

      saveTestJourney(
        createForm(),
        createPlan({
          calculatedAt: new Date().toISOString(),
        }),
      );
    }

    expect(
      readJourneys().journeys,
    ).toHaveLength(MAXIMUM_SAVED_JOURNEYS);
  });

  it('removes the oldest journey when the limit is exceeded', () => {
    const first = saveTestJourney();

    for (
      let index = 0;
      index < MAXIMUM_SAVED_JOURNEYS;
      index += 1
    ) {
      vi.advanceTimersByTime(1000);

      saveTestJourney(
        createForm(),
        createPlan({
          calculatedAt: new Date().toISOString(),
        }),
      );
    }

    expect(getSavedJourney(first.id)).toBeNull();
  });

  it('retains the most recently saved journey', () => {
    let latestId = '';

    for (
      let index = 0;
      index < MAXIMUM_SAVED_JOURNEYS + 2;
      index += 1
    ) {
      vi.advanceTimersByTime(1000);

      latestId = saveTestJourney(
        createForm(),
        createPlan({
          calculatedAt: new Date().toISOString(),
        }),
      ).id;
    }

    expect(getActiveJourney()?.id).toBe(latestId);

    expect(
      readJourneys().journeys[0]?.id,
    ).toBe(latestId);
  });

  it('normalises duplicate stored journey identifiers', () => {
    const journey = saveTestJourney();

    localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      JSON.stringify({
        version: JOURNEY_STORAGE_VERSION,
        activeJourneyId: journey.id,
        journeys: [journey, journey],
      }),
    );

    expect(readJourneys().journeys).toHaveLength(1);
  });
});

describe('Journey storage error handling', () => {
  it.each([
    'invalid-json',
    '{',
    'null',
    '[]',
    '{}',
  ])('rejects corrupted storage: %s', (raw) => {
    localStorage.setItem(JOURNEY_STORAGE_KEY, raw);

    expect(loadSavedJourneys().success).toBe(false);
  });

  it('rejects unsupported storage versions', () => {
    localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      JSON.stringify({
        version: 999,
        activeJourneyId: null,
        journeys: [],
      }),
    );

    expect(loadSavedJourneys().success).toBe(false);
  });

  it('rejects malformed saved journey entries', () => {
    localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      JSON.stringify({
        version: JOURNEY_STORAGE_VERSION,
        activeJourneyId: null,
        journeys: [{ id: 'invalid' }],
      }),
    );

    expect(loadSavedJourneys().success).toBe(false);
  });

  it('does not silently overwrite corrupted storage', () => {
    const corrupted = 'corrupted-journey-data';

    localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      corrupted,
    );

    expect(
      saveJourney(
        createForm(),
        createPlan(),
      ).success,
    ).toBe(false);

    expect(
      localStorage.getItem(JOURNEY_STORAGE_KEY),
    ).toBe(corrupted);
  });

  it('handles storage read failures', () => {
    vi.spyOn(
      Storage.prototype,
      'getItem',
    ).mockImplementation(() => {
      throw new Error('Storage unavailable');
    });

    expect(loadSavedJourneys().success).toBe(false);
    expect(getActiveJourney()).toBeNull();
    expect(getSavedJourney('unknown-id')).toBeNull();
  });

  it('handles storage quota errors', () => {
    vi.spyOn(
      Storage.prototype,
      'setItem',
    ).mockImplementation(() => {
      throw new DOMException(
        'Storage quota exceeded',
        'QuotaExceededError',
      );
    });

    expect(
      saveJourney(
        createForm(),
        createPlan(),
      ).success,
    ).toBe(false);
  });

  it('detects writes that were not persisted', () => {
    vi.spyOn(
      Storage.prototype,
      'setItem',
    ).mockImplementation(() => undefined);

    expect(
      saveJourney(
        createForm(),
        createPlan(),
      ).success,
    ).toBe(false);
  });

  it('preserves existing data when a new write fails', () => {
    const first = saveTestJourney();

    vi.advanceTimersByTime(1000);

    const write = vi.spyOn(
      Storage.prototype,
      'setItem',
    ).mockImplementation(() => {
      throw new Error('Storage full');
    });

    const result = saveJourney(
      createForm(),
      createPlan({
        calculatedAt: new Date().toISOString(),
      }),
    );

    expect(result.success).toBe(false);

    write.mockRestore();

    expect(getActiveJourney()?.id).toBe(first.id);
    expect(readJourneys().journeys).toHaveLength(1);
  });

  it('returns empty storage after browser data is cleared', () => {
    saveTestJourney();

    localStorage.clear();

    expect(readJourneys().journeys).toHaveLength(0);
    expect(getActiveJourney()).toBeNull();
  });
});

describe('Journey storage events', () => {
  it('recognises saved journey changes', () => {
    const event = new StorageEvent('storage', {
      key: JOURNEY_STORAGE_KEY,
      newValue: '{}',
    });

    expect(isJourneyStorageEvent(event)).toBe(true);
  });

  it('recognises saved journey removal', () => {
    const event = new StorageEvent('storage', {
      key: JOURNEY_STORAGE_KEY,
      newValue: null,
    });

    expect(isJourneyStorageEvent(event)).toBe(true);
  });

  it('recognises browser storage clearance', () => {
    const event = new StorageEvent('storage', {
      key: null,
    });

    expect(isJourneyStorageEvent(event)).toBe(true);
  });

  it.each([
    'greenchargeuk.settings',
    'greenchargeuk.reservation.owner',
    'unrelated-key',
  ])('ignores unrelated storage changes: %s', (key) => {
    const event = new StorageEvent('storage', {
      key,
    });

    expect(isJourneyStorageEvent(event)).toBe(false);
  });
});
