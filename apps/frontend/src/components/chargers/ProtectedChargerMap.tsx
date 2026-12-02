import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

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

      <p className="text-muted"><GreenChargeTranslatedText text={"Initialising interactive map..."} fallback={"Initialising interactive map..."} /></p>
    </div>
  );
}

// ============================================
// PROTECTED MAP COMPONENT
// ============================================

export default function ProtectedChargerMap(
  props: ChargerMapProps,
) {
  const greenChargeT = useGreenChargeTranslation();

  return (
    <ErrorBoundary
      sectionName={greenChargeT("Interactive charging station map")}
    >
      <Suspense fallback={<MapLoading />}>
        <ChargerMap {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
