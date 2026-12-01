
export const VEHICLE_STORAGE_KEY =
  'greenchargeuk.vehicle';

export const VEHICLE_STORAGE_VERSION = 1;

export interface VehiclePreferences {
  vehicleName: string;
  batteryCapacityKwh: number;
  consumptionKwhPer100Km: number;
  maximumChargingPowerKw: number;
  chargingEfficiencyPercentage: number;
  minimumArrivalSocPercentage: number;
  targetChargingSocPercentage: number;
}

interface StoredVehiclePreferences {
  version: number;
  preferences: VehiclePreferences;
}

export const VEHICLE_LIMITS = {
  batteryCapacityKwh: { min: 10, max: 200 },
  consumptionKwhPer100Km: { min: 5, max: 60 },
  maximumChargingPowerKw: { min: 3, max: 350 },
  chargingEfficiencyPercentage: { min: 50, max: 100 },
  minimumArrivalSocPercentage: { min: 5, max: 50 },
  targetChargingSocPercentage: { min: 50, max: 100 },
  maximumVehicleNameLength: 80,
} as const;

export const DEFAULT_VEHICLE_PREFERENCES:
  Readonly<VehiclePreferences> = Object.freeze({
    vehicleName: '',
    batteryCapacityKwh: 75,
    consumptionKwhPer100Km: 18,
    maximumChargingPowerKw: 150,
    chargingEfficiencyPercentage: 90,
    minimumArrivalSocPercentage: 15,
    targetChargingSocPercentage: 80,
  });

export type VehicleStorageResult =
  | {
      success: true;
      preferences: VehiclePreferences;
    }
  | {
      success: false;
      error: string;
    };

export function createDefaultVehiclePreferences():
  VehiclePreferences {
  return {
    ...DEFAULT_VEHICLE_PREFERENCES,
  };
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

function isValidNumber(
  value: unknown,
  minimum: number,
  maximum: number,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
  );
}

export function validateVehiclePreferences(
  preferences: VehiclePreferences,
): string[] {
  const issues: string[] = [];

  if (
    typeof preferences.vehicleName !== 'string' ||
    preferences.vehicleName.length >
      VEHICLE_LIMITS.maximumVehicleNameLength
  ) {
    issues.push(
      'Vehicle name must not exceed 80 characters.',
    );
  }

  const numericFields = [
    {
      value: preferences.batteryCapacityKwh,
      limits: VEHICLE_LIMITS.batteryCapacityKwh,
      label: 'Battery capacity',
      unit: 'kWh',
    },
    {
      value: preferences.consumptionKwhPer100Km,
      limits: VEHICLE_LIMITS.consumptionKwhPer100Km,
      label: 'Energy consumption',
      unit: 'kWh/100 km',
    },
    {
      value: preferences.maximumChargingPowerKw,
      limits: VEHICLE_LIMITS.maximumChargingPowerKw,
      label: 'Maximum charging power',
      unit: 'kW',
    },
    {
      value: preferences.chargingEfficiencyPercentage,
      limits:
        VEHICLE_LIMITS.chargingEfficiencyPercentage,
      label: 'Charging efficiency',
      unit: '%',
    },
    {
      value:
        preferences.minimumArrivalSocPercentage,
      limits:
        VEHICLE_LIMITS.minimumArrivalSocPercentage,
      label: 'Minimum arrival battery level',
      unit: '%',
    },
    {
      value:
        preferences.targetChargingSocPercentage,
      limits:
        VEHICLE_LIMITS.targetChargingSocPercentage,
      label: 'Target charging level',
      unit: '%',
    },
  ];

  for (const field of numericFields) {
    if (
      !isValidNumber(
        field.value,
        field.limits.min,
        field.limits.max,
      )
    ) {
      issues.push(
        `${field.label} must be between ${
          field.limits.min
        } and ${field.limits.max} ${field.unit}.`,
      );
    }
  }

  if (
    preferences.targetChargingSocPercentage <=
    preferences.minimumArrivalSocPercentage
  ) {
    issues.push(
      'Target charging level must exceed the minimum arrival battery level.',
    );
  }

  return issues;
}

