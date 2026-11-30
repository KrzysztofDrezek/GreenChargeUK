
import {
  SUPPORTED_COUNTRIES,
  SUPPORTED_LANGUAGES,
} from '../types/settings.types';

import type {
  SupportedCountry,
  SupportedLanguage,
} from '../types/settings.types';

// ============================================
// GREENCHARGE UK
// Environment Configuration
// ============================================

interface EnvironmentConfig {
  readonly apiUrl: string;
  readonly apiTimeoutMs: number;
  readonly defaultCountry: SupportedCountry;
  readonly defaultLanguage: SupportedLanguage;
  readonly defaultTimezone: string;
  readonly isDevelopment: boolean;
  readonly isProduction: boolean;
}

// ============================================
// DEFAULT CONFIGURATION
// ============================================

const DEFAULT_API_URL =
  'https://greenchargeuk-backend.onrender.com/api';

const DEFAULT_API_TIMEOUT_MS = 90_000;

const DEFAULT_COUNTRY: SupportedCountry = 'GB';

const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

const DEFAULT_TIMEZONE = 'Europe/London';

// ============================================
// API URL VALIDATION
// ============================================

function resolveApiUrl(
  value: unknown,
): string {
  const candidate =
    typeof value === 'string' && value.trim()
      ? value.trim()
      : DEFAULT_API_URL;

  const url = new URL(candidate);

  const isLocalhost = [
    'localhost',
    '127.0.0.1',
    '[::1]',
  ].includes(url.hostname);

  const isAllowedProtocol =
    url.protocol === 'https:' ||
    (
      import.meta.env.DEV &&
      isLocalhost &&
      url.protocol === 'http:'
    );

  if (
    !isAllowedProtocol ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'Invalid GreenChargeUK API URL.',
    );
  }

  return url.toString().replace(/\/+$/, '');
}

// ============================================
// REQUEST TIMEOUT
// ============================================

function resolveTimeout(
  value: unknown,
): number {
  if (
    typeof value !== 'string' ||
    !value.trim()
  ) {
    return DEFAULT_API_TIMEOUT_MS;
  }

  const timeout = Number(value);

  if (
    !Number.isInteger(timeout) ||
    timeout < 1_000 ||
    timeout > 180_000
  ) {
    return DEFAULT_API_TIMEOUT_MS;
  }

  return timeout;
}

// ============================================
// REGIONAL CONFIGURATION
// ============================================

function resolveCountry(
  value: unknown,
): SupportedCountry {
  if (typeof value !== 'string') {
    return DEFAULT_COUNTRY;
  }

  return (
    SUPPORTED_COUNTRIES.find(
      (country) =>
        country === value.trim().toUpperCase(),
    ) ?? DEFAULT_COUNTRY
  );
}

function resolveLanguage(
  value: unknown,
): SupportedLanguage {
  if (typeof value !== 'string') {
    return DEFAULT_LANGUAGE;
  }

  return (
    SUPPORTED_LANGUAGES.find(
      (language) =>
        language === value.trim().toLowerCase(),
    ) ?? DEFAULT_LANGUAGE
  );
}

// ============================================
// TIMEZONE VALIDATION
// ============================================

function resolveTimezone(
  value: unknown,
): string {
  if (
    typeof value !== 'string' ||
    !value.trim()
  ) {
    return DEFAULT_TIMEZONE;
  }

  try {
    const timezone = value.trim();

    new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
    });

    return timezone;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

// ============================================
// APPLICATION ENVIRONMENT
// ============================================

export const env: EnvironmentConfig =
  Object.freeze({
    apiUrl: resolveApiUrl(
      import.meta.env.VITE_API_URL,
    ),

    apiTimeoutMs: resolveTimeout(
      import.meta.env.VITE_API_TIMEOUT_MS,
    ),

    defaultCountry: resolveCountry(
      import.meta.env.VITE_DEFAULT_COUNTRY,
    ),

    defaultLanguage: resolveLanguage(
      import.meta.env.VITE_DEFAULT_LANGUAGE,
    ),

    defaultTimezone: resolveTimezone(
      import.meta.env.VITE_DEFAULT_TIMEZONE,
    ),

    isDevelopment: import.meta.env.DEV,

    isProduction: import.meta.env.PROD,
  });
