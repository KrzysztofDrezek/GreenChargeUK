
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  VEHICLE_STORAGE_KEY,
  VEHICLE_STORAGE_VERSION,
  DEFAULT_VEHICLE_PREFERENCES,
  createDefaultVehiclePreferences,
  validateVehiclePreferences,
  loadVehiclePreferences,
  saveVehiclePreferences,
  resetVehiclePreferences,
  hasSavedVehiclePreferences,
  isVehicleStorageEvent,
} from './vehicle.storage';

import type {
  VehiclePreferences,
} from './vehicle.storage';

const CUSTOM_VEHICLE: VehiclePreferences = {
  vehicleName: 'My EV',
  batteryCapacityKwh: 82,
  consumptionKwhPer100Km: 19.5,
  maximumChargingPowerKw: 200,
  chargingEfficiencyPercentage: 92,
  minimumArrivalSocPercentage: 20,
  targetChargingSocPercentage: 85,
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Default vehicle preferences', () => {
  it('provides the expected storage key', () => {
    expect(VEHICLE_STORAGE_KEY)
      .toBe('greenchargeuk.vehicle');
  });

  it('provides a versioned storage format', () => {
    expect(VEHICLE_STORAGE_VERSION).toBe(1);
  });

  it('provides the expected default configuration', () => {
    expect(createDefaultVehiclePreferences()).toEqual({
      vehicleName: '',
      batteryCapacityKwh: 75,
      consumptionKwhPer100Km: 18,
      maximumChargingPowerKw: 150,
      chargingEfficiencyPercentage: 90,
      minimumArrivalSocPercentage: 15,
      targetChargingSocPercentage: 80,
    });
  });

  it('returns independent copies of default preferences', () => {
    const first = createDefaultVehiclePreferences();
    const second = createDefaultVehiclePreferences();

    first.batteryCapacityKwh = 100;

    expect(second.batteryCapacityKwh).toBe(75);
    expect(first).not.toBe(second);
  });

  it('keeps the default configuration immutable', () => {
    expect(
      Object.isFrozen(DEFAULT_VEHICLE_PREFERENCES),
    ).toBe(true);
  });
});

describe('Vehicle preferences validation', () => {
  it('accepts default vehicle preferences', () => {
    expect(
      validateVehiclePreferences(
        createDefaultVehiclePreferences(),
      ),
    ).toEqual([]);
  });

  it('accepts valid custom vehicle preferences', () => {
    expect(
      validateVehiclePreferences(CUSTOM_VEHICLE),
    ).toEqual([]);
  });

  it('accepts an empty vehicle name', () => {
    expect(
      validateVehiclePreferences({
        ...CUSTOM_VEHICLE,
        vehicleName: '',
      }),
    ).toEqual([]);
  });

  it('accepts a vehicle name of 80 characters', () => {
    expect(
      validateVehiclePreferences({
        ...CUSTOM_VEHICLE,
        vehicleName: 'A'.repeat(80),
      }),
    ).toEqual([]);
  });

  it('rejects a vehicle name exceeding 80 characters', () => {
    expect(
      validateVehiclePreferences({
        ...CUSTOM_VEHICLE,
        vehicleName: 'A'.repeat(81),
      }),
    ).not.toEqual([]);
  });

  it.each([0, 9, 201, NaN, Infinity])(
    'rejects invalid battery capacity %s',
    (value) => {
      expect(
        validateVehiclePreferences({
          ...CUSTOM_VEHICLE,
          batteryCapacityKwh: value,
        }),
      ).not.toEqual([]);
    },
  );

  it.each([0, 4, 61, NaN, Infinity])(
    'rejects invalid energy consumption %s',
    (value) => {
      expect(
        validateVehiclePreferences({
          ...CUSTOM_VEHICLE,
          consumptionKwhPer100Km: value,
        }),
      ).not.toEqual([]);
    },
  );

  it.each([0, 2, 351, NaN, Infinity])(
    'rejects invalid charging power %s',
    (value) => {
      expect(
        validateVehiclePreferences({
          ...CUSTOM_VEHICLE,
          maximumChargingPowerKw: value,
        }),
      ).not.toEqual([]);
    },
  );

  it.each([0, 49, 101, NaN, Infinity])(
    'rejects invalid charging efficiency %s',
    (value) => {
      expect(
        validateVehiclePreferences({
          ...CUSTOM_VEHICLE,
          chargingEfficiencyPercentage: value,
        }),
      ).not.toEqual([]);
    },
  );

  it.each([0, 4, 51, NaN, Infinity])(
    'rejects invalid arrival reserve %s',
    (value) => {
      expect(
        validateVehiclePreferences({
          ...CUSTOM_VEHICLE,
          minimumArrivalSocPercentage: value,
        }),
      ).not.toEqual([]);
    },
  );

  it.each([0, 49, 101, NaN, Infinity])(
    'rejects invalid target charging level %s',
    (value) => {
      expect(
        validateVehiclePreferences({
          ...CUSTOM_VEHICLE,
          targetChargingSocPercentage: value,
        }),
      ).not.toEqual([]);
    },
  );

  it('rejects a target equal to the minimum reserve', () => {
    expect(
      validateVehiclePreferences({
        ...CUSTOM_VEHICLE,
        minimumArrivalSocPercentage: 50,
        targetChargingSocPercentage: 50,
      }),
    ).toContain(
      'Target charging level must exceed the minimum arrival battery level.',
    );
  });

  it('accepts supported minimum values', () => {
    expect(
      validateVehiclePreferences({
        vehicleName: '',
        batteryCapacityKwh: 10,
        consumptionKwhPer100Km: 5,
        maximumChargingPowerKw: 3,
        chargingEfficiencyPercentage: 50,
        minimumArrivalSocPercentage: 5,
        targetChargingSocPercentage: 50,
      }),
    ).toEqual([]);
  });

  it('accepts supported maximum values', () => {
    expect(
      validateVehiclePreferences({
        vehicleName: 'Maximum configuration',
        batteryCapacityKwh: 200,
        consumptionKwhPer100Km: 60,
        maximumChargingPowerKw: 350,
        chargingEfficiencyPercentage: 100,
        minimumArrivalSocPercentage: 50,
        targetChargingSocPercentage: 100,
      }),
    ).toEqual([]);
  });

  it('accepts fractional vehicle parameters', () => {
    expect(
      validateVehiclePreferences({
        ...CUSTOM_VEHICLE,
        batteryCapacityKwh: 77.5,
        consumptionKwhPer100Km: 17.8,
        chargingEfficiencyPercentage: 91.5,
      }),
    ).toEqual([]);
  });
});

