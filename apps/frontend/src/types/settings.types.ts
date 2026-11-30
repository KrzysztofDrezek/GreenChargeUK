
 // ============================================
 // GREENCHARGE UK
 // Application Settings Types
 // ============================================

 // ============================================
 // APPEARANCE
 // ============================================

export const THEME_MODES = [
  'light',
  'dark',
  'system',
] as const;

export type ThemeMode =
  typeof THEME_MODES[number];

export type ResolvedTheme =
  'light' | 'dark';

// ============================================
// SUPPORTED LANGUAGES
// ============================================

export const SUPPORTED_LANGUAGES = [
  'en',
  'pl',
  'de',
  'fr',
  'es',
] as const;

export type SupportedLanguage =
  typeof SUPPORTED_LANGUAGES[number];

export interface LanguageOption {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
}

export const LANGUAGE_OPTIONS:
  readonly LanguageOption[] = [
    {
      code: 'en',
      name: 'English',
      nativeName: 'English',
    },
    {
      code: 'pl',
      name: 'Polish',
      nativeName: 'Polski',
    },
    {
      code: 'de',
      name: 'German',
      nativeName: 'Deutsch',
    },
    {
      code: 'fr',
      name: 'French',
      nativeName: 'Français',
    },
    {
      code: 'es',
      name: 'Spanish',
      nativeName: 'Español',
    },
  ];

// ============================================
// COUNTRIES
// ============================================

export const SUPPORTED_COUNTRIES = [
  'GB',
] as const;

export type SupportedCountry =
  typeof SUPPORTED_COUNTRIES[number];

export interface CountryOption {
  code: SupportedCountry;
  name: string;
  currency: string;
  timezone: string;
  defaultDistanceUnit: DistanceUnit;
}

export const COUNTRY_OPTIONS:
  readonly CountryOption[] = [
    {
      code: 'GB',
      name: 'United Kingdom',
      currency: 'GBP',
      timezone: 'Europe/London',
      defaultDistanceUnit: 'mi',
    },
  ];

// ============================================
// DISTANCE UNITS
// ============================================

export const DISTANCE_UNIT_PREFERENCES = [
  'auto',
  'mi',
  'km',
] as const;

export type DistanceUnitPreference =
  typeof DISTANCE_UNIT_PREFERENCES[number];

export type DistanceUnit =
  'mi' | 'km';

// ============================================
// COLOUR VISION ACCESSIBILITY
// ============================================

export const COLOUR_VISION_MODES = [
  'standard',
  'protanopia',
  'deuteranopia',
  'tritanopia',
  'monochrome',
] as const;

export type ColourVisionMode =
  typeof COLOUR_VISION_MODES[number];

// ============================================
// TEXT SCALING
// ============================================

export const FONT_SCALES = [
  100,
  125,
  150,
  200,
] as const;

export type FontScale =
  typeof FONT_SCALES[number];

// ============================================
// MOTION PREFERENCES
// ============================================

export const MOTION_PREFERENCES = [
  'system',
  'reduced',
  'standard',
] as const;

export type MotionPreference =
  typeof MOTION_PREFERENCES[number];

// ============================================
// CHARGER VIEW PREFERENCES
// ============================================

export const CHARGER_VIEW_MODES = [
  'map',
  'list',
] as const;

export type ChargerViewMode =
  typeof CHARGER_VIEW_MODES[number];

// ============================================
// ENERGY VIEW PREFERENCES
// ============================================

export const ENERGY_VIEW_MODES = [
  'chart',
  'table',
] as const;

export type EnergyViewMode =
  typeof ENERGY_VIEW_MODES[number];

// ============================================
// ACCESSIBILITY SETTINGS
// ============================================

export interface AccessibilitySettings {
  colourVision: ColourVisionMode;

  fontScale: FontScale;

  highContrast: boolean;

  motionPreference: MotionPreference;

  simplifiedInterface: boolean;

  enhancedTextSpacing: boolean;

  showTextLabels: boolean;
}

// ============================================
// CHARGER PREFERENCES
// ============================================

export interface ChargerPreferences {
  preferredOperators: string[];

  prioritisePreferredOperators: boolean;

  defaultView: ChargerViewMode;
}

// ============================================
// ENERGY PREFERENCES
// ============================================

export interface EnergyPreferences {
  defaultView: EnergyViewMode;

  defaultChargingDuration: ChargingDuration;
}

export const CHARGING_DURATIONS = [
  1,
  2,
  3,
  4,
  5,
  6,
] as const;

export type ChargingDuration =
  typeof CHARGING_DURATIONS[number];

// ============================================
// APPLICATION SETTINGS
// ============================================

export interface AppSettings {
  theme: ThemeMode;

  language: SupportedLanguage;

  country: SupportedCountry;

  distanceUnit: DistanceUnitPreference;

  accessibility: AccessibilitySettings;

  chargers: ChargerPreferences;

  energy: EnergyPreferences;
}

// ============================================
// PARTIAL SETTINGS UPDATES
// ============================================

export interface AppSettingsUpdate {
  theme?: ThemeMode;

  language?: SupportedLanguage;

  country?: SupportedCountry;

  distanceUnit?: DistanceUnitPreference;

  accessibility?: Partial<
    AccessibilitySettings
  >;

  chargers?: Partial<
    ChargerPreferences
  >;

  energy?: Partial<
    EnergyPreferences
  >;
}

// ============================================
// STORAGE VERSION
// ============================================

export const SETTINGS_SCHEMA_VERSION = 1;

export const SETTINGS_STORAGE_KEY =
  'greenchargeuk.settings';

// ============================================
// DEFAULT SETTINGS FACTORY
// ============================================

export function createDefaultSettings():
  AppSettings {
  return {
    theme: 'system',

    language: 'en',

    country: 'GB',

    distanceUnit: 'auto',

    accessibility: {
      colourVision: 'standard',

      fontScale: 100,

      highContrast: false,

      motionPreference: 'system',

      simplifiedInterface: false,

      enhancedTextSpacing: false,

      showTextLabels: true,
    },

    chargers: {
      preferredOperators: [],

      prioritisePreferredOperators: false,

      defaultView: 'map',
    },

    energy: {
      defaultView: 'chart',

      defaultChargingDuration: 3,
    },
  };
}
