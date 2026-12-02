import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useEffect,
  useId,
  useRef,
} from 'react';

import {
  MapPin,
  Zap,
  Plug,
  X,
  Navigation,
  CalendarDays,
  ExternalLink,
  Info,
  AlertCircle,
  LoaderCircle,
  Star,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  useChargerDetails,
} from '../../hooks/useChargers';

import {
  CHARGER_ACCESS_LABELS,
  CHARGER_ACCESS_COLOURS,
  CHARGER_ACCESS_SYMBOLS,
  BOOKING_ELIGIBILITY_LABELS,
} from '../../types/charger.types';

import type {
  ChargerDetails as ChargerDetailsData,
} from '../../types/charger.types';

import {
  formatNumber,
  formatPower,
  formatDateTime,
} from '../../utils/formatters';

// ============================================
// GREENCHARGE UK
// Charger Details Dialog
// ============================================

interface ChargerDetailsProps {
  chargerId: string | null;

  onClose: () => void;

  onReserve?: (
    charger: ChargerDetailsData,
  ) => void;

  onRoute?: (
    charger: ChargerDetailsData,
  ) => void;
}

// ============================================
// EXTERNAL LINK VALIDATION
// ============================================

function getSafeExternalUrl(
  value: string | null | undefined,
): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);

    if (
      url.protocol !== 'https:' &&
      url.protocol !== 'http:'
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

// ============================================
// DETAILS COMPONENT
// ============================================

export default function ChargerDetails({
  chargerId,
  onClose,
  onReserve,
  onRoute,
}: ChargerDetailsProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    reducedMotion,
  } = useSettings();

  const language = settings.language;

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const titleId = useId();

  const result =
    useChargerDetails(chargerId);

  const charger = result.data;

  const category =
    charger?.access?.category ?? 'unknown';

  const bookingEligibility =
    charger?.access?.bookingEligibility ??
    'unavailable';

  const preferredOperator =
    Boolean(
      charger?.operator &&
      settings.chargers.preferredOperators.some(
        (operator) =>
          operator.trim().toLowerCase() ===
          charger.operator?.trim().toLowerCase(),
      ),
    );

  const address = [
    charger?.address,
    charger?.city,
    charger?.postcode,
  ]
    .filter(Boolean)
    .join(', ');

  const powers =
    charger?.connectors
      .map((connector) => connector.powerKw)
      .filter(
        (power): power is number =>
          power !== null &&
          Number.isFinite(power) &&
          power > 0,
      ) ?? [];

  const maximumPower =
    powers.length > 0
      ? Math.max(...powers)
      : null;

  const providerWebsite =
    getSafeExternalUrl(
      charger?.attribution.providerWebsite,
    );

  const sourceUrl =
    getSafeExternalUrl(
      charger?.attribution.sourceUrl,
    );

  // ==========================================
  // NATIVE DIALOG LIFECYCLE
  // ==========================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (chargerId && !dialog.open) {
      dialog.showModal();
    }

    if (!chargerId && dialog.open) {
      dialog.close();
    }
  }, [chargerId]);

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

  return (
    <dialog
      ref={dialogRef}
      className="charger-details-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      style={{
        width: 'min(42rem, calc(100% - 2rem))',
        maxHeight: '90dvh',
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

      <header className="flex items-center justify-between gap-3 p-5 border-b border-line">
        <div className="flex items-center gap-2">
          <MapPin
            size={23}
            className="text-brand shrink-0"
            aria-hidden="true"
          />

          <h2
            id={titleId}
            className="text-xl font-bold"
          ><GreenChargeTranslatedText text={"Charging Station Details"} fallback={"Charging Station Details"} /></h2>
        </div>

        <button
          type="button"
          className="app-icon-button shrink-0"
          aria-label={greenChargeT("Close charging station details")}
          onClick={onClose}
        >
          <X
            size={23}
            aria-hidden="true"
          />
        </button>
      </header>

      <div
        className="p-5 flex flex-col gap-5"
        aria-busy={
          result.isLoading ||
          result.isRefreshing
        }
      >
        {/* LOADING STATE */}

        {result.isLoading && (
          <div
            className="flex flex-col items-center justify-center gap-3 py-10"
            role="status"
          >
            <LoaderCircle
              size={34}
              className={
                reducedMotion
                  ? 'text-brand'
                  : 'text-brand animate-spin'
              }
              aria-hidden="true"
            />

            <p className="text-muted"><GreenChargeTranslatedText text={"Loading station details..."} fallback={"Loading station details..."} /></p>
          </div>
        )}

        {/* ERROR STATE */}

        {result.isError && (
          <div
            className="status-message status-warning"
            role="alert"
          >
            <AlertCircle
              size={21}
              className="shrink-0"
              aria-hidden="true"
            />

            <div>
              <p className="font-semibold"><GreenChargeTranslatedText text={"Station details could not be refreshed."} fallback={"Station details could not be refreshed."} /></p>

              <p className="mt-2">
                {result.error?.message}
              </p>

              {charger && (
                <p className="mt-2"><GreenChargeTranslatedText text={"Previously loaded information is displayed."} fallback={"Previously loaded information is displayed."} /></p>
              )}

              <button
                type="button"
                className="app-button mt-3"
                onClick={result.refresh}
              ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
            </div>
          </div>
        )}

        {charger && (
          <>
            {/* STATION IDENTIFICATION */}

            <section className="flex flex-col gap-3">
              <h3 className="text-2xl font-bold wrap-break-word">
                {charger.name}
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted">
                  {charger.operator ??
                    greenChargeT("Unknown operator")}
                </span>

                {preferredOperator && (
                  <span className="flex items-center gap-2 text-brand font-medium text-sm">
                    <Star
                      size={17}
                      fill="currentColor"
                      aria-hidden="true"
                    /><GreenChargeTranslatedText text={"Preferred operator"} fallback={"Preferred operator"} /></span>
                )}
              </div>

              <p className="wrap-break-word">
                {address ||
                  greenChargeT("Address unavailable")}
              </p>
            </section>

            {/* STATION STATISTICS */}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-line bg-surface-secondary p-4">
                <div className="flex items-center gap-2">
                  <Zap
                    size={20}
                    className="text-brand"
                    aria-hidden="true"
                  />

                  <span className="text-sm font-medium"><GreenChargeTranslatedText text={"Maximum charging power"} fallback={"Maximum charging power"} /></span>
                </div>

                <p className="text-xl font-bold mt-3">
                  {maximumPower === null
                    ? greenChargeT("Unknown")
                    : formatPower(
                        maximumPower,
                        language,
                      )}
                </p>
              </div>

              <div className="rounded-lg border border-line bg-surface-secondary p-4">
                <div className="flex items-center gap-2">
                  <Plug
                    size={20}
                    className="text-brand"
                    aria-hidden="true"
                  />

                  <span className="text-sm font-medium"><GreenChargeTranslatedText text={"Charging points"} fallback={"Charging points"} /></span>
                </div>

                <p className="text-xl font-bold mt-3">
                  {charger.numberOfPoints === null
                    ? greenChargeT("Unknown")
                    : formatNumber(
                        charger.numberOfPoints,
                        language,
                      )}
                </p>
              </div>
            </div>

            {/* ACCESS CONDITIONS */}

            <section className="rounded-lg border border-line p-4">
              <h3 className="font-bold text-lg"><GreenChargeTranslatedText text={"Access conditions"} fallback={"Access conditions"} /></h3>

              <div className="flex items-center gap-3 mt-3">
                <span
                  className="text-2xl"
                  aria-hidden="true"
                  style={{
                    color:
                      CHARGER_ACCESS_COLOURS[
                        category
                      ],
                  }}
                >
                  {CHARGER_ACCESS_SYMBOLS[
                    category
                  ]}
                </span>

                <span className="font-semibold">
                  {CHARGER_ACCESS_LABELS[
                    category
                  ]}
                </span>
              </div>

              {charger.usageType && (
                <p className="text-muted text-sm mt-2 wrap-break-word">
                  {charger.usageType}
                </p>
              )}

              <p className="mt-3 font-medium">
                {BOOKING_ELIGIBILITY_LABELS[
                  bookingEligibility
                ]}
              </p>

              {bookingEligibility ===
                'confirmation_required' && (
                <p className="text-muted text-sm mt-2"><GreenChargeTranslatedText text={"You must confirm that you meet the station's access requirements before making a demonstration reservation."} fallback={"You must confirm that you meet the station's access requirements before making a demonstration reservation."} /></p>
              )}

              {bookingEligibility ===
                'unavailable' && (
                <p className="text-muted text-sm mt-2"><GreenChargeTranslatedText text={"Demonstration reservations are not available for this station."} fallback={"Demonstration reservations are not available for this station."} /></p>
              )}
            </section>

            {/* CONNECTORS */}

            <section>
              <h3 className="text-lg font-bold mb-3"><GreenChargeTranslatedText text={"Available connector types"} fallback={"Available connector types"} /></h3>

              {charger.connectors.length === 0 ? (
                <p className="text-muted"><GreenChargeTranslatedText text={"Connector information unavailable."} fallback={"Connector information unavailable."} /></p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {charger.connectors.map(
                    (connector) => (
                      <li
                        key={connector.id}
                        className="rounded-lg border border-line p-4"
                      >
                        <div className="flex items-start gap-3">
                          <Plug
                            size={22}
                            className="text-brand shrink-0"
                            aria-hidden="true"
                          />

                          <div className="flex-1 min-w-0">
                            <p className="font-semibold wrap-break-word">
                              {connector.connectorType}
                            </p>

                            {connector.currentType && (
                              <p className="text-muted text-sm mt-1">
                                {connector.currentType}
                              </p>
                            )}
                          </div>

                          <strong className="text-brand">
                            {connector.powerKw === null
                              ? greenChargeT("Unknown")
                              : formatPower(
                                  connector.powerKw,
                                  language,
                                )}
                          </strong>
                        </div>

                        {connector.quantity !== null && (
                          <p className="text-sm text-muted mt-2"><GreenChargeTranslatedText text={"Reported quantity:"} fallback={"Reported quantity:"} />{' '}
                            {formatNumber(
                              connector.quantity,
                              language,
                            )}
                          </p>
                        )}
                      </li>
                    ),
                  )}
                </ul>
              )}
            </section>

            {/* CHARGING PRICE */}

            <section className="rounded-lg border border-line p-4">
              <h3 className="text-lg font-bold"><GreenChargeTranslatedText text={"Charging price"} fallback={"Charging price"} /></h3>

              <p className="mt-3 wrap-break-word">
                {charger.usageCost ??
                  greenChargeT("Pricing information unavailable.")}
              </p>

              <p className="text-muted text-sm mt-2"><GreenChargeTranslatedText text={"Prices may have changed. Verify current tariffs with the charging operator."} fallback={"Prices may have changed. Verify current tariffs with the charging operator."} /></p>
            </section>

            {/* IMPORTANT INFORMATION */}

            <div className="status-message status-info">
              <Info
                size={21}
                className="shrink-0"
                aria-hidden="true"
              />

              <div>
                <p className="font-semibold"><GreenChargeTranslatedText text={"Station availability"} fallback={"Station availability"} /></p>

                <p className="text-sm mt-2"><GreenChargeTranslatedText text={"Catalogue information does not indicate real-time occupancy. GreenChargeUK reservations are simulated and do not reserve physical charging points."} fallback={"Catalogue information does not indicate real-time occupancy. GreenChargeUK reservations are simulated and do not reserve physical charging points."} /></p>
              </div>
            </div>

            {/* ACTION BUTTONS */}

            {(onRoute || onReserve) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {onRoute && (
                  <button
                    type="button"
                    className="app-button w-full"
                    onClick={() => onRoute(charger)}
                  >
                    <Navigation
                      size={19}
                      aria-hidden="true"
                    /><GreenChargeTranslatedText text={"Plan route"} fallback={"Plan route"} /></button>
                )}

                {onReserve && (
                  <button
                    type="button"
                    className="app-button app-button-primary w-full"
                    disabled={
                      bookingEligibility ===
                      'unavailable'
                    }
                    onClick={() =>
                      onReserve(charger)
                    }
                  >
                    <CalendarDays
                      size={19}
                      aria-hidden="true"
                    /><GreenChargeTranslatedText text={"Reserve charging"} fallback={"Reserve charging"} /></button>
                )}
              </div>
            )}

            {/* DATA SOURCE */}

            <footer className="border-t border-line pt-4 text-sm text-muted flex flex-col gap-2">
              <p><GreenChargeTranslatedText text={"Data source: Open Charge Map"} fallback={"Data source: Open Charge Map"} /></p>

              {charger.attribution.providerName && (
                <p className="wrap-break-word"><GreenChargeTranslatedText text={"Data provider:"} fallback={"Data provider:"} />{' '}
                  {charger.attribution.providerName}
                </p>
              )}

              {charger.attribution.license && (
                <p className="wrap-break-word"><GreenChargeTranslatedText text={"Licence:"} fallback={"Licence:"} />{' '}
                  {charger.attribution.license}
                </p>
              )}

              <p><GreenChargeTranslatedText text={"Last synchronised:"} fallback={"Last synchronised:"} />{' '}

                <time
                  dateTime={charger.lastSyncedAt}
                >
                  {formatDateTime(
                    charger.lastSyncedAt,
                    language,
                  )}
                </time>
              </p>

              {providerWebsite && (
                <a
                  href={providerWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-brand underline"
                ><GreenChargeTranslatedText text={"Data provider website"} fallback={"Data provider website"} /><ExternalLink
                    size={15}
                    aria-hidden="true"
                  />
                </a>
              )}

              {sourceUrl && (
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-brand underline"
                ><GreenChargeTranslatedText text={"View original station data"} fallback={"View original station data"} /><ExternalLink
                    size={15}
                    aria-hidden="true"
                  />
                </a>
              )}
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}
