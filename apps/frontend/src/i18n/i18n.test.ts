
import {
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';

import {
  getCurrentLanguage,
  getTranslationCoverage,
  getLoadedLanguages,
  hasTranslation,
  i18nReady,
  isDictionaryLoaded,
  isSupportedLanguage,
  preloadApplicationLanguage,
  resolveLanguage,
  setApplicationLanguage,
  translate,
} from './i18n';

import pl from '../locales/pl.json';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import es from '../locales/es.json';

import type {
  SupportedLanguage,
} from '../types/settings.types';

const LANGUAGES = [
  'en',
  'pl',
  'de',
  'fr',
  'es',
] as const;

const DICTIONARY_LANGUAGES = [
  'pl',
  'de',
  'fr',
  'es',
] as const;

const DICTIONARIES = {
  pl,
  de,
  fr,
  es,
};

const UNKNOWN_TEXT =
  'Unknown translation key for automated testing.';

beforeAll(async () => {
  await i18nReady;
});

afterEach(async () => {
  await setApplicationLanguage('en');
});

describe('Lazy loading dictionaries', () => {
  it('starts in English without loading foreign dictionaries', () => {
    expect(getCurrentLanguage()).toBe('en');
    expect(getLoadedLanguages()).toEqual(['en']);

    for (const language of DICTIONARY_LANGUAGES) {
      expect(isDictionaryLoaded(language)).toBe(false);
    }
  });

  it('does not require a dictionary for English', async () => {
    await preloadApplicationLanguage('en');

    expect(isDictionaryLoaded('en')).toBe(true);
    expect(getLoadedLanguages()).toEqual(['en']);
    expect(translate('Dashboard')).toBe('Dashboard');
  });

  it('uses English fallback before a dictionary is loaded', () => {
    expect(translate('Dashboard', 'pl')).toBe('Dashboard');
    expect(hasTranslation('Dashboard', 'pl')).toBe(false);
  });

  it('loads only the requested language', async () => {
    await setApplicationLanguage('pl');

    expect(getCurrentLanguage()).toBe('pl');
    expect(isDictionaryLoaded('pl')).toBe(true);
    expect(isDictionaryLoaded('de')).toBe(false);
    expect(isDictionaryLoaded('fr')).toBe(false);
    expect(isDictionaryLoaded('es')).toBe(false);

    expect(translate('Dashboard')).toBe('Panel główny');
  });

  it('retains loaded dictionaries after returning to English', async () => {
    await setApplicationLanguage('pl');
    await setApplicationLanguage('en');

    expect(isDictionaryLoaded('pl')).toBe(true);
    expect(getCurrentLanguage()).toBe('en');
    expect(translate('Dashboard')).toBe('Dashboard');
  });

  it('preloads a dictionary without changing the active language', async () => {
    await preloadApplicationLanguage('de');

    expect(isDictionaryLoaded('de')).toBe(true);
    expect(getCurrentLanguage()).toBe('en');

    expect(translate('Dashboard', 'de')).toBe('Übersicht');
  });

  it('supports concurrent requests for the same dictionary', async () => {
    await Promise.all([
      preloadApplicationLanguage('fr'),
      preloadApplicationLanguage('fr'),
      preloadApplicationLanguage('fr'),
    ]);

    expect(isDictionaryLoaded('fr')).toBe(true);

    expect(
      getLoadedLanguages().filter(
        (language) => language === 'fr',
      ),
    ).toHaveLength(1);
  });

  it('respects the latest requested language during concurrent switching', async () => {
    await Promise.all([
      setApplicationLanguage('es'),
      setApplicationLanguage('pl'),
      setApplicationLanguage('en'),
    ]);

    expect(getCurrentLanguage()).toBe('en');
    expect(translate('Dashboard')).toBe('Dashboard');
  });

  it('can load all dictionaries when required', async () => {
    await Promise.all(
      DICTIONARY_LANGUAGES.map(
        (language) => preloadApplicationLanguage(language),
      ),
    );

    expect(getLoadedLanguages().sort()).toEqual(
      [...LANGUAGES].sort(),
    );

    for (const language of LANGUAGES) {
      expect(isDictionaryLoaded(language)).toBe(true);
    }
  });
});

describe('Supported languages', () => {
  it.each(LANGUAGES)(
    'supports language %s',
    (language) => {
      expect(isSupportedLanguage(language)).toBe(true);
    },
  );

  it.each([
    'ro',
    'it',
    'ru',
    '',
    null,
    undefined,
    123,
  ])(
    'rejects unsupported language %s',
    (language) => {
      expect(isSupportedLanguage(language)).toBe(false);
    },
  );

  it.each(LANGUAGES)(
    'resolves supported language %s',
    (language) => {
      expect(resolveLanguage(language)).toBe(language);
    },
  );

  it('falls back to English for unsupported languages', () => {
    expect(resolveLanguage('invalid')).toBe('en');
    expect(resolveLanguage(null)).toBe('en');
  });
});

describe('Language switching', () => {
  it.each(LANGUAGES)(
    'switches the active language to %s',
    async (language) => {
      await setApplicationLanguage(language);

      expect(getCurrentLanguage()).toBe(language);
    },
  );

  it('uses the currently selected language', async () => {
    await setApplicationLanguage('pl');

    expect(translate('Dashboard')).toBe('Panel główny');
  });

  it('restores original English text', async () => {
    await setApplicationLanguage('pl');

    expect(translate('Dashboard')).toBe('Panel główny');

    await setApplicationLanguage('en');

    expect(translate('Dashboard')).toBe('Dashboard');
  });

  it('supports repeated language selection', async () => {
    await setApplicationLanguage('de');
    await setApplicationLanguage('de');

    expect(getCurrentLanguage()).toBe('de');
  });
});

describe('Navigation translations', () => {
  it.each([
    ['pl', 'Panel główny'],
    ['de', 'Übersicht'],
    ['fr', 'Tableau de bord'],
    ['es', 'Panel principal'],
  ] as const)(
    'translates Dashboard into %s',
    async (language, expected) => {
      await preloadApplicationLanguage(language);

      expect(
        translate('Dashboard', language),
      ).toBe(expected);
    },
  );

  it.each([
    ['pl', 'Ustawienia'],
    ['de', 'Einstellungen'],
    ['fr', 'Paramètres'],
    ['es', 'Configuración'],
  ] as const)(
    'translates Settings into %s',
    async (language, expected) => {
      await preloadApplicationLanguage(language);

      expect(
        translate('Settings', language),
      ).toBe(expected);
    },
  );

  it('preserves the application name', async () => {
    for (const language of LANGUAGES) {
      await preloadApplicationLanguage(language);

      expect(
        translate('GreenChargeUK', language),
      ).toBe('GreenChargeUK');
    }
  });
});

describe('English fallback', () => {
  beforeAll(async () => {
    await Promise.all(
      DICTIONARY_LANGUAGES.map(
        (language) => preloadApplicationLanguage(language),
      ),
    );
  });

  it.each(LANGUAGES)(
    'preserves missing translation keys in %s',
    (language) => {
      expect(
        translate(UNKNOWN_TEXT, language),
      ).toBe(UNKNOWN_TEXT);
    },
  );

  it('preserves empty text', () => {
    expect(translate('', 'pl')).toBe('');
  });

  it('preserves whitespace-only text', () => {
    expect(translate('   ', 'pl')).toBe('   ');
  });

  it('normalises whitespace when finding a translation', () => {
    expect(
      translate('  Smart   Charging  ', 'pl'),
    ).toBe('Inteligentne ładowanie');
  });

  it('decodes HTML entities in English', () => {
    expect(
      translate('Energy &amp; Emissions', 'en'),
    ).toBe('Energy & Emissions');
  });

  it('translates encoded HTML text', () => {
    expect(
      translate('Energy &amp; Emissions', 'pl'),
    ).toBe('Energia i emisje');
  });

  it('reports missing translations', () => {
    expect(
      hasTranslation(UNKNOWN_TEXT, 'pl'),
    ).toBe(false);
  });

  it('uses original English text without a dictionary', () => {
    expect(
      hasTranslation(UNKNOWN_TEXT, 'en'),
    ).toBe(true);
  });
});

describe('Dynamic translation parameters', () => {
  beforeAll(async () => {
    await Promise.all(
      DICTIONARY_LANGUAGES.map(
        (language) => preloadApplicationLanguage(language),
      ),
    );
  });

  it('interpolates English text', () => {
    expect(
      translate(
        'Charging time: {{value0}}',
        'en',
        { value0: 60 },
      ),
    ).toBe('Charging time: 60');
  });

  it('interpolates Polish text', () => {
    expect(
      translate(
        'Charging time: {{value0}}',
        'pl',
        { value0: 60 },
      ),
    ).toBe('Czas ładowania: 60');
  });

  it('supports multiple dynamic parameters', () => {
    expect(
      translate(
        'Charging stop {{value0}}: {{value1}}',
        'pl',
        {
          value0: 2,
          value1: 'Leeds',
        },
      ),
    ).toBe('Postój na ładowanie 2: Leeds');
  });

  it('preserves zero-valued parameters', () => {
    expect(
      translate(
        '{{value0}} minutes',
        'pl',
        { value0: 0 },
      ),
    ).toBe('0 min');
  });

  it('preserves missing placeholders', () => {
    expect(
      translate(
        'Charging time: {{value0}}',
        'en',
        {},
      ),
    ).toBe('Charging time: {{value0}}');
  });

  it('does not modify operator names', () => {
    expect(
      translate(
        'Remove preferred operator {{value0}}',
        'pl',
        { value0: 'bp pulse' },
      ),
    ).toBe('Usuń preferowanego operatora bp pulse');
  });

  it.each(LANGUAGES)(
    'preserves dynamic values in %s',
    (language) => {
      const result = translate(
        'Charging stop {{value0}}: {{value1}}',
        language,
        {
          value0: 42,
          value1: 'Manchester',
        },
      );

      expect(result).toContain('42');
      expect(result).toContain('Manchester');
      expect(result).not.toContain('{{value0}}');
      expect(result).not.toContain('{{value1}}');
    },
  );
});

describe('Dictionary consistency', () => {
  const expectedKeys = Object.keys(pl).sort();

  it('contains all generated static and dynamic keys', () => {
    expect(expectedKeys.length).toBeGreaterThanOrEqual(1279);
  });

  it.each(DICTIONARY_LANGUAGES)(
    'contains matching dictionary keys for %s',
    (language) => {
      expect(
        Object.keys(DICTIONARIES[language]).sort(),
      ).toEqual(expectedKeys);
    },
  );

  it.each(DICTIONARY_LANGUAGES)(
    'contains no empty translations for %s',
    (language) => {
      const values = Object.values(
        DICTIONARIES[language],
      );

      expect(
        values.every(
          (value) =>
            typeof value === 'string' &&
            value.trim().length > 0,
        ),
      ).toBe(true);
    },
  );

  it.each(DICTIONARY_LANGUAGES)(
    'preserves dynamic placeholders for %s',
    (language) => {
      const dictionary = DICTIONARIES[language];

      const placeholders = (value: string) =>
        [
          ...value.matchAll(
            /\{\{[a-zA-Z0-9_]+\}\}/g,
          ),
        ]
          .map((match) => match[0])
          .sort();

      for (const [key, value] of Object.entries(dictionary)) {
        expect(
          placeholders(value),
          `Invalid placeholders for ${key}`,
        ).toEqual(placeholders(key));
      }
    },
  );
});

describe('Translation coverage', () => {
  beforeAll(async () => {
    await Promise.all(
      DICTIONARY_LANGUAGES.map(
        (language) => preloadApplicationLanguage(language),
      ),
    );
  });

  it.each(LANGUAGES)(
    'provides complete dictionary coverage for %s',
    (language: SupportedLanguage) => {
      const coverage = getTranslationCoverage(language);

      expect(coverage.total).toBeGreaterThanOrEqual(1279);
      expect(coverage.translated).toBe(coverage.total);
      expect(coverage.missing).toBe(0);
      expect(coverage.percentage).toBe(100);
    },
  );
});
