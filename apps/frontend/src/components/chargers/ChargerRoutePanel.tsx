import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CarFront,
  Clock,
  Info,
  LoaderCircle,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Timer,
  X,
  Zap,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  formatDistance,
  formatTravelDuration,
  formatDateTime,
} from '../../utils/formatters';

import {
  DEPARTURE_BUFFER_OPTIONS,
  ROUTING_PROVIDER_ATTRIBUTION,
} from '../../types/routing.types';

import type {
  ChargerRouteResponse,
} from '../../types/routing.types';

import type {
  SelectedLocation,
} from '../../types/geocoding.types';

// ============================================
// COMPONENT PROPS
// ============================================

export interface ChargerRoutePanelProps {
  origin?: SelectedLocation | null;

  chargerName?: string;

  route: ChargerRouteResponse | null;

  isLoading?: boolean;

  error?: string | null;

  chargingStartsAt?: string | null;

  bufferMinutes?: number;

  onBufferChange?: (
    bufferMinutes: number,
  ) => void;

  onCalculate?: () => void;

  onRetry?: () => void;

  onCancel?: () => void;

  onClear?: () => void;

  onShowMap?: () => void;

  onReserve?: (
    chargerId: string,
  ) => void;

  compact?: boolean;
}

// ============================================
// COMPONENT
// ============================================

