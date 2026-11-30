
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type {
  ReactNode,
} from 'react';

import {
  SettingsContext,
} from '../contexts/SettingsContext';

import type {
  SettingsContextValue,
} from '../contexts/SettingsContext';

import {
  createDefaultSettings,
  SETTINGS_STORAGE_KEY,
} from '../types/settings.types';

import type {
  AppSettings,
  AppSettingsUpdate,
  ThemeMode,
  SupportedLanguage,
  SupportedCountry,
  DistanceUnitPreference,
  AccessibilitySettings,
  ChargerPreferences,
  EnergyPreferences,
} from '../types/settings.types';

import {
  loadSettings,
  saveSettings,
  mergeSettings,
  getSettingsStorageStatus,
  parseSettingsStorageEvent,
} from '../services/settings.storage';

import type {
  SettingsStorageStatus,
} from '../services/settings.storage';

import {
  useSystemPreferences,
} from '../hooks/useSystemPreferences';

import {
  applySettings,
  resolveSettings,
} from '../utils/applySettings';

// ============================================
// GREENCHARGE UK
// Application Settings Provider
// ============================================

interface SettingsProviderProps {
  children: ReactNode;
}

// ============================================
// SETTINGS PROVIDER
// ============================================

export function SettingsProvider({
  children,
}: SettingsProviderProps) {
  const [settings, setSettings] =
    useState<AppSettings>(
      loadSettings,
    );

  const [storageStatus, setStorageStatus] =
    useState<SettingsStorageStatus>(
      getSettingsStorageStatus,
    );

  const settingsRef =
    useRef<AppSettings>(settings);

  const {
    theme: systemTheme,
    reducedMotion: systemReducedMotion,
    highContrast: systemHighContrast,
    forcedColours: systemForcedColours,
  } = useSystemPreferences();

  // ==========================================
  // RESOLVED SETTINGS
  // ==========================================

  const resolved = useMemo(
    () =>
      resolveSettings(
        settings,
        {
          theme: systemTheme,

          reducedMotion:
            systemReducedMotion,

          highContrast:
            systemHighContrast,

          forcedColours:
            systemForcedColours,
        },
      ),
    [
      settings,
      systemTheme,
      systemReducedMotion,
      systemHighContrast,
      systemForcedColours,
    ],
  );

  // ==========================================
  // APPLY SETTINGS TO DOCUMENT
  // ==========================================

  useLayoutEffect(() => {
    applySettings(
      settings,
      resolved,
    );
  }, [
    settings,
    resolved,
  ]);

  // ==========================================
  // COMMIT LOCAL SETTINGS
  // ==========================================

  const commitSettings = useCallback(
    (nextSettings: AppSettings): void => {
      settingsRef.current =
        nextSettings;

      const saved =
        saveSettings(nextSettings);

      setSettings(nextSettings);

      setStorageStatus(
        saved
          ? 'available'
          : 'unavailable',
      );
    },
    [],
  );

  // ==========================================
  // CROSS-TAB SYNCHRONISATION
  // ==========================================

  useEffect(() => {
    function handleStorageEvent(
      event: StorageEvent,
    ): void {
      if (
        event.key !==
          SETTINGS_STORAGE_KEY &&
        event.key !== null
      ) {
        return;
      }

      try {
        if (
          event.storageArea !==
          window.localStorage
        ) {
          return;
        }
      } catch {
        return;
      }

      const incomingSettings =
        parseSettingsStorageEvent(
          event.newValue,
        );

      if (
        JSON.stringify(
          settingsRef.current,
        ) ===
        JSON.stringify(
          incomingSettings,
        )
      ) {
        return;
      }

      settingsRef.current =
        incomingSettings;

      setSettings(
        incomingSettings,
      );
    }

    window.addEventListener(
      'storage',
      handleStorageEvent,
    );

    return () => {
      window.removeEventListener(
        'storage',
        handleStorageEvent,
      );
    };
  }, []);

  // ==========================================
  // GENERAL SETTINGS UPDATE
  // ==========================================

  const updateSettings = useCallback(
    (updates: AppSettingsUpdate): void => {
      const nextSettings =
        mergeSettings(
          settingsRef.current,
          updates,
        );

      commitSettings(nextSettings);
    },
    [commitSettings],
  );

  // ==========================================
  // APPEARANCE
  // ==========================================

  const setTheme = useCallback(
    (theme: ThemeMode): void => {
      updateSettings({
        theme,
      });
    },
    [updateSettings],
  );

  // ==========================================
  // REGIONAL SETTINGS
  // ==========================================

  const setLanguage = useCallback(
    (language: SupportedLanguage): void => {
      updateSettings({
        language,
      });
    },
    [updateSettings],
  );

  const setCountry = useCallback(
    (country: SupportedCountry): void => {
      updateSettings({
        country,
      });
    },
    [updateSettings],
  );

  const setDistanceUnit = useCallback(
    (distanceUnit: DistanceUnitPreference): void => {
      updateSettings({
        distanceUnit,
      });
    },
    [updateSettings],
  );

  // ==========================================
  // ACCESSIBILITY
  // ==========================================

  const updateAccessibility = useCallback(
    (
      accessibility:
        Partial<AccessibilitySettings>,
    ): void => {
      updateSettings({
        accessibility,
      });
    },
    [updateSettings],
  );

  // ==========================================
  // CHARGER PREFERENCES
  // ==========================================

  const updateChargerPreferences = useCallback(
    (
      chargers:
        Partial<ChargerPreferences>,
    ): void => {
      updateSettings({
        chargers,
      });
    },
    [updateSettings],
  );

  // ==========================================
  // ENERGY PREFERENCES
  // ==========================================

  const updateEnergyPreferences = useCallback(
    (
      energy:
        Partial<EnergyPreferences>,
    ): void => {
      updateSettings({
        energy,
      });
    },
    [updateSettings],
  );

  // ==========================================
  // RESET ACCESSIBILITY SETTINGS
  // ==========================================

  const resetAccessibility = useCallback(
    (): void => {
      const defaults =
        createDefaultSettings();

      updateSettings({
        accessibility:
          defaults.accessibility,
      });
    },
    [updateSettings],
  );

  // ==========================================
  // RESET ALL APPLICATION SETTINGS
  // ==========================================

  const resetSettings = useCallback(
    (): void => {
      commitSettings(
        createDefaultSettings(),
      );
    },
    [commitSettings],
  );

  // ==========================================
  // CONTEXT VALUE
  // ==========================================

  const contextValue =
    useMemo<SettingsContextValue>(
      () => ({
        settings,

        resolvedTheme:
          resolved.theme,

        resolvedDistanceUnit:
          resolved.distanceUnit,

        reducedMotion:
          resolved.reducedMotion,

        storageStatus,

        updateSettings,

        setTheme,

        setLanguage,

        setCountry,

        setDistanceUnit,

        updateAccessibility,

        updateChargerPreferences,

        updateEnergyPreferences,

        resetAccessibility,

        resetSettings,
      }),
      [
        settings,
        resolved,
        storageStatus,
        updateSettings,
        setTheme,
        setLanguage,
        setCountry,
        setDistanceUnit,
        updateAccessibility,
        updateChargerPreferences,
        updateEnergyPreferences,
        resetAccessibility,
        resetSettings,
      ],
    );

  // ==========================================
  // PROVIDER RENDER
  // ==========================================

  return (
    <SettingsContext.Provider
      value={contextValue}
    >
      {children}
    </SettingsContext.Provider>
  );
}
