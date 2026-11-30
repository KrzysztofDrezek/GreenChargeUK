
import { createContext } from 'react';

import type {
  AppSettings,
  AppSettingsUpdate,
  AccessibilitySettings,
  ChargerPreferences,
  EnergyPreferences,
  ResolvedTheme,
  ThemeMode,
  SupportedLanguage,
  SupportedCountry,
  DistanceUnit,
  DistanceUnitPreference,
} from '../types/settings.types';

import type {
  SettingsStorageStatus,
} from '../services/settings.storage';

// ============================================
// GREENCHARGE UK
// Settings Context
// ============================================

export interface SettingsContextValue {
  settings: AppSettings;

  resolvedTheme: ResolvedTheme;

  resolvedDistanceUnit: DistanceUnit;

  reducedMotion: boolean;

  storageStatus: SettingsStorageStatus;

  updateSettings: (
    updates: AppSettingsUpdate,
  ) => void;

  setTheme: (
    theme: ThemeMode,
  ) => void;

  setLanguage: (
    language: SupportedLanguage,
  ) => void;

  setCountry: (
    country: SupportedCountry,
  ) => void;

  setDistanceUnit: (
    unit: DistanceUnitPreference,
  ) => void;

  updateAccessibility: (
    updates: Partial<AccessibilitySettings>,
  ) => void;

  updateChargerPreferences: (
    updates: Partial<ChargerPreferences>,
  ) => void;

  updateEnergyPreferences: (
    updates: Partial<EnergyPreferences>,
  ) => void;

  resetAccessibility: () => void;

  resetSettings: () => void;
}

// ============================================
// CONTEXT INSTANCE
// ============================================

export const SettingsContext =
  createContext<SettingsContextValue | null>(
    null,
  );

SettingsContext.displayName =
  'GreenChargeUKSettingsContext';
