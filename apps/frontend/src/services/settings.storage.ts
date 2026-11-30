
import {
  THEME_MODES,
  SUPPORTED_LANGUAGES,
  SUPPORTED_COUNTRIES,
  DISTANCE_UNIT_PREFERENCES,
  COLOUR_VISION_MODES,
  FONT_SCALES,
  MOTION_PREFERENCES,
  CHARGER_VIEW_MODES,
  ENERGY_VIEW_MODES,
  CHARGING_DURATIONS,
  SETTINGS_SCHEMA_VERSION,
  SETTINGS_STORAGE_KEY,
  createDefaultSettings,
} from '../types/settings.types';

import type {
  AppSettings,
  AppSettingsUpdate,
  AccessibilitySettings,
  ChargerPreferences,
  EnergyPreferences,
} from '../types/settings.types';

// ============================================
// STORAGE TYPES
// ============================================

interface StoredSettings {
  version: number;
  updatedAt: string;
  settings: AppSettings;
}

export type SettingsStorageStatus =
  | 'available'
  | 'unavailable';

const MAX_PREFERRED_OPERATORS = 100;

const MAX_OPERATOR_NAME_LENGTH = 150;

// ============================================
// STORAGE ACCESS
// ============================================

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }

    return window.localStorage;
  } catch {
    return null;
  }
}

export function getSettingsStorageStatus():
  SettingsStorageStatus {
  const storage = getStorage();

  if (!storage) {
    return 'unavailable';
  }

  try {
    const testKey =
      `${SETTINGS_STORAGE_KEY}.storage-test`;

    storage.setItem(testKey, '1');

    storage.removeItem(testKey);

    return 'available';
  } catch {
    return 'unavailable';
  }
}

// ============================================
// VALIDATION HELPERS
// ============================================

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getRecord(
  value: unknown,
): Record<string, unknown> {
  return isRecord(value)
    ? value
    : {};
}

function readEnum<T>(
  value: unknown,

  allowedValues: readonly T[],

  fallback: T,
): T {
  return (
    allowedValues.find(
      (allowedValue) =>
        allowedValue === value,
    ) ?? fallback
  );
}

function readBoolean(
  value: unknown,

  fallback: boolean,
): boolean {
  return typeof value === 'boolean'
    ? value
    : fallback;
}

// ============================================
// PREFERRED OPERATORS
// ============================================

export function normalisePreferredOperators(
  value: unknown,
): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: string[] = [];

  const seen = new Set<string>();

  for (const item of value) {
    if (typeof item !== 'string') {
      continue;
    }

    const operator = item.trim();

    if (
      operator.length === 0 ||
      operator.length >
        MAX_OPERATOR_NAME_LENGTH
    ) {
      continue;
    }

    const normalised =
      operator.toLowerCase();

    if (seen.has(normalised)) {
      continue;
    }

    seen.add(normalised);

    result.push(operator);

    if (
      result.length >=
      MAX_PREFERRED_OPERATORS
    ) {
      break;
    }
  }

  return result;
}

// ============================================
// ACCESSIBILITY VALIDATION
// ============================================

function sanitiseAccessibilitySettings(
  value: unknown,

  defaults: AccessibilitySettings,
): AccessibilitySettings {
  const input = getRecord(value);

  return {
    colourVision: readEnum(
      input.colourVision,

      COLOUR_VISION_MODES,

      defaults.colourVision,
    ),

    fontScale: readEnum(
      input.fontScale,

      FONT_SCALES,

      defaults.fontScale,
    ),

    highContrast: readBoolean(
      input.highContrast,

      defaults.highContrast,
    ),

    motionPreference: readEnum(
      input.motionPreference,

      MOTION_PREFERENCES,

      defaults.motionPreference,
    ),

    simplifiedInterface: readBoolean(
      input.simplifiedInterface,

      defaults.simplifiedInterface,
    ),

    enhancedTextSpacing: readBoolean(
      input.enhancedTextSpacing,

      defaults.enhancedTextSpacing,
    ),

    showTextLabels: readBoolean(
      input.showTextLabels,

      defaults.showTextLabels,
    ),
  };
}

// ============================================
// CHARGER PREFERENCE VALIDATION
// ============================================

function sanitiseChargerPreferences(
  value: unknown,

  defaults: ChargerPreferences,
): ChargerPreferences {
  const input = getRecord(value);

  return {
    preferredOperators:
      Array.isArray(input.preferredOperators)
        ? normalisePreferredOperators(
            input.preferredOperators,
          )
        : [...defaults.preferredOperators],

    prioritisePreferredOperators:
      readBoolean(
        input.prioritisePreferredOperators,

        defaults.prioritisePreferredOperators,
      ),

    defaultView: readEnum(
      input.defaultView,

      CHARGER_VIEW_MODES,

      defaults.defaultView,
    ),
  };
}

