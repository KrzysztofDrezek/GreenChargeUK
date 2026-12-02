import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  MapPin,
  Zap,
  Plug,
  Navigation,
  ChevronRight,
  Star,
  LoaderCircle,
  SearchX,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  CHARGER_ACCESS_LABELS,
  CHARGER_ACCESS_COLOURS,
  CHARGER_ACCESS_SYMBOLS,
} from '../../types/charger.types';

import type {
  ChargerSearchItem,
} from '../../types/charger.types';

import {
  formatNumber,
  formatPower,
  formatDistance,
} from '../../utils/formatters';

// ============================================
// GREENCHARGE UK
// Reusable Charger List
// ============================================

interface ChargerListProps {
  chargers: readonly ChargerSearchItem[];

  selectedChargerId?: string | null;

  onSelectCharger?: (
    charger: ChargerSearchItem,
  ) => void;

  isLoading?: boolean;

  compact?: boolean;
}

// ============================================
// MAXIMUM CHARGING POWER
// ============================================

function getMaximumPower(
  charger: ChargerSearchItem,
): number | null {
  const powers = charger.connectors
    .map((connector) => connector.powerKw)
    .filter(
      (power): power is number =>
        power !== null &&
        Number.isFinite(power) &&
        power > 0,
    );

  return powers.length > 0
    ? Math.max(...powers)
    : null;
}

// ============================================
// CHARGER LIST
// ============================================

