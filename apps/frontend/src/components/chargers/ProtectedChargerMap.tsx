
import { lazy, Suspense } from 'react';

import { LoaderCircle } from 'lucide-react';

import ErrorBoundary from '../common/ErrorBoundary';

import { useSettings } from '../../hooks/useSettings';

import type {
  ChargerMapProps,
} from './ChargerMap';

// ============================================
// GREENCHARGE UK
// Protected Lazy-loaded Charger Map
// ============================================

const ChargerMap = lazy(
  () => import('./ChargerMap'),
);

// ============================================
// MAP LOADING FALLBACK
// ============================================

function MapLoading() {
  const { reducedMotion } = useSettings();

  return (
    <div
      className="app-card p-8 flex flex-col items-center justify-center gap-4"
      role="status"
      aria-live="polite"
      style={{
        minHeight: '16rem',
      }}
    >
      <LoaderCircle
        size={32}
        className={
          reducedMotion
            ? 'text-brand'
            : 'text-brand animate-spin'
        }
        aria-hidden="true"
      />

      <p className="text-muted">
        Initialising interactive map...
      </p>
    </div>
  );
}

// ============================================
// PROTECTED MAP COMPONENT
// ============================================

export default function ProtectedChargerMap(
  props: ChargerMapProps,
) {
  return (
    <ErrorBoundary
      sectionName="Interactive charging station map"
    >
      <Suspense fallback={<MapLoading />}>
        <ChargerMap {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