// ============================================
// ENERGY PREFERENCE VALIDATION
// ============================================

function sanitiseEnergyPreferences(
  value: unknown,

  defaults: EnergyPreferences,
): EnergyPreferences {
  const input = getRecord(value);

  return {
    defaultView: readEnum(
      input.defaultView,

      ENERGY_VIEW_MODES,

      defaults.defaultView,
    ),

    defaultChargingDuration: readEnum(
      input.defaultChargingDuration,

      CHARGING_DURATIONS,

      defaults.defaultChargingDuration,
    ),
  };
}

// ============================================
// APPLICATION SETTINGS VALIDATION
// ============================================

export function sanitiseSettings(
  value: unknown,

  defaults = createDefaultSettings(),
): AppSettings {
  const input = getRecord(value);

  return {
    theme: readEnum(
      input.theme,

      THEME_MODES,

      defaults.theme,
    ),

    language: readEnum(
      input.language,

      SUPPORTED_LANGUAGES,

      defaults.language,
    ),

    country: readEnum(
      input.country,

      SUPPORTED_COUNTRIES,

      defaults.country,
    ),

    distanceUnit: readEnum(
      input.distanceUnit,

      DISTANCE_UNIT_PREFERENCES,

      defaults.distanceUnit,
    ),

    accessibility:
      sanitiseAccessibilitySettings(
        input.accessibility,

        defaults.accessibility,
      ),

    chargers:
      sanitiseChargerPreferences(
        input.chargers,

        defaults.chargers,
      ),

    energy:
      sanitiseEnergyPreferences(
        input.energy,

        defaults.energy,
      ),
  };
}

// ============================================
// SETTINGS MERGE
// ============================================

export function mergeSettings(
  current: AppSettings,

  updates: AppSettingsUpdate,
): AppSettings {
  return sanitiseSettings(
    {
      ...current,

      ...updates,

      accessibility: {
        ...current.accessibility,

        ...updates.accessibility,
      },

      chargers: {
        ...current.chargers,

        ...updates.chargers,
      },

      energy: {
        ...current.energy,

        ...updates.energy,
      },
    },

    current,
  );
}

// ============================================
// STORAGE VERSION VALIDATION
// ============================================

function readStoredSettings(
  value: unknown,
): AppSettings {
  if (!isRecord(value)) {
    return createDefaultSettings();
  }

  if (
    value.version !==
    SETTINGS_SCHEMA_VERSION
  ) {
    return createDefaultSettings();
  }

  return sanitiseSettings(
    value.settings,
  );
}

// ============================================
// LOAD SETTINGS
// ============================================

export function loadSettings():
  AppSettings {
  const storage = getStorage();

  if (!storage) {
    return createDefaultSettings();
  }

  try {
    const storedValue =
      storage.getItem(
        SETTINGS_STORAGE_KEY,
      );

    if (!storedValue) {
      return createDefaultSettings();
    }

    const parsed: unknown =
      JSON.parse(storedValue);

    return readStoredSettings(parsed);
  } catch {
    return createDefaultSettings();
  }
}

// ============================================
// SAVE SETTINGS
// ============================================

export function saveSettings(
  settings: AppSettings,
): boolean {
  const storage = getStorage();

  if (!storage) {
    return false;
  }

  const payload: StoredSettings = {
    version:
      SETTINGS_SCHEMA_VERSION,

    updatedAt:
      new Date().toISOString(),

    settings:
      sanitiseSettings(settings),
  };

  try {
    storage.setItem(
      SETTINGS_STORAGE_KEY,

      JSON.stringify(payload),
    );

    return true;
  } catch {
    return false;
  }
}

// ============================================
// UPDATE STORED SETTINGS
// ============================================

export function updateStoredSettings(
  updates: AppSettingsUpdate,
): AppSettings {
  const current =
    loadSettings();

  const updated =
    mergeSettings(
      current,

      updates,
    );

  saveSettings(updated);

  return updated;
}

// ============================================
// RESET SETTINGS
// ============================================

export function resetStoredSettings():
  AppSettings {
  const defaults =
    createDefaultSettings();

  saveSettings(defaults);

  return defaults;
}

// ============================================
// REMOVE STORED SETTINGS
// ============================================

export function removeStoredSettings():
  boolean {
  const storage =
    getStorage();

  if (!storage) {
    return false;
  }

  try {
    storage.removeItem(
      SETTINGS_STORAGE_KEY,
    );

    return true;
  } catch {
    return false;
  }
}

// ============================================
// IMPORT SETTINGS FROM ANOTHER TAB
// ============================================

export function parseSettingsStorageEvent(
  value: string | null,
): AppSettings {
  if (value === null) {
    return createDefaultSettings();
  }

  try {
    const parsed: unknown =
      JSON.parse(value);

    return readStoredSettings(parsed);
  } catch {
    return createDefaultSettings();
  }
}