describe('Saving vehicle preferences', () => {
  it('saves valid preferences successfully', () => {
    const result =
      saveVehiclePreferences(CUSTOM_VEHICLE);

    expect(result).toEqual({
      success: true,
      preferences: CUSTOM_VEHICLE,
    });
  });

  it('persists a versioned storage payload', () => {
    saveVehiclePreferences(CUSTOM_VEHICLE);

    expect(
      localStorage.getItem(VEHICLE_STORAGE_KEY),
    ).toBe(JSON.stringify({
      version: VEHICLE_STORAGE_VERSION,
      preferences: CUSTOM_VEHICLE,
    }));
  });

  it('trims the vehicle name before saving', () => {
    const result = saveVehiclePreferences({
      ...CUSTOM_VEHICLE,
      vehicleName: '  My electric vehicle  ',
    });

    expect(result).toEqual({
      success: true,
      preferences: {
        ...CUSTOM_VEHICLE,
        vehicleName: 'My electric vehicle',
      },
    });
  });

  it('rejects invalid preferences without writing data', () => {
    const result = saveVehiclePreferences({
      ...CUSTOM_VEHICLE,
      batteryCapacityKwh: -1,
    });

    expect(result.success).toBe(false);
    expect(
      localStorage.getItem(VEHICLE_STORAGE_KEY),
    ).toBeNull();
  });

  it('preserves existing preferences after invalid updates', () => {
    saveVehiclePreferences(CUSTOM_VEHICLE);

    saveVehiclePreferences({
      ...CUSTOM_VEHICLE,
      batteryCapacityKwh: -1,
    });

    expect(loadVehiclePreferences())
      .toEqual(CUSTOM_VEHICLE);
  });

  it('replaces previously saved valid preferences', () => {
    saveVehiclePreferences(CUSTOM_VEHICLE);

    const updated = {
      ...CUSTOM_VEHICLE,
      batteryCapacityKwh: 100,
    };

    saveVehiclePreferences(updated);

    expect(loadVehiclePreferences()).toEqual(updated);
  });

  it('handles unavailable storage during saving', () => {
    vi.spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('Storage unavailable');
      });

    expect(
      saveVehiclePreferences(CUSTOM_VEHICLE).success,
    ).toBe(false);
  });

  it('detects failed storage write verification', () => {
    vi.spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => undefined);

    expect(
      saveVehiclePreferences(CUSTOM_VEHICLE).success,
    ).toBe(false);
  });
});

