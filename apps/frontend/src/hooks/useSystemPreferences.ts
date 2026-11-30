
import { useSyncExternalStore } from 'react';

import type {
  ResolvedTheme,
} from '../types/settings.types';

// ============================================
// GREENCHARGE UK
// System Preferences
// ============================================

const DARK_MODE_QUERY =
  '(prefers-color-scheme: dark)';

const REDUCED_MOTION_QUERY =
  '(prefers-reduced-motion: reduce)';

const HIGH_CONTRAST_QUERY =
  '(prefers-contrast: more)';

const FORCED_COLOURS_QUERY =
  '(forced-colors: active)';

// ============================================
// SYSTEM PREFERENCES TYPES
// ============================================

export interface SystemPreferences {
  theme: ResolvedTheme;
  reducedMotion: boolean;
  highContrast: boolean;
  forcedColours: boolean;
}

// ============================================
// MEDIA QUERY STORE
// ============================================

function createMediaQueryStore(
  query: string,
) {
  function getMediaQuery():
    MediaQueryList | null {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return null;
    }

    return window.matchMedia(query);
  }

  function getSnapshot(): boolean {
    return getMediaQuery()?.matches ?? false;
  }

  function getServerSnapshot(): boolean {
    return false;
  }

  function subscribe(
    onStoreChange: () => void,
  ): () => void {
    const mediaQuery = getMediaQuery();

    if (!mediaQuery) {
      return () => {};
    }

    mediaQuery.addEventListener(
      'change',
      onStoreChange,
    );

    return () => {
      mediaQuery.removeEventListener(
        'change',
        onStoreChange,
      );
    };
  }

  return {
    subscribe,
    getSnapshot,
    getServerSnapshot,
  };
}

// ============================================
// SYSTEM PREFERENCE STORES
// ============================================

const darkModeStore =
  createMediaQueryStore(
    DARK_MODE_QUERY,
  );

const reducedMotionStore =
  createMediaQueryStore(
    REDUCED_MOTION_QUERY,
  );

const highContrastStore =
  createMediaQueryStore(
    HIGH_CONTRAST_QUERY,
  );

const forcedColoursStore =
  createMediaQueryStore(
    FORCED_COLOURS_QUERY,
  );

// ============================================
// SYSTEM PREFERENCES HOOK
// ============================================

export function useSystemPreferences():
  SystemPreferences {
  const prefersDark =
    useSyncExternalStore(
      darkModeStore.subscribe,
      darkModeStore.getSnapshot,
      darkModeStore.getServerSnapshot,
    );

  const reducedMotion =
    useSyncExternalStore(
      reducedMotionStore.subscribe,
      reducedMotionStore.getSnapshot,
      reducedMotionStore.getServerSnapshot,
    );

  const highContrast =
    useSyncExternalStore(
      highContrastStore.subscribe,
      highContrastStore.getSnapshot,
      highContrastStore.getServerSnapshot,
    );

  const forcedColours =
    useSyncExternalStore(
      forcedColoursStore.subscribe,
      forcedColoursStore.getSnapshot,
      forcedColoursStore.getServerSnapshot,
    );

  return {
    theme: prefersDark
      ? 'dark'
      : 'light',

    reducedMotion,

    highContrast:
      highContrast || forcedColours,

    forcedColours,
  };
}
