
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import {
  resolveLanguage,
  translate,
  type TranslationParameters,
} from './i18n';

export type AppTranslationFunction = (
  text: string,
  parameters?: TranslationParameters,
) => string;

export function useAppTranslation(): AppTranslationFunction {
  const { i18n } = useTranslation();

  const language = resolveLanguage(i18n.language);

  return useCallback(
    (
      text: string,
      parameters?: TranslationParameters,
    ): string => {
      return translate(
        text,
        language,
        parameters,
      );
    },
    [language],
  );
}
