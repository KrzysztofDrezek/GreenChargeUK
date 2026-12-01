
import { StrictMode } from 'react';

import { createRoot } from 'react-dom/client';

import { BrowserRouter } from 'react-router-dom';

import { SettingsProvider } from './providers/SettingsProvider';

import App from './App';

import './index.css';

import { LanguageProvider } from './i18n/LanguageProvider';

// ============================================
// GREENCHARGE UK
// Application Entry Point
// ============================================

const rootElement =
  document.getElementById('root');

if (!rootElement) {
  throw new Error(
    'GreenChargeUK root element was not found.',
  );
}

createRoot(rootElement).render(
  <StrictMode>
  <SettingsProvider>
    <LanguageProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </LanguageProvider>
  </SettingsProvider>
</StrictMode>,
);