function isVehiclePreferences(
  value: unknown,
): value is VehiclePreferences {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.vehicleName === 'string' &&
    value.vehicleName.length <=
      VEHICLE_LIMITS.maximumVehicleNameLength &&
    isValidNumber(
      value.batteryCapacityKwh,
      10,
      200,
    ) &&
    isValidNumber(
      value.consumptionKwhPer100Km,
      5,
      60,
    ) &&
    isValidNumber(
      value.maximumChargingPowerKw,
      3,
      350,
    ) &&
    isValidNumber(
      value.chargingEfficiencyPercentage,
      50,
      100,
    ) &&
    isValidNumber(
      value.minimumArrivalSocPercentage,
      5,
      50,
    ) &&
    isValidNumber(
      value.targetChargingSocPercentage,
      50,
      100,
    ) &&
    value.targetChargingSocPercentage >
      value.minimumArrivalSocPercentage
  );
}

export function loadVehiclePreferences():
  VehiclePreferences {
  try {
    const raw = localStorage.getItem(
      VEHICLE_STORAGE_KEY,
    );

    if (!raw) {
      return createDefaultVehiclePreferences();
    }

    const parsed: unknown = JSON.parse(raw);

    if (
      !isRecord(parsed) ||
      parsed.version !== VEHICLE_STORAGE_VERSION ||
      !isVehiclePreferences(parsed.preferences)
    ) {
      return createDefaultVehiclePreferences();
    }

    return {
      ...parsed.preferences,
    };
  } catch {
    return createDefaultVehiclePreferences();
  }
}

export function saveVehiclePreferences(
  preferences: VehiclePreferences,
): VehicleStorageResult {
  const issues =
    validateVehiclePreferences(preferences);

  if (issues.length > 0) {
    return {
      success: false,
      error: issues.join(' '),
    };
  }

  const normalised: VehiclePreferences = {
    ...preferences,
    vehicleName: preferences.vehicleName.trim(),
  };

  const payload: StoredVehiclePreferences = {
    version: VEHICLE_STORAGE_VERSION,
    preferences: normalised,
  };

  try {
    const serialised = JSON.stringify(payload);

    localStorage.setItem(
      VEHICLE_STORAGE_KEY,
      serialised,
    );

    if (
      localStorage.getItem(VEHICLE_STORAGE_KEY) !==
      serialised
    ) {
      return {
        success: false,
        error: 'Vehicle preferences could not be verified after saving.',
      };
    }

    return {
      success: true,
      preferences: normalised,
    };
  } catch {
    return {
      success: false,
      error: 'Vehicle preferences could not be saved in this browser.',
    };
  }
}

export function resetVehiclePreferences():
  VehicleStorageResult {
  try {
    localStorage.removeItem(VEHICLE_STORAGE_KEY);

    if (
      localStorage.getItem(VEHICLE_STORAGE_KEY) !== null
    ) {
      return {
        success: false,
        error: 'Saved vehicle preferences could not be removed.',
      };
    }

    return {
      success: true,
      preferences: createDefaultVehiclePreferences(),
    };
  } catch {
    return {
      success: false,
      error: 'Vehicle preferences could not be reset.',
    };
  }
}

export function hasSavedVehiclePreferences(): boolean {
  try {
    const raw = localStorage.getItem(
      VEHICLE_STORAGE_KEY,
    );

    if (!raw) {
      return false;
    }

    const parsed: unknown = JSON.parse(raw);

    return (
      isRecord(parsed) &&
      parsed.version === VEHICLE_STORAGE_VERSION &&
      isVehiclePreferences(parsed.preferences)
    );
  } catch {
    return false;
  }
}

export function isVehicleStorageEvent(
  event: StorageEvent,
): boolean {
  return (
    event.key === VEHICLE_STORAGE_KEY ||
    event.key === null
  );
}

export const vehicleStorage = {
  load: loadVehiclePreferences,
  save: saveVehiclePreferences,
  reset: resetVehiclePreferences,
  hasSaved: hasSavedVehiclePreferences,
  validate: validateVehiclePreferences,
  isStorageEvent: isVehicleStorageEvent,
};
