import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useState } from 'react';

import type {
  FormEvent,
} from 'react';

import {
  useNavigate,
} from 'react-router-dom';

import {
  Menu,
  Search,
  Sun,
  Moon,
  Monitor,
  Globe2,
  Accessibility,
  MapPin,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGES,
} from '../../types/settings.types';

import type {
  ThemeMode,
  SupportedLanguage,
} from '../../types/settings.types';

// ============================================
// HEADER TYPES
// ============================================

interface HeaderProps {
  onMenuOpen: () => void;

  onAccessibilityOpen: () => void;

  isMenuOpen: boolean;
}

// ============================================
// THEME CONFIGURATION
// ============================================

const NEXT_THEME: Record<
  ThemeMode,
  ThemeMode
> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

const THEME_LABELS: Record<
  ThemeMode,
  string
> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
};

// ============================================
// HEADER COMPONENT
// ============================================

export function Header({
  onMenuOpen,
  onAccessibilityOpen,
  isMenuOpen,
}: HeaderProps) {
  const greenChargeT = useGreenChargeTranslation();

  const navigate = useNavigate();

  const {
    settings,
    setTheme,
    setLanguage,
  } = useSettings();

  const [search, setSearch] =
    useState('');

  const ThemeIcon =
    settings.theme === 'system'
      ? Monitor
      : settings.theme === 'dark'
        ? Moon
        : Sun;

  const nextTheme =
    NEXT_THEME[settings.theme];

  // ==========================================
  // CHARGER SEARCH
  // ==========================================

  function handleSearch(
    event: FormEvent<HTMLFormElement>,
  ): void {
    event.preventDefault();

    const query = search.trim();

    if (!query) {
      navigate('/chargers');

      return;
    }

    const params =
      new URLSearchParams({
        search: query,
      });

    navigate(
      `/chargers?${params.toString()}`,
    );
  }

  // ==========================================
  // LANGUAGE SELECTION
  // ==========================================

  function handleLanguageChange(
    value: string,
  ): void {
    const language =
      SUPPORTED_LANGUAGES.find(
        (item) => item === value,
      );

    if (language) {
      setLanguage(
        language satisfies SupportedLanguage,
      );
    }
  }

  // ==========================================
  // HEADER RENDER
  // ==========================================

  return (
    <header className="app-header standalone-header">
      <div className="header-main">

        {/* MOBILE MENU */}

        <button
          type="button"
          className="app-icon-button header-menu-button"
          aria-label={greenChargeT("Open navigation")}
          aria-controls="mobile-sidebar-dialog"
          aria-expanded={isMenuOpen}
          onClick={onMenuOpen}
        >
          <Menu
            size={25}
            aria-hidden="true"
          />
        </button>

        {/* MOBILE BRAND */}

        <div className="header-mobile-brand">
          <span>
            GreenCharge
          </span>

          <span className="text-brand"><GreenChargeTranslatedText text={"UK"} fallback={"UK"} /></span>
        </div>

        {/* CHARGER SEARCH */}

        <form
          role="search"
          className="header-search"
          aria-label={greenChargeT("Search charging stations")}
          onSubmit={handleSearch}
        >
          <label
            htmlFor="header-charger-search"
            className="sr-only"
          ><GreenChargeTranslatedText text={"Search stations, locations or operators"} fallback={"Search stations, locations or operators"} /></label>

          <input
            id="header-charger-search"
            type="search"
            className="header-search-input"
            placeholder={greenChargeT("Search chargers, locations...")}
            value={search}
            maxLength={200}
            autoComplete="off"
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

          <button
            type="submit"
            className="header-search-button"
            aria-label={greenChargeT("Search")}
          >
            <Search
              size={21}
              aria-hidden="true"
            />
          </button>
        </form>

        {/* HEADER CONTROLS */}

        <div className="header-controls">

          {/* COUNTRY */}

          <div className="header-country">
            <MapPin
              size={19}
              aria-hidden="true"
            />

            <span><GreenChargeTranslatedText text={"United Kingdom"} fallback={"United Kingdom"} /></span>
          </div>

          {/* LANGUAGE */}

          <div className="header-language">
            <Globe2
              size={20}
              aria-hidden="true"
            />

            <label
              htmlFor="header-language"
              className="sr-only"
            ><GreenChargeTranslatedText text={"Application language"} fallback={"Application language"} /></label>

            <select
              id="header-language"
              className="header-language-select"
              value={settings.language}
              onChange={(event) =>
                handleLanguageChange(
                  event.target.value,
                )
              }
            >
              {LANGUAGE_OPTIONS.map(
                (language) => (
                  <option
                    key={language.code}
                    value={language.code}
                    lang={language.code}
                  >
                    {language.nativeName}
                  </option>
                ),
              )}
            </select>
          </div>

          {/* THEME SWITCH */}

          <button
            type="button"
            className="app-icon-button header-theme-button"
            aria-label={
              greenChargeT("Current theme: {{value0}}. Switch to {{value1}} theme.", { value0: String(THEME_LABELS[settings.theme]), value1: String(THEME_LABELS[nextTheme]) })
            }
            title={
              greenChargeT("Theme: {{value0}}", { value0: String(THEME_LABELS[settings.theme]) })
            }
            onClick={() =>
              setTheme(nextTheme)
            }
          >
            <ThemeIcon
              size={23}
              aria-hidden="true"
            />
          </button>

          {/* ACCESSIBILITY */}

          <button
            type="button"
            className="app-icon-button header-accessibility-button"
            aria-label={greenChargeT("Open accessibility settings")}
            aria-haspopup="dialog"
            title={greenChargeT("Accessibility settings")}
            onClick={onAccessibilityOpen}
          >
            <Accessibility
              size={25}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </header>
  );
}
