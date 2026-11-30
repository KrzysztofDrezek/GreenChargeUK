
import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';

import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from 'react-router-dom';

import { LoaderCircle } from 'lucide-react';

import { AppLayout } from './components/layout/AppLayout';
import ErrorBoundary from './components/common/ErrorBoundary';

import DashboardPage from './pages/DashboardPage';

import { useSettings } from './hooks/useSettings';

import './styles/layout.css';
import './styles/accessibility.css';

// ============================================
// GREENCHARGE UK
// Protected Application Routing
// ============================================

// LAZY-LOADED PAGES

const ChargersPage = lazy(
  () => import('./pages/ChargersPage'),
);

// ============================================
// PAGE LOADING FALLBACK
// ============================================

function PageLoading() {
  const { reducedMotion } = useSettings();

  return (
    <div
      className="app-card flex flex-col items-center justify-center gap-4 p-8"
      role="status"
      aria-live="polite"
      style={{ minHeight: '20rem' }}
    >
      <LoaderCircle
        size={36}
        className={
          reducedMotion
            ? 'text-brand'
            : 'text-brand animate-spin'
        }
        aria-hidden="true"
      />

      <p className="text-muted font-medium">
        Loading page...
      </p>
    </div>
  );
}

// ============================================
// PROTECTED PAGE WRAPPER
// ============================================

interface ProtectedPageProps {
  children: ReactNode;
  sectionName: string;
}

function ProtectedPage({
  children,
  sectionName,
}: ProtectedPageProps) {
  const location = useLocation();

  return (
    <ErrorBoundary
      key={`${location.pathname}:${location.search}`}
      sectionName={sectionName}
    >
      <Suspense fallback={<PageLoading />}>
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}

// ============================================
// TEMPORARY PAGE PLACEHOLDER
// ============================================

interface PagePlaceholderProps {
  title: string;
  description: string;
}

function PagePlaceholder({
  title,
  description,
}: PagePlaceholderProps) {
  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">
          {title}
        </h1>

        <p className="text-muted mt-2">
          {description}
        </p>
      </header>

      <div className="app-card p-6">
        <p className="font-semibold">
          This section is under development.
        </p>

        <p className="text-muted mt-2">
          Additional functionality will be
          available in a future update.
        </p>
      </div>
    </section>
  );
}

// ============================================
// APPLICATION ROUTES
// ============================================

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>

        {/* DASHBOARD */}

        <Route
          index
          element={
            <ProtectedPage sectionName="Dashboard">
              <DashboardPage />
            </ProtectedPage>
          }
        />

        {/* CHARGER CATALOGUE */}

        <Route
          path="chargers"
          element={
            <ProtectedPage sectionName="Charging station catalogue">
              <ChargersPage />
            </ProtectedPage>
          }
        />

        {/* JOURNEY PLANNER */}

        <Route
          path="journey-planner"
          element={
            <ProtectedPage sectionName="Journey Planner">
              <PagePlaceholder
                title="Journey Planner"
                description="Plan your electric vehicle journey and optimise charging stops along your route."
              />
            </ProtectedPage>
          }
        />

        {/* SMART CHARGING */}

        <Route
          path="smart-charging"
          element={
            <ProtectedPage sectionName="Smart Charging">
              <PagePlaceholder
                title="Smart Charging"
                description="Find the best time to charge your vehicle using electricity generation forecasts."
              />
            </ProtectedPage>
          }
        />

        {/* RESERVATIONS */}

        <Route
          path="reservations"
          element={
            <ProtectedPage sectionName="Reservations">
              <PagePlaceholder
                title="Reservations"
                description="Create and manage your demonstration charging reservations."
              />
            </ProtectedPage>
          }
        />

        {/* ENERGY AND EMISSIONS */}

        <Route
          path="energy"
          element={
            <ProtectedPage sectionName="Energy & Emissions">
              <PagePlaceholder
                title="Energy & Emissions"
                description="Explore electricity generation and clean energy forecasts."
              />
            </ProtectedPage>
          }
        />

        {/* APPLICATION SETTINGS */}

        <Route
          path="settings"
          element={
            <ProtectedPage sectionName="Settings">
              <PagePlaceholder
                title="Settings"
                description="Manage your application preferences, charging operators and accessibility options."
              />
            </ProtectedPage>
          }
        />

        {/* UNKNOWN ROUTES */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Route>
    </Routes>
  );
}