export default function ChargerRoutePanel({
  origin = null,

  chargerName,

  route,

  isLoading = false,

  error = null,

  chargingStartsAt = null,

  bufferMinutes = 5,

  onBufferChange,

  onCalculate,
  onRetry,
  onCancel,
  onClear,
  onShowMap,
  onReserve,

  compact = false,
}: ChargerRoutePanelProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const language = settings.language;

  const destinationName =
    route?.chargerName ??
    chargerName ??
    'Selected charging station';

  const canCalculate =
    origin !== null &&
    !isLoading;

  const hasChargingSchedule =
    route?.chargingStartsAt !== null &&
    route?.chargingStartsAt !== undefined;

  const hasDepartureTime =
    route?.suggestedDepartureAt !== null &&
    route?.suggestedDepartureAt !== undefined;

  const requiresRecalculation =
    route !== null &&
    (
      route.bufferMinutes !== bufferMinutes ||
      route.chargingStartsAt !== chargingStartsAt
    );

  return (
    <section
      className={[
        'flex min-w-0 flex-col',
        compact ? 'gap-3' : 'gap-4',
      ].join(' ')}
      aria-label={greenChargeT("Charger route planner")}
      aria-busy={isLoading}
    >
      {/* HEADER */}

      <header className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Navigation
            size={24}
            className="mt-1 shrink-0 text-primary"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Route to charger"} fallback={"Route to charger"} /></h2>

            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Plan your drive and arrive before charging begins."} fallback={"Plan your drive and arrive before charging begins."} /></p>
          </div>
        </div>

        {onClear && (
          <button
            type="button"
            className="app-icon-button min-h-11 min-w-11 shrink-0"
            aria-label={greenChargeT("Clear route")}
            title={greenChargeT("Clear route")}
            onClick={onClear}
          >
            <X
              size={20}
              aria-hidden="true"
            />
          </button>
        )}
      </header>

      {/* JOURNEY ENDPOINTS */}

      <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-secondary p-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-primary">
            <MapPin
              size={20}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Starting location"} fallback={"Starting location"} /></p>

            <p className="font-semibold wrap-break-word">
              {
                origin?.displayName ??
                greenChargeT("Not selected")
              }
            </p>
          </div>
        </div>

        <div
          className="ml-5 h-5 border-l-2 border-dashed border-line"
          aria-hidden="true"
        />

        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-primary">
            <Zap
              size={20}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Charging station"} fallback={"Charging station"} /></p>

            <p className="font-semibold wrap-break-word">
              {destinationName}
            </p>
          </div>
        </div>
      </div>

      {/* CHARGING SCHEDULE */}

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-start gap-2">
          <CalendarClock
            size={20}
            className="mt-0.5 shrink-0 text-primary"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="font-medium"><GreenChargeTranslatedText text={"Planned charging start"} fallback={"Planned charging start"} /></p>

            <p className="mt-1 text-sm text-muted">
              {chargingStartsAt
                ? formatDateTime(
                    chargingStartsAt,
                    language,
                  )
                : greenChargeT("No charging time selected")}
            </p>
          </div>
        </div>

        {onBufferChange && (
          <label className="flex min-w-0 flex-col gap-2">
            <span className="flex items-center gap-2 font-medium">
              <Timer
                size={18}
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Arrival buffer"} fallback={"Arrival buffer"} /></span>

            <select
              className="app-select w-full min-w-0"
              value={bufferMinutes}
              disabled={isLoading}
              onChange={(event) =>
                onBufferChange(
                  Number(event.target.value),
                )
              }
            >
              {DEPARTURE_BUFFER_OPTIONS.map(
                (minutes) => (
                  <option
                    key={minutes}
                    value={minutes}
                  >
                    {minutes === 0
                      ? greenChargeT("No extra buffer")
                      : greenChargeT("{{value0}} minutes", { value0: String(minutes) })}
                  </option>
                ),
              )}
            </select>

            <span className="text-sm text-muted"><GreenChargeTranslatedText text={"Additional time to arrive, park and prepare for charging."} fallback={"Additional time to arrive, park and prepare for charging."} /></span>
          </label>
        )}
      </div>

      {/* CALCULATE ACTION */}

      {onCalculate && (
        <button
          type="button"
          className="app-button app-button-primary min-h-11"
          disabled={!canCalculate}
          onClick={onCalculate}
        >
          {isLoading ? (
            <LoaderCircle
              size={20}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : (
            <CarFront
              size={20}
              aria-hidden="true"
            />
          )}

          {isLoading
            ? greenChargeT("Calculating route...")
            : route
              ? greenChargeT("Recalculate route")
              : greenChargeT("Calculate route")}
        </button>
      )}

      {/* LOADING */}

      {isLoading && (
        <div
          className="status-message status-info flex flex-col gap-3"
          role="status"
        >
          <div className="flex items-start gap-3">
            <LoaderCircle
              size={22}
              className="shrink-0 animate-spin"
              aria-hidden="true"
            />

            <div className="min-w-0">
              <p className="font-semibold"><GreenChargeTranslatedText text={"Calculating your driving route"} fallback={"Calculating your driving route"} /></p>

              <p className="text-sm"><GreenChargeTranslatedText text={"Retrieving road distance, travel duration and route geometry."} fallback={"Retrieving road distance, travel duration and route geometry."} /></p>
            </div>
          </div>

          {onCancel && (
            <button
              type="button"
              className="app-button min-h-11 self-start"
              onClick={onCancel}
            ><GreenChargeTranslatedText text={"Cancel"} fallback={"Cancel"} /></button>
          )}
        </div>
      )}

      {/* ERROR */}

      {!isLoading && error && (
        <div
          className="status-message status-danger flex flex-col gap-3"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              size={20}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="min-w-0 wrap-break-word">
              {error}
            </p>
          </div>

          {onRetry && (
            <button
              type="button"
              className="app-button min-h-11 self-start"
              onClick={onRetry}
            >
              <RefreshCw
                size={18}
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          )}
        </div>
      )}

      {/* INITIAL STATE */}

      {!route && !isLoading && !error && (
        <div
          className="status-message status-info flex items-start gap-3"
          role="status"
        >
          <Info
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm">
            {origin
              ? greenChargeT("Calculate a route to see estimated driving time and road distance.")
              : greenChargeT("Choose a starting location before calculating a route.")}
          </p>
        </div>
      )}

      {/* OUTDATED SETTINGS */}

      {route &&
        requiresRecalculation &&
        !isLoading && (
          <div
            className="status-message status-warning flex items-start gap-3"
            role="status"
          >
            <AlertCircle
              size={20}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="text-sm"><GreenChargeTranslatedText text={"Your charging schedule or arrival buffer has changed. Recalculate the route to update departure information."} fallback={"Your charging schedule or arrival buffer has changed. Recalculate the route to update departure information."} /></p>
          </div>
        )}

      {/* ROUTE RESULTS */}

      {route && !isLoading && !error && (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <div className="flex items-center gap-2 text-sm text-muted">
                <Route
                  size={18}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Driving distance"} fallback={"Driving distance"} /></div>

              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {formatDistance(
                  route.distanceKm,
                  resolvedDistanceUnit,
                  language,
                )}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <div className="flex items-center gap-2 text-sm text-muted">
                <Clock
                  size={18}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Estimated driving time"} fallback={"Estimated driving time"} /></div>

              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {formatTravelDuration(
                  route.durationMinutes,
                  language,
                )}
              </p>
            </div>
          </div>

          {/* DEPARTURE RECOMMENDATION */}

          {hasChargingSchedule &&
            hasDepartureTime &&
            !requiresRecalculation && (
              <div
                className={[
                  'status-message',
                  'flex min-w-0 flex-col gap-4',
                  route.departureTimePassed
                    ? 'status-warning'
                    : 'status-success',
                ].join(' ')}
              >
                <div className="flex items-start gap-3">
                  <CalendarClock
                    size={24}
                    className="shrink-0"
                    aria-hidden="true"
                  />

                  <div className="min-w-0">
                    <p className="text-sm font-medium"><GreenChargeTranslatedText text={"Suggested departure time"} fallback={"Suggested departure time"} /></p>

                    <p className="mt-1 text-xl font-semibold wrap-break-word">
                      {formatDateTime(
                        route.suggestedDepartureAt!,
                        language,
                      )}
                    </p>
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-sm"><GreenChargeTranslatedText text={"Driving duration"} fallback={"Driving duration"} /></p>

                    <p className="font-semibold">
                      {formatTravelDuration(
                        route.durationMinutes,
                        language,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm"><GreenChargeTranslatedText text={"Arrival buffer"} fallback={"Arrival buffer"} /></p>

                    <p className="font-semibold">
                      {route.bufferMinutes} min
                    </p>
                  </div>

                  <div>
                    <p className="text-sm"><GreenChargeTranslatedText text={"Planned charging start"} fallback={"Planned charging start"} /></p>

                    <p className="font-semibold wrap-break-word">
                      {formatDateTime(
                        route.chargingStartsAt!,
                        language,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm"><GreenChargeTranslatedText text={"Total time required"} fallback={"Total time required"} /></p>

                    <p className="font-semibold">
                      {formatTravelDuration(
                        Math.ceil(
                          route.durationSeconds / 60,
                        ) + route.bufferMinutes,
                        language,
                      )}
                    </p>
                  </div>
                </div>

                {route.departureTimePassed ? (
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      size={20}
                      className="shrink-0"
                      aria-hidden="true"
                    />

                    <p className="text-sm font-medium"><GreenChargeTranslatedText text={"The suggested departure time has already passed. Consider choosing a later charging session."} fallback={"The suggested departure time has already passed. Consider choosing a later charging session."} /></p>
                  </div>
                ) : (
                  <p className="text-sm"><GreenChargeTranslatedText text={"Leave by the suggested time to allow for the estimated journey and selected arrival buffer."} fallback={"Leave by the suggested time to allow for the estimated journey and selected arrival buffer."} /></p>
                )}
              </div>
            )}

          {!hasChargingSchedule &&
            !requiresRecalculation && (
              <div className="status-message status-info flex items-start gap-3">
                <CalendarClock
                  size={20}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <p className="text-sm"><GreenChargeTranslatedText text={"Select a charging start time to calculate a suggested departure time."} fallback={"Select a charging start time to calculate a suggested departure time."} /></p>
              </div>
            )}

          {/* ROUTE ACTIONS */}

          {(onShowMap || onReserve) && (
            <div className="flex flex-wrap gap-2">
              {onShowMap && (
                <button
                  type="button"
                  className="app-button min-h-11"
                  onClick={onShowMap}
                >
                  <MapPin
                    size={18}
                    aria-hidden="true"
                  /><GreenChargeTranslatedText text={"Show route on map"} fallback={"Show route on map"} /></button>
              )}

              {onReserve && (
                <button
                  type="button"
                  className="app-button app-button-primary min-h-11"
                  onClick={() =>
                    onReserve(
                      route.chargerId,
                    )
                  }
                >
                  <Zap
                    size={18}
                    aria-hidden="true"
                  /><GreenChargeTranslatedText text={"Create demo reservation"} fallback={"Create demo reservation"} /><ArrowRight
                    size={18}
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>
          )}

          {/* ROUTING ATTRIBUTION */}

          <footer className="flex min-w-0 flex-col gap-2 border-t border-line pt-3 text-xs text-muted">
            <div className="flex items-start gap-2">
              <Info
                size={16}
                className="shrink-0"
                aria-hidden="true"
              />

              <p><GreenChargeTranslatedText text={"Driving times are estimates and do not include live traffic, road closures or unexpected delays."} fallback={"Driving times are estimates and do not include live traffic, road closures or unexpected delays."} /></p>
            </div>

            <p><GreenChargeTranslatedText text={"A calculated route does not guarantee charger availability. Reservations within GreenChargeUK are simulated."} fallback={"A calculated route does not guarantee charger availability. Reservations within GreenChargeUK are simulated."} /></p>

            <p><GreenChargeTranslatedText text={"Calculated:"} fallback={"Calculated:"} />{' '}
              {formatDateTime(
                route.calculatedAt,
                language,
              )}
            </p>

            <p><GreenChargeTranslatedText text={"Routing by"} fallback={"Routing by"} />{' '}
              <a
                href={
                  ROUTING_PROVIDER_ATTRIBUTION.website
                }
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                OSRM
              </a><GreenChargeTranslatedText text={". Map data ©"} fallback={". Map data ©"} />{' '}
              <a
                href={
                  ROUTING_PROVIDER_ATTRIBUTION.mapDataWebsite
                }
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                OpenStreetMap contributors
              </a>
              .
            </p>
          </footer>
        </>
      )}

      {/* LOCATION PRIVACY */}

      {!compact && (
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Location coordinates are sent to an external routing provider when you calculate a driving route."} fallback={"Location coordinates are sent to an external routing provider when you calculate a driving route."} /></p>
      )}
    </section>
  );
}
