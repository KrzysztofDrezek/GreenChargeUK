
import { useTranslation } from 'react-i18next';

import {
  hasTranslation,
  resolveLanguage,
  translate,
  type TranslationParameters,
} from './i18n';

interface TranslatedTextProps {
  text: string;
  fallback?: string;
  parameters?: TranslationParameters;
}

export function TranslatedText({
  text,
  fallback,
  parameters,
}: TranslatedTextProps) {
  const { i18n } = useTranslation();

  const language = resolveLanguage(i18n.language);
  const original = fallback ?? text;

  if (
    language === 'en' ||
    !hasTranslation(text, language)
  ) {
    return (
      <>
        {translate(original, 'en', parameters)}
      </>
    );
  }

  const translated = translate(
    text,
    language,
    parameters,
  );

  const leadingWhitespace =
    original.match(/^\s*/)?.[0] ?? '';

  const trailingWhitespace =
    original.match(/\s*$/)?.[0] ?? '';

  return (
    <>
      {leadingWhitespace}
      {translated.trim()}
      {trailingWhitespace}
    </>
  );
}
