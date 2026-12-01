
import {
  useEffect,
  type ReactNode,
} from 'react';

import { I18nextProvider } from 'react-i18next';

import { useSettings } from '../hooks/useSettings';

import {
  i18n,
  setApplicationLanguage,
} from './i18n';

interface LanguageProviderProps {
  children: ReactNode;
}

export function LanguageProvider({
  children,
}: LanguageProviderProps) {
  const { settings } = useSettings();

  const language = settings.language;

  useEffect(() => {
    void setApplicationLanguage(language).catch(
      (error: unknown) => {
        console.error(
          'Unable to change application language.',
          error,
        );
      },
    );
  }, [language]);

  return (
    <I18nextProvider i18n={i18n}>
      {children}
    </I18nextProvider>
  );
}
