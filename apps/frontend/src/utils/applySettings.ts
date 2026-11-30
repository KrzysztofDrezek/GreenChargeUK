
import {
  COUNTRY_OPTIONS,
} from '../types/settings.types';

import type {
  AppSettings,
  ResolvedTheme,
  DistanceUnit,
} from '../types/settings.types';

import type {
  SystemPreferences,
} from '../hooks/useSystemPreferences';

// ============================================
// GREENCHARGE UK
// Application Settings Resolver
// ============================================

export interface ResolvedSettings {
  theme: ResolvedTheme;
  distanceUnit: DistanceUnit;
  reducedMotion: boolean;
  highContrast: boolean;
  forcedColours: boolean;
}

// ============================================
// RESOLVE THEME
// ============================================

export function resolveTheme(
  settings: AppSettings,

  systemPreferences: SystemPreferences,
): ResolvedTheme {
  if (settings.theme === 'system') {
    return systemPreferences.theme;
  }

  return settings.theme;
}

// ============================================
// RESOLVE DISTANCE UNIT
// ============================================

export function resolveDistanceUnit(
  settings: AppSettings,
): DistanceUnit {
  if (settings.distanceUnit !== 'auto') {
    return settings.distanceUnit;
  }

  const country =
    COUNTRY_OPTIONS.find(
      (option) =>
        option.code === settings.country,
    );

  return country?.defaultDistanceUnit ?? 'km';
}

// ============================================
// RESOLVE MOTION PREFERENCE
// ============================================

export function resolveReducedMotion(
  settings: AppSettings,

  systemPreferences: SystemPreferences,
): boolean {
  // Always respect system accessibility needs.

  if (systemPreferences.reducedMotion) {
    return true;
  }

  return (
    settings.accessibility.motionPreference ===
    'reduced'
  );
}

// ============================================
// RESOLVE HIGH CONTRAST
// ============================================

export function resolveHighContrast(
  settings: AppSettings,

  systemPreferences: SystemPreferences,
): boolean {
  return (
    settings.accessibility.highContrast ||
    systemPreferences.highContrast ||
    systemPreferences.forcedColours
  );
}

// ============================================
// RESOLVE APPLICATION SETTINGS
// ============================================

export function resolveSettings(
  settings: AppSettings,

  systemPreferences: SystemPreferences,
): ResolvedSettings {
  return {
    theme: resolveTheme(
      settings,
      systemPreferences,
    ),

    distanceUnit:
      resolveDistanceUnit(settings),

    reducedMotion:
      resolveReducedMotion(
        settings,
        systemPreferences,
      ),

    highContrast:
      resolveHighContrast(
        settings,
        systemPreferences,
      ),

    forcedColours:
      systemPreferences.forcedColours,
  };
}

// ============================================
// PWA THEME COLOURS
// ============================================

const THEME_COLOURS = {
  light: '#f1f8f4',
  dark: '#050e18',
  highContrastLight: '#ffffff',
  highContrastDark: '#000000',
} as const;

export function getThemeColour(
  resolved: ResolvedSettings,
): string {
  if (resolved.highContrast) {
    return resolved.theme === 'dark'
      ? THEME_COLOURS.highContrastDark
      : THEME_COLOURS.highContrastLight;
  }

  return THEME_COLOURS[resolved.theme];
}

// ============================================
// UPDATE BROWSER THEME COLOUR
// ============================================

function updateThemeColour(
  colour: string,
): void {
  const existing =
    document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );

  if (existing) {
    existing.content = colour;

    return;
  }

  const meta =
    document.createElement('meta');

  meta.name = 'theme-color';

  meta.content = colour;

  document.head.appendChild(meta);
}

// ============================================
// APPLY DOCUMENT SETTINGS
// ============================================

export function applySettings(
  settings: AppSettings,

  resolved: ResolvedSettings,
): void {
  if (typeof document === 'undefined') {
    return;
  }

  const root =
    document.documentElement;

  // Application appearance.

  root.dataset.theme =
    resolved.theme;

  root.dataset.themePreference =
    settings.theme;

  root.dataset.colourVision =
    settings.accessibility.colourVision;

  // Accessibility settings.

  root.dataset.fontScale =
    String(
      settings.accessibility.fontScale,
    );

  root.dataset.highContrast =
    String(resolved.highContrast);

  root.dataset.reducedMotion =
    String(resolved.reducedMotion);

  root.dataset.forcedColours =
    String(resolved.forcedColours);

  root.dataset.simplified =
    String(
      settings.accessibility.simplifiedInterface,
    );

  root.dataset.enhancedTextSpacing =
    String(
      settings.accessibility.enhancedTextSpacing,
    );

  root.dataset.showTextLabels =
    String(
      settings.accessibility.showTextLabels,
    );

  // Regional preferences.

  root.dataset.country =
    settings.country;

  root.dataset.distanceUnit =
    resolved.distanceUnit;

  // Screen reader language.

  root.lang =
    settings.language;

  root.dir = 'ltr';

  // Native browser controls.

  root.style.colorScheme =
    resolved.theme;

  // Browser and PWA interface colour.

  updateThemeColour(
    getThemeColour(resolved),
  );
}
