
import { env } from '../config/env';

import type {
  SupportedLanguage,
  DistanceUnit,
} from '../types/settings.types';

// ============================================
// GREENCHARGE UK
// Shared Display Formatters
// ============================================

const LOCALES: Record<SupportedLanguage, string> = {
  en: 'en-GB',
  pl: 'pl-PL',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
};

const UNAVAILABLE_VALUE = '—';

const KM_PER_MILE = 1.609344;

// ============================================
// LOCALE
// ============================================

export function resolveLocale(
  language: SupportedLanguage = 'en',
): string {
  return LOCALES[language] ?? 'en-GB';
}

// ============================================
// NUMBER FORMATTING
// ============================================

export function formatNumber(
  value: number | null | undefined,
  language: SupportedLanguage = 'en',
  fractionDigits = 0,
): string {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return UNAVAILABLE_VALUE;
  }

  return new Intl.NumberFormat(
    resolveLocale(language),
    {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    },
  ).format(value);
}

// ============================================
// PERCENTAGE FORMATTING
// ============================================

export function formatPercentage(
  value: number | null | undefined,
  language: SupportedLanguage = 'en',
  fractionDigits = 2,
): string {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return UNAVAILABLE_VALUE;
  }

  return new Intl.NumberFormat(
    resolveLocale(language),
    {
      style: 'percent',
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    },
  ).format(value / 100);
}

// ============================================
// DATE VALIDATION
// ============================================

function parseDate(
  value: string | Date | null | undefined,
): Date | null {
  if (!value) {
    return null;
  }

  const date =
    value instanceof Date
      ? value
      : new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

// ============================================
// SHORT DATE
// ============================================

export function formatDate(
  value: string | Date | null | undefined,
  language: SupportedLanguage = 'en',
): string {
  const date = parseDate(value);

  if (!date) {
    return UNAVAILABLE_VALUE;
  }

  return new Intl.DateTimeFormat(
    resolveLocale(language),
    {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: env.defaultTimezone,
    },
  ).format(date);
}

// ============================================
// FULL DATE
// ============================================

export function formatFullDate(
  value: string | Date | null | undefined,
  language: SupportedLanguage = 'en',
): string {
  const date = parseDate(value);

  if (!date) {
    return UNAVAILABLE_VALUE;
  }

  return new Intl.DateTimeFormat(
    resolveLocale(language),
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: env.defaultTimezone,
    },
  ).format(date);
}

// ============================================
// TIME FORMATTING
// ============================================

export function formatTime(
  value: string | Date | null | undefined,
  language: SupportedLanguage = 'en',
): string {
  const date = parseDate(value);

  if (!date) {
    return UNAVAILABLE_VALUE;
  }

  return new Intl.DateTimeFormat(
    resolveLocale(language),
    {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: env.defaultTimezone,
    },
  ).format(date);
}

// ============================================
// DATE AND TIME
// ============================================

export function formatDateTime(
  value: string | Date | null | undefined,
  language: SupportedLanguage = 'en',
): string {
  const date = parseDate(value);

  if (!date) {
    return UNAVAILABLE_VALUE;
  }

  return new Intl.DateTimeFormat(
    resolveLocale(language),
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: env.defaultTimezone,
      timeZoneName: 'short',
    },
  ).format(date);
}

// ============================================
// CHARGING WINDOW
// ============================================

export function formatChargingWindow(
  from: string,
  to: string,
  language: SupportedLanguage = 'en',
): string {
  const start = parseDate(from);
  const end = parseDate(to);

  if (
    !start ||
    !end ||
    end.getTime() <= start.getTime()
  ) {
    return UNAVAILABLE_VALUE;
  }

  const formatter = new Intl.DateTimeFormat(
    resolveLocale(language),
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: env.defaultTimezone,
    },
  );

  const sameDay =
    formatter.format(start) ===
    formatter.format(end);

  if (sameDay) {
    return (
      `${formatTime(start, language)} – ` +
      `${formatTime(end, language)}`
    );
  }

  return (
    `${formatDate(start, language)} ` +
    `${formatTime(start, language)} – ` +
    `${formatDate(end, language)} ` +
    `${formatTime(end, language)}`
  );
}

// ============================================
// DISTANCE FORMATTING
// ============================================

export function formatDistance(
  distanceKm: number | null | undefined,
  unit: DistanceUnit = 'mi',
  language: SupportedLanguage = 'en',
): string {
  if (
    distanceKm === null ||
    distanceKm === undefined ||
    !Number.isFinite(distanceKm) ||
    distanceKm < 0
  ) {
    return UNAVAILABLE_VALUE;
  }

  const value =
    unit === 'mi'
      ? distanceKm / KM_PER_MILE
      : distanceKm;

  return new Intl.NumberFormat(
    resolveLocale(language),
    {
      style: 'unit',
      unit: unit === 'mi' ? 'mile' : 'kilometer',
      unitDisplay: 'short',
      maximumFractionDigits: 1,
    },
  ).format(value);
}

// ============================================
// TRAVEL DURATION
// ============================================

export function formatTravelDuration(
  durationMinutes: number | null | undefined,
  language: SupportedLanguage = 'en',
): string {
  if (
    durationMinutes === null ||
    durationMinutes === undefined ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes < 0
  ) {
    return UNAVAILABLE_VALUE;
  }

  const totalMinutes =
    Math.round(durationMinutes);

  const hours =
    Math.floor(totalMinutes / 60);

  const minutes =
    totalMinutes % 60;

  const locale = resolveLocale(language);

  const hourFormatter =
    new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'hour',
      unitDisplay: 'short',
    });

  const minuteFormatter =
    new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'minute',
      unitDisplay: 'short',
    });

  if (hours === 0) {
    return minuteFormatter.format(minutes);
  }

  if (minutes === 0) {
    return hourFormatter.format(hours);
  }

  return (
    `${hourFormatter.format(hours)} ` +
    `${minuteFormatter.format(minutes)}`
  );
}

// ============================================
// CHARGER POWER
// ============================================

export function formatPower(
  powerKw: number | null | undefined,
  language: SupportedLanguage = 'en',
): string {
  if (
    powerKw === null ||
    powerKw === undefined ||
    !Number.isFinite(powerKw) ||
    powerKw < 0
  ) {
    return UNAVAILABLE_VALUE;
  }

  const formatted = new Intl.NumberFormat(
    resolveLocale(language),
    {
      maximumFractionDigits: 1,
    },
  ).format(powerKw);

  return `${formatted} kW`;
}
