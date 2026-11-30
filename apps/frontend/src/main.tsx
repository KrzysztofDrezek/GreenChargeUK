
import { StrictMode } from 'react';

import { createRoot } from 'react-dom/client';

import { BrowserRouter } from 'react-router-dom';

import { SettingsProvider } from './providers/SettingsProvider';

import App from './App';

import './index.css';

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
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </SettingsProvider>
  </StrictMode>,
);