describe('Loading vehicle preferences', () => {
  it('returns defaults when no preferences exist', () => {
    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());
  });

  it('restores previously saved preferences', () => {
    saveVehiclePreferences(CUSTOM_VEHICLE);

    expect(loadVehiclePreferences())
      .toEqual(CUSTOM_VEHICLE);
  });

  it('detects saved preferences', () => {
    expect(hasSavedVehiclePreferences()).toBe(false);

    saveVehiclePreferences(CUSTOM_VEHICLE);

    expect(hasSavedVehiclePreferences()).toBe(true);
  });

  it.each([
    '{invalid-json',
    'null',
    '[]',
    '"invalid"',
    '{}',
    '42',
  ])('handles corrupted storage payload %s', (raw) => {
    localStorage.setItem(VEHICLE_STORAGE_KEY, raw);

    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());

    expect(hasSavedVehiclePreferences()).toBe(false);
  });

  it('rejects unsupported storage versions', () => {
    localStorage.setItem(
      VEHICLE_STORAGE_KEY,
      JSON.stringify({
        version: 999,
        preferences: CUSTOM_VEHICLE,
      }),
    );

    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());

    expect(hasSavedVehiclePreferences()).toBe(false);
  });

  it('rejects invalid stored vehicle parameters', () => {
    localStorage.setItem(
      VEHICLE_STORAGE_KEY,
      JSON.stringify({
        version: VEHICLE_STORAGE_VERSION,
        preferences: {
          ...CUSTOM_VEHICLE,
          batteryCapacityKwh: -1,
        },
      }),
    );

    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());
  });

  it('rejects numeric parameters stored as strings', () => {
    localStorage.setItem(
      VEHICLE_STORAGE_KEY,
      JSON.stringify({
        version: VEHICLE_STORAGE_VERSION,
        preferences: {
          ...CUSTOM_VEHICLE,
          batteryCapacityKwh: '82',
        },
      }),
    );

    expect(hasSavedVehiclePreferences()).toBe(false);
    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());
  });

  it('rejects incomplete stored configurations', () => {
    localStorage.setItem(
      VEHICLE_STORAGE_KEY,
      JSON.stringify({
        version: VEHICLE_STORAGE_VERSION,
        preferences: {
          batteryCapacityKwh: 82,
        },
      }),
    );

    expect(hasSavedVehiclePreferences()).toBe(false);
    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());
  });

  it('handles unavailable storage during loading', () => {
    vi.spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('Storage unavailable');
      });

    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());

    expect(hasSavedVehiclePreferences()).toBe(false);
  });
});

describe('Resetting vehicle preferences', () => {
  it('removes saved vehicle preferences', () => {
    saveVehiclePreferences(CUSTOM_VEHICLE);

    const result = resetVehiclePreferences();

    expect(result.success).toBe(true);
    expect(hasSavedVehiclePreferences()).toBe(false);
    expect(
      localStorage.getItem(VEHICLE_STORAGE_KEY),
    ).toBeNull();
  });

  it('restores the default configuration', () => {
    saveVehiclePreferences(CUSTOM_VEHICLE);

    expect(resetVehiclePreferences()).toEqual({
      success: true,
      preferences: createDefaultVehiclePreferences(),
    });

    expect(loadVehiclePreferences())
      .toEqual(createDefaultVehiclePreferences());
  });

  it('supports resetting an empty storage state', () => {
    expect(resetVehiclePreferences().success).toBe(true);
  });

  it('preserves application settings and saved journeys', () => {
    const keys = [
      'greenchargeuk.settings',
      'greenchargeuk.journeys',
      'greenchargeuk.reservation.owner',
    ];

    for (const key of keys) {
      localStorage.setItem(key, 'existing-data');
    }

    saveVehiclePreferences(CUSTOM_VEHICLE);
    resetVehiclePreferences();

    for (const key of keys) {
      expect(localStorage.getItem(key))
        .toBe('existing-data');
    }
  });

  it('handles unavailable storage during reset', () => {
    vi.spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => {
        throw new Error('Storage unavailable');
      });

    expect(resetVehiclePreferences().success).toBe(false);
  });

  it('detects unsuccessful removal of saved preferences', () => {
    saveVehiclePreferences(CUSTOM_VEHICLE);

    vi.spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => undefined);

    expect(resetVehiclePreferences().success).toBe(false);
  });
});

describe('Vehicle storage events', () => {
  it('recognises vehicle preference updates', () => {
    expect(
      isVehicleStorageEvent(
        new StorageEvent('storage', {
          key: VEHICLE_STORAGE_KEY,
        }),
      ),
    ).toBe(true);
  });

  it('recognises storage clear events', () => {
    expect(
      isVehicleStorageEvent(
        new StorageEvent('storage', {
          key: null,
        }),
      ),
    ).toBe(true);
  });

  it('ignores unrelated storage events', () => {
    expect(
      isVehicleStorageEvent(
        new StorageEvent('storage', {
          key: 'greenchargeuk.settings',
        }),
      ),
    ).toBe(false);
  });
});
