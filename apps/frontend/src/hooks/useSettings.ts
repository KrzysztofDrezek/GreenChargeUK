
import { useContext } from 'react';

import {
  SettingsContext,
} from '../contexts/SettingsContext';

import type {
  SettingsContextValue,
} from '../contexts/SettingsContext';

// ============================================
// GREENCHARGE UK
// Application Settings Hook
// ============================================

export function useSettings():
  SettingsContextValue {
  const context =
    useContext(SettingsContext);

  if (context === null) {
    throw new Error(
      'useSettings must be used within a SettingsProvider.',
    );
  }

  return context;
}
