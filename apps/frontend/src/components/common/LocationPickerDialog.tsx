import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
} from 'react';

import {
  LoaderCircle,
  MapPinned,
  X,
} from 'lucide-react';

import ErrorBoundary from './ErrorBoundary';

import type {
  GeocodingCountry,
  SelectedLocation,
} from '../../types/geocoding.types';

// ============================================
// LAZY LOADING
// ============================================

const LocationPickerMap = lazy(
  () => import('./LocationPickerMap'),
);

// ============================================
// COMPONENT PROPS
// ============================================

export interface LocationPickerDialogProps {
  isOpen: boolean;
  onClose: () => void;

  onSelect: (
    location: SelectedLocation,
  ) => void;

  value?: SelectedLocation | null;

  countryCode?: GeocodingCountry;

  title?: string;

  disabled?: boolean;
}

// ============================================
// LOADING FALLBACK
// ============================================

function MapLoadingFallback() {
  return (
    <div
      className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface-secondary p-6 text-center"
      role="status"
      aria-live="polite"
    >
      <LoaderCircle
        size={32}
        className="animate-spin text-primary"
        aria-hidden="true"
      />

      <p className="font-medium"><GreenChargeTranslatedText text={"Loading location map..."} fallback={"Loading location map..."} /></p>

      <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Preparing the interactive map."} fallback={"Preparing the interactive map."} /></p>
    </div>
  );
}

// ============================================
// LOCATION PICKER DIALOG
// ============================================

export default function LocationPickerDialog({
  isOpen,
  onClose,
  onSelect,

  value = null,

  countryCode = 'GB',

  title = 'Choose a location',

  disabled = false,
}: LocationPickerDialogProps) {
  const greenChargeT = useGreenChargeTranslation();

  const dialogRef =
    useRef<HTMLDialogElement | null>(null);

  const previousFocusRef =
    useRef<HTMLElement | null>(null);

  const titleId = useId();
  const descriptionId = useId();

  // ==========================================
  // DIALOG LIFECYCLE
  // ==========================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !isOpen) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      const previousFocus =
        previousFocusRef.current;

      if (previousFocus?.isConnected) {
        previousFocus.focus();
      }

      previousFocusRef.current = null;
    };
  }, [isOpen]);

  // ==========================================
  // LOCATION CONFIRMATION
  // ==========================================

  function handleSelect(
    location: SelectedLocation,
  ): void {
    if (disabled) {
      return;
    }

    onSelect(location);
    onClose();
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 m-auto max-h-[94dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-content shadow-2xl backdrop:bg-black/60"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const bounds =
            event.currentTarget.getBoundingClientRect();

          const outsideDialog =
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom;

          if (outsideDialog) {
            onClose();
          }
        }
      }}
    >
      {isOpen && (
        <div className="flex min-w-0 flex-col">
          {/* Dialog header */}

          <header className="sticky top-0 z-10 flex min-w-0 items-start justify-between gap-3 border-b border-line bg-surface p-4 sm:p-5">
            <div className="flex min-w-0 items-start gap-3">
              <MapPinned
                size={24}
                className="mt-1 shrink-0 text-primary"
                aria-hidden="true"
              />

              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-lg font-semibold wrap-break-word"
                >
                  {title}
                </h2>

                <p
                  id={descriptionId}
                  className="mt-1 text-sm text-muted"
                ><GreenChargeTranslatedText text={"Choose the exact location you want to use."} fallback={"Choose the exact location you want to use."} /></p>
              </div>
            </div>

            <button
              type="button"
              className="app-icon-button min-h-11 min-w-11 shrink-0"
              aria-label={greenChargeT("Close location picker")}
              title={greenChargeT("Close location picker")}
              onClick={onClose}
            >
              <X
                size={22}
                aria-hidden="true"
              />
            </button>
          </header>

          {/* Dialog content */}

          <div className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
            <ErrorBoundary
              sectionName={greenChargeT("Location picker map")}
            >
              <Suspense
                fallback={<MapLoadingFallback />}
              >
                <LocationPickerMap
                  value={value}
                  countryCode={countryCode}
                  onSelect={handleSelect}
                  onCancel={onClose}
                  disabled={disabled}
                  height="clamp(14rem, 55dvh, 42rem)"
                />
              </Suspense>
            </ErrorBoundary>

            {/* Privacy information */}

            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"The map uses OpenStreetMap tiles. Selecting a location does not automatically save it or create a reservation."} fallback={"The map uses OpenStreetMap tiles. Selecting a location does not automatically save it or create a reservation."} /></p>
          </div>
        </div>
      )}
    </dialog>
  );
}
