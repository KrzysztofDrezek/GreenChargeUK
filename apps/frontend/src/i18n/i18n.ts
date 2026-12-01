
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import pl from '../locales/pl.json';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import es from '../locales/es.json';

import type {
  SupportedLanguage,
} from '../types/settings.types';

type TranslationDictionary = Record<string, string>;

export type TranslationParameters = Record<
  string,
  string | number
>;

const dictionaries: Record<
  Exclude<SupportedLanguage, 'en'>,
  TranslationDictionary
> = {
  pl,
  de,
  fr,
  es,
};

const supportedLanguages: readonly SupportedLanguage[] = [
  'en',
  'pl',
  'de',
  'fr',
  'es',
];

const htmlEntities: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&#39;': "'",
  '&nbsp;': '\u00a0',
};

export const i18n = i18next.createInstance();

function decodeText(text: string): string {
  return text.replace(
    /&(?:amp|lt|gt|quot|apos|nbsp|#39);/g,
    (entity) => htmlEntities[entity] ?? entity,
  );
}

function normaliseText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function isSupportedLanguage(
  language: unknown,
): language is SupportedLanguage {
  return (
    typeof language === 'string' &&
    supportedLanguages.some(
      (supported) => supported === language,
    )
  );
}

export function resolveLanguage(
  language: unknown,
): SupportedLanguage {
  return isSupportedLanguage(language)
    ? language
    : 'en';
}

export const i18nReady = i18n
  .use(initReactI18next)
  .init({
    lng: 'en',
    fallbackLng: 'en',
    supportedLngs: [...supportedLanguages],
    load: 'currentOnly',
    resources: {
      en: {
        translation: {},
      },
      pl: {
        translation: dictionaries.pl,
      },
      de: {
        translation: dictionaries.de,
      },
      fr: {
        translation: dictionaries.fr,
      },
      es: {
        translation: dictionaries.es,
      },
    },
    defaultNS: 'translation',
    ns: ['translation'],
    keySeparator: false,
    nsSeparator: false,
    pluralSeparator: '_',
    contextSeparator: '_',
    returnNull: false,
    returnEmptyString: false,
    saveMissing: false,
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
      bindI18n: 'languageChanged',
    },
    debug: false,
  });

export function getCurrentLanguage(): SupportedLanguage {
  return resolveLanguage(i18n.language);
}

export async function setApplicationLanguage(
  language: SupportedLanguage,
): Promise<void> {
  await i18nReady;

  const resolved = resolveLanguage(language);

  if (getCurrentLanguage() !== resolved) {
    await i18n.changeLanguage(resolved);
  }
}

function interpolate(
  text: string,
  parameters?: TranslationParameters,
): string {
  if (!parameters) {
    return text;
  }

  return text.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (placeholder: string, key: string) => {
      const value = parameters[key];

      return value === undefined
        ? placeholder
        : String(value);
    },
  );
}

function getDictionaryTranslation(
  key: string,
  language: SupportedLanguage,
): string | undefined {
  if (language === 'en') {
    return undefined;
  }

  const dictionary = dictionaries[language];

  if (
    !Object.prototype.hasOwnProperty.call(
      dictionary,
      key,
    )
  ) {
    return undefined;
  }

  const translation = dictionary[key];

  return typeof translation === 'string' &&
    translation.trim().length > 0
    ? translation
    : undefined;
}

export function translate(
  text: string,
  language: SupportedLanguage = getCurrentLanguage(),
  parameters?: TranslationParameters,
): string {
  if (!text.trim()) {
    return text;
  }

  const key = normaliseText(text);
  const decoded = decodeText(key);

  if (language === 'en') {
    return interpolate(
      decodeText(text),
      parameters,
    );
  }

  const translation =
    getDictionaryTranslation(key, language) ??
    getDictionaryTranslation(decoded, language);

  return interpolate(
    decodeText(translation ?? text),
    parameters,
  );
}

export function hasTranslation(
  text: string,
  language: SupportedLanguage,
): boolean {
  if (language === 'en') {
    return true;
  }

  const key = normaliseText(text);

  return (
    getDictionaryTranslation(key, language) !== undefined ||
    getDictionaryTranslation(
      decodeText(key),
      language,
    ) !== undefined
  );
}

export function getTranslationCoverage(
  language: SupportedLanguage,
): {
  total: number;
  translated: number;
  missing: number;
  percentage: number;
} {
  const keys = new Set(
    Object.values(dictionaries).flatMap(
      (dictionary) => Object.keys(dictionary),
    ),
  );

  const total = keys.size;

  const translated = [...keys].filter(
    (key) => hasTranslation(key, language),
  ).length;

  return {
    total,
    translated,
    missing: total - translated,
    percentage:
      total === 0
        ? 100
        : (translated / total) * 100,
  };
}

export default i18n;
