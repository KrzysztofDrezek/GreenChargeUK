import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  Suspense,
  useEffect,
  useId,
  useRef,
} from 'react';

import {
  Map,
  X,
  LoaderCircle,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import type {
  ChargerMapProps,
} from './ChargerMap';

import ChargerMap from './ProtectedChargerMap';

// ============================================
// COMPONENT PROPERTIES
// ============================================

interface ChargerMapDialogProps
  extends Omit<
    ChargerMapProps,
    'onExpand' | 'height'
  > {
  isOpen: boolean;
  onClose: () => void;
}

// ============================================
// MAP DIALOG
// ============================================

export default function ChargerMapDialog({
  isOpen,
  onClose,
  chargers,
  selectedChargerId,
  userLocation,
  routeCoordinates,
  onSelectCharger,
  onViewportChange,
  initialViewport,
  isLoading,
  autoFit,
  fitKey,
}: ChargerMapDialogProps) {
  const greenChargeT = useGreenChargeTranslation();

  const { reducedMotion } = useSettings();

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const titleId = useId();

  // ==========================================
  // DIALOG LIFECYCLE
  // ==========================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (isOpen && !dialog.open) {
      dialog.showModal();
    }

    if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // ==========================================
  // DIALOG RENDER
  // ==========================================

  return (
    <dialog
      ref={dialogRef}
      className="charger-map-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      style={{
        width: 'min(96vw, 100rem)',
        maxWidth: '96vw',
        maxHeight: '96dvh',
        margin: 'auto',
        padding: 0,
        borderRadius: '1rem',
        border: '1px solid var(--color-line)',
        background: 'var(--color-surface)',
        color: 'var(--color-content)',
        overflowY: 'auto',
      }}
    >
      {/* DIALOG HEADER */}

      <header className="charger-map-dialog-header flex items-center justify-between gap-3 p-4 border-b border-line">
        <div className="flex items-center gap-3 min-w-0">
          <Map
            size={25}
            className="text-brand shrink-0"
            aria-hidden="true"
          />

          <h2
            id={titleId}
            className="text-xl font-bold"
          ><GreenChargeTranslatedText text={"Interactive Charging Map"} fallback={"Interactive Charging Map"} /></h2>
        </div>

        <button
          type="button"
          className="app-icon-button shrink-0"
          aria-label={greenChargeT("Close interactive map")}
          onClick={onClose}
        >
          <X
            size={24}
            aria-hidden="true"
          />
        </button>
      </header>

      {/* MAP CONTENT */}

      {isOpen && (
        <div className="charger-map-dialog-content p-3">
          <Suspense
            fallback={
              <div
                className="flex flex-col items-center justify-center gap-4"
                role="status"
                style={{
                  minHeight: '50dvh',
                }}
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

                <p className="text-muted">
                  Initialising interactive map...
                </p>
              </div>
            }
          >
            <ChargerMap
              chargers={chargers}
              selectedChargerId={
                selectedChargerId
              }
              userLocation={userLocation}
              routeCoordinates={
                routeCoordinates
              }
              onSelectCharger={
                onSelectCharger
              }
              onViewportChange={
                onViewportChange
              }
              initialViewport={
                initialViewport
              }
              isLoading={isLoading}
              autoFit={autoFit}
              fitKey={fitKey}
              height="clamp(14rem, 65dvh, 60rem)"
            />
          </Suspense>
        </div>
      )}
    </dialog>
  );
}