export default function ChargerList({
  chargers,
  selectedChargerId = null,
  onSelectCharger,
  isLoading = false,
  compact = false,
}: ChargerListProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    resolvedDistanceUnit,
    reducedMotion,
  } = useSettings();

  const language = settings.language;

  const preferredOperators =
    settings.chargers.preferredOperators.map(
      (operator) =>
        operator.trim().toLowerCase(),
    );

  // ==========================================
  // LOADING STATE
  // ==========================================

  if (isLoading && chargers.length === 0) {
    return (
      <div
        className="app-card p-8 flex flex-col items-center justify-center gap-3"
        role="status"
        aria-live="polite"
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

        <p className="text-muted"><GreenChargeTranslatedText text={"Loading charging stations..."} fallback={"Loading charging stations..."} /></p>
      </div>
    );
  }

  // ==========================================
  // EMPTY RESULTS
  // ==========================================

  if (chargers.length === 0) {
    return (
      <div className="app-card p-8 text-center flex flex-col items-center gap-3">
        <SearchX
          size={40}
          className="text-muted"
          strokeWidth={1.5}
          aria-hidden="true"
        />

        <h2 className="text-xl font-bold"><GreenChargeTranslatedText text={"No charging stations found"} fallback={"No charging stations found"} /></h2>

        <p className="text-muted"><GreenChargeTranslatedText text={"Try changing your location, search or filters."} fallback={"Try changing your location, search or filters."} /></p>
      </div>
    );
  }

  // ==========================================
  // LIST RENDER
  // ==========================================

  return (
    <ul
      className={
        compact
          ? 'grid grid-cols-1 gap-3'
          : 'grid grid-cols-1 xl:grid-cols-2 gap-4'
      }
      aria-label={greenChargeT("Charging stations")}
      aria-busy={isLoading}
    >
      {chargers.map((charger) => {
        const category =
          charger.access?.category ?? 'unknown';

        const maximumPower =
          getMaximumPower(charger);

        const selected =
          charger.id === selectedChargerId;

        const preferred =
          charger.operator !== null &&
          preferredOperators.includes(
            charger.operator.trim().toLowerCase(),
          );

        const address = [
          charger.address,
          charger.city,
          charger.postcode,
        ]
          .filter(Boolean)
          .join(', ');

        const connectorTypes = Array.from(
          new Set(
            charger.connectors.map(
              (connector) =>
                connector.connectorType,
            ),
          ),
        );

        return (
          <li
            key={charger.id}
            className="min-w-0"
          >
            <article
              className="app-card h-full p-5 flex flex-col gap-3"
              style={
                selected
                  ? {
                      outline:
                        '2px solid var(--color-primary)',

                      outlineOffset: '-2px',
                    }
                  : undefined
              }
            >
              {/* STATION NAME */}

              <div className="flex items-start gap-3">
                <MapPin
                  size={23}
                  className="text-brand shrink-0"
                  aria-hidden="true"
                />

                <div className="flex-1 min-w-0">
                  <h2 className="text-lg font-bold wrap-break-word">
                    {charger.name}
                  </h2>

                  <p className="text-muted mt-1 wrap-break-word">
                    {charger.operator ??
                      greenChargeT("Unknown operator")}
                  </p>
                </div>

                {preferred && (
                  <Star
                    size={21}
                    className="text-brand shrink-0"
                    fill="currentColor"
                    aria-label={greenChargeT("Preferred operator")}
                  />
                )}
              </div>

              {/* ADDRESS */}

              <p className="text-muted wrap-break-word">
                {address ||
                  greenChargeT("Address unavailable")}
              </p>

              {/* ACCESS AND POWER */}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span
                    aria-hidden="true"
                    style={{
                      color:
                        CHARGER_ACCESS_COLOURS[
                          category
                        ],

                      fontSize: '1.25rem',
                    }}
                  >
                    {CHARGER_ACCESS_SYMBOLS[
                      category
                    ]}
                  </span>

                  {CHARGER_ACCESS_LABELS[
                    category
                  ]}
                </span>

                <span className="flex items-center gap-2 font-semibold">
                  <Zap
                    size={18}
                    className="text-brand"
                    aria-hidden="true"
                  />

                  {maximumPower === null
                    ? greenChargeT("Power unknown")
                    : formatPower(
                        maximumPower,
                        language,
                      )}
                </span>
              </div>

              {/* CONNECTORS */}

              {!compact &&
                connectorTypes.length > 0 && (
                  <div className="flex items-start gap-2">
                    <Plug
                      size={18}
                      className="text-muted shrink-0"
                      aria-hidden="true"
                    />

                    <p className="text-sm wrap-break-word">
                      {connectorTypes.join(' · ')}
                    </p>
                  </div>
                )}

              {/* CHARGING POINTS */}

              {!compact &&
                charger.numberOfPoints !== null && (
                  <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Charging points:"} fallback={"Charging points:"} />{' '}

                    {formatNumber(
                      charger.numberOfPoints,
                      language,
                    )}
                  </p>
                )}

              {/* DISTANCE */}

              {charger.distanceKm !== null &&
                Number.isFinite(
                  charger.distanceKm,
                ) && (
                  <div className="flex items-center gap-2">
                    <Navigation
                      size={18}
                      className="text-brand"
                      aria-hidden="true"
                    />

                    <span className="font-medium">
                      {formatDistance(
                        charger.distanceKm,
                        resolvedDistanceUnit,
                        language,
                      )}
                    </span>

                    <span className="text-muted text-sm"><GreenChargeTranslatedText text={"Straight-line distance"} fallback={"Straight-line distance"} /></span>
                  </div>
                )}

              {/* REPORTED COST */}

              {!compact && charger.usageCost && (
                <div className="rounded-lg bg-surface-secondary p-3">
                  <p className="text-sm font-medium"><GreenChargeTranslatedText text={"Reported charging cost"} fallback={"Reported charging cost"} /></p>

                  <p className="text-sm mt-1 wrap-break-word">
                    {charger.usageCost}
                  </p>

                  <p className="text-muted text-xs mt-2"><GreenChargeTranslatedText text={"Verify current prices with the operator."} fallback={"Verify current prices with the operator."} /></p>
                </div>
              )}

              {/* STATION ACTION */}

              {onSelectCharger && (
                <div className="mt-auto pt-2">
                  <button
                    type="button"
                    className="app-button app-button-primary w-full justify-between"
                    aria-label={
                      greenChargeT("View details for {{value0}}", { value0: String(charger.name) })
                    }
                    onClick={() =>
                      onSelectCharger(charger)
                    }
                  ><GreenChargeTranslatedText text={"View details"} fallback={"View details"} /><ChevronRight
                      size={18}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}
            </article>
          </li>
        );
      })}
    </ul>
  );
}
