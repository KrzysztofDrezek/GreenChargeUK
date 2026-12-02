import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  AlertCircle,
  ArrowRight,
  CarFront,
  Clock,
  Info,
  LoaderCircle,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Star,
  Zap,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  formatDistance,
  formatTravelDuration,
  formatPower,
  formatNumber,
  formatDateTime,
} from '../../utils/formatters';

import {
  CHARGER_ACCESS_LABELS,
  CHARGER_ACCESS_SYMBOLS,
} from '../../types/charger.types';

import {
  ROUTING_STATUS_LABELS,
  ROUTING_PROVIDER_ATTRIBUTION,
} from '../../types/routing.types';

import type {
  RoutedCharger,
  RecommendedChargersResponse,
} from '../../types/routing.types';

// ============================================
// COMPONENT PROPS
// ============================================

export interface RecommendedChargersProps {
  data: RecommendedChargersResponse | null;

  isLoading?: boolean;

  error?: string | null;

  selectedChargerId?: string | null;

  onSelectCharger?: (
    chargerId: string,
  ) => void;

  onCalculateRoute?: (
    chargerId: string,
  ) => void;

  onRetry?: () => void;

  onCancel?: () => void;

  compact?: boolean;

  maxResults?: number;
}

// ============================================
// CHARGER UTILITIES
// ============================================

function getMaximumPower(
  charger: RoutedCharger,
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

function getChargerAddress(
  charger: RoutedCharger,
): string {
  return [
    ...new Set(
      [
        charger.address,
        charger.city,
        charger.postcode,
      ].filter(
        (value): value is string =>
          typeof value === 'string' &&
          value.trim().length > 0,
      ),
    ),
  ].join(', ');
}

function normaliseOperator(
  operator: string,
): string {
  return operator
    .trim()
    .toLowerCase();
}

function isPreferredOperator(
  charger: RoutedCharger,
  preferredOperators: string[],
): boolean {
  if (!charger.operator) {
    return false;
  }

  const operator =
    normaliseOperator(charger.operator);

  return preferredOperators.some(
    (preferred) =>
      normaliseOperator(preferred) === operator,
  );
}

function sortPreferredChargers(
  chargers: RoutedCharger[],
  preferredOperators: string[],
): RoutedCharger[] {
  return [...chargers].sort(
    (first, second) =>
      Number(
        isPreferredOperator(
          second,
          preferredOperators,
        ),
      ) -
      Number(
        isPreferredOperator(
          first,
          preferredOperators,
        ),
      ),
  );
}

// ============================================
// COMPONENT
// ============================================

export default function RecommendedChargers({
  data,

  isLoading = false,

  error = null,

  selectedChargerId = null,

  onSelectCharger,
  onCalculateRoute,
  onRetry,
  onCancel,

  compact = false,

  maxResults,
}: RecommendedChargersProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const language = settings.language;

  const preferredOperators =
    settings.chargers.preferredOperators;

  const prioritisePreferred =
    settings.chargers
      .prioritisePreferredOperators;

  const chargers =
    data?.chargers ?? [];

  const sortedChargers =
    prioritisePreferred
      ? sortPreferredChargers(
          chargers,
          preferredOperators,
        )
      : chargers;

  const visibleChargers =
    maxResults === undefined
      ? sortedChargers
      : sortedChargers.slice(
          0,
          Math.max(0, maxResults),
        );

  return (
    <section
      className="flex min-w-0 flex-col gap-4"
      aria-label={greenChargeT("Recommended chargers")}
      aria-busy={isLoading}
    >
      {/* HEADER */}

      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Navigation
            size={24}
            className="mt-1 shrink-0 text-primary"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Recommended chargers"} fallback={"Recommended chargers"} /></h2>

            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Find charging stations based on estimated driving time and distance."} fallback={"Find charging stations based on estimated driving time and distance."} /></p>
          </div>
        </div>

        {onRetry && data && !isLoading && (
          <button
            type="button"
            className="app-button min-h-11"
            onClick={onRetry}
          >
            <RefreshCw
              size={18}
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Refresh"} fallback={"Refresh"} /></button>
        )}
      </div>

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
              <p className="font-semibold"><GreenChargeTranslatedText text={"Calculating driving routes..."} fallback={"Calculating driving routes..."} /></p>

              <p className="text-sm"><GreenChargeTranslatedText text={"Comparing nearby charging stations using the road network."} fallback={"Comparing nearby charging stations using the road network."} /></p>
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

      {!data && !isLoading && !error && (
        <div className="rounded-xl border border-line bg-surface-secondary p-5 text-center">
          <MapPin
            size={32}
            className="mx-auto mb-3 text-muted"
            aria-hidden="true"
          />

          <p className="font-medium"><GreenChargeTranslatedText text={"Choose a starting location"} fallback={"Choose a starting location"} /></p>

          <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Search for an address or use your current location to discover recommended charging stations."} fallback={"Search for an address or use your current location to discover recommended charging stations."} /></p>
        </div>
      )}

      {/* RESULTS SUMMARY */}

      {data && !isLoading && (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface-secondary p-3">
              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Matching stations"} fallback={"Matching stations"} /></p>

              <p className="text-xl font-semibold tabular-nums">
                {formatNumber(
                  data.candidateCount,
                  language,
                )}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-secondary p-3">
              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Road routes calculated"} fallback={"Road routes calculated"} /></p>

              <p className="text-xl font-semibold tabular-nums">
                {formatNumber(
                  data.routedCount,
                  language,
                )}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-secondary p-3">
              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Search radius"} fallback={"Search radius"} /></p>

              <p className="text-xl font-semibold">
                {formatDistance(
                  data.radiusKm,
                  resolvedDistanceUnit,
                  language,
                )}
              </p>
            </div>
          </div>

          {/* ROUTING STATUS */}

          <div
            role="status"
            className={[
              'status-message',
              'flex items-start gap-3',
              data.status === 'complete'
                ? 'status-success'
                : data.status === 'empty'
                  ? 'status-info'
                  : 'status-warning',
            ].join(' ')}
          >
            <Info
              size={18}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <div className="min-w-0">
              <p className="font-medium">
                {
                  ROUTING_STATUS_LABELS[
                    data.status
                  ]
                }
              </p>

              {data.warning && (
                <p className="mt-1 text-sm">
                  {data.warning}
                </p>
              )}

              {data.distanceType ===
                'straight_line' && (
                  <p className="mt-1 text-sm"><GreenChargeTranslatedText text={"Straight-line distances are estimates, not actual driving distances."} fallback={"Straight-line distances are estimates, not actual driving distances."} /></p>
                )}
            </div>
          </div>

          {/* PREFERRED OPERATORS */}

          {prioritisePreferred &&
            preferredOperators.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-secondary p-3">
                <Star
                  size={18}
                  className="mt-0.5 shrink-0 text-warning"
                  aria-hidden="true"
                />

                <p className="text-sm"><GreenChargeTranslatedText text={"Your preferred operators are displayed first."} fallback={"Your preferred operators are displayed first."} /></p>
              </div>
            )}

          {/* EMPTY RESULTS */}

          {chargers.length === 0 && (
            <div className="rounded-xl border border-line p-5 text-center">
              <MapPin
                size={28}
                className="mx-auto mb-2 text-muted"
                aria-hidden="true"
              />

              <p className="font-medium"><GreenChargeTranslatedText text={"No matching chargers found"} fallback={"No matching chargers found"} /></p>

              <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Try increasing the search radius or adjusting your charger filters."} fallback={"Try increasing the search radius or adjusting your charger filters."} /></p>
            </div>
          )}

          {/* CHARGER RESULTS */}

          {visibleChargers.length > 0 && (
            <ul
              className="flex min-w-0 flex-col gap-3"
              aria-label={greenChargeT("Recommended charging stations")}
            >
              {visibleChargers.map(
                (charger) => {
                  const maximumPower =
                    getMaximumPower(charger);

                  const address =
                    getChargerAddress(charger);

                  const preferred =
                    isPreferredOperator(
                      charger,
                      preferredOperators,
                    );

                  const selected =
                    selectedChargerId ===
                    charger.id;

                  const accessCategory =
                    charger.access?.category ??
                    'unknown';

                  const hasRoadRoute =
                    charger.travel.status ===
                      'available' &&
                    charger.travel.distanceKm !==
                      null &&
                    charger.travel.durationMinutes !==
                      null;

                  return (
                    <li
                      key={charger.id}
                      className={[
                        'flex min-w-0 flex-col gap-3',
                        'rounded-xl border bg-surface',
                        compact ? 'p-3' : 'p-4',
                        selected
                          ? 'border-primary'
                          : 'border-line',
                      ].join(' ')}
                    >
                      {/* STATION HEADER */}

                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-primary">
                          <Zap
                            size={22}
                            aria-hidden="true"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold wrap-break-word">
                            {charger.name}
                          </h3>

                          {charger.operator && (
                            <p className="text-sm text-muted wrap-break-word">
                              {charger.operator}
                            </p>
                          )}

                          {address && (
                            <p className="mt-1 text-sm text-muted wrap-break-word">
                              {address}
                            </p>
                          )}
                        </div>

                        {preferred && (
                          <span
                            title={greenChargeT("Preferred operator")}
                            aria-label={greenChargeT("Preferred operator")}
                            className="shrink-0 text-warning"
                          >
                            <Star
                              size={20}
                              fill="currentColor"
                              aria-hidden="true"
                            />
                          </span>
                        )}
                      </div>

                      {/* ACCESS CATEGORY */}

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg border border-line bg-surface-secondary px-3 py-1.5 text-sm font-medium">
                          <span
                            aria-hidden="true"
                            className="mr-2"
                          >
                            {
                              CHARGER_ACCESS_SYMBOLS[
                                accessCategory
                              ]
                            }
                          </span>

                          {
                            CHARGER_ACCESS_LABELS[
                              accessCategory
                            ]
                          }
                        </span>

                        {preferred && (
                          <span className="text-sm text-muted"><GreenChargeTranslatedText text={"Preferred operator"} fallback={"Preferred operator"} /></span>
                        )}
                      </div>

                      {/* TRAVEL METRICS */}

                      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="rounded-lg bg-surface-secondary p-3">
                          <div className="flex items-center gap-2 text-sm text-muted">
                            <Clock
                              size={16}
                              aria-hidden="true"
                            /><GreenChargeTranslatedText text={"Driving time"} fallback={"Driving time"} /></div>

                          <p className="mt-1 font-semibold">
                            {hasRoadRoute &&
                            charger.travel.durationMinutes !==
                              null
                              ? formatTravelDuration(
                                  charger.travel.durationMinutes,
                                  language,
                                )
                              : greenChargeT("Unavailable")}
                          </p>
                        </div>

                        <div className="rounded-lg bg-surface-secondary p-3">
                          <div className="flex items-center gap-2 text-sm text-muted">
                            <Route
                              size={16}
                              aria-hidden="true"
                            />

                            {hasRoadRoute
                              ? greenChargeT("Road distance")
                              : greenChargeT("Straight-line distance")}
                          </div>

                          <p className="mt-1 font-semibold">
                            {hasRoadRoute &&
                            charger.travel.distanceKm !==
                              null
                              ? formatDistance(
                                  charger.travel.distanceKm,
                                  resolvedDistanceUnit,
                                  language,
                                )
                              : charger.distanceKm !==
                                  null
                                ? formatDistance(
                                    charger.distanceKm,
                                    resolvedDistanceUnit,
                                    language,
                                  )
                                : greenChargeT("Unavailable")}
                          </p>
                        </div>

                        <div className="rounded-lg bg-surface-secondary p-3">
                          <div className="flex items-center gap-2 text-sm text-muted">
                            <Zap
                              size={16}
                              aria-hidden="true"
                            /><GreenChargeTranslatedText text={"Maximum power"} fallback={"Maximum power"} /></div>

                          <p className="mt-1 font-semibold">
                            {maximumPower !== null
                              ? formatPower(
                                  maximumPower,
                                  language,
                                )
                              : greenChargeT("Unknown")}
                          </p>
                        </div>
                      </div>

                      {/* CONNECTORS */}

                      {!compact &&
                        charger.connectors.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {[
                              ...new Set(
                                charger.connectors.map(
                                  (connector) =>
                                    connector.connectorType,
                                ),
                              ),
                            ].map(
                              (connectorType) => (
                                <span
                                  key={connectorType}
                                  className="rounded-lg border border-line px-2 py-1 text-xs"
                                >
                                  {connectorType}
                                </span>
                              ),
                            )}
                          </div>
                        )}

                      {/* CHARGING COST */}

                      {!compact && (
                        <p className="text-sm text-muted wrap-break-word">
                          <span className="font-medium"><GreenChargeTranslatedText text={"Reported charging cost:"} fallback={"Reported charging cost:"} /></span>{' '}

                          {charger.usageCost ??
                            greenChargeT("Not provided")}
                        </p>
                      )}

                      {/* ACTIONS */}

                      {(onSelectCharger ||
                        onCalculateRoute) && (
                          <div className="flex flex-wrap gap-2">
                            {onSelectCharger && (
                              <button
                                type="button"
                                className="app-button min-h-11"
                                aria-pressed={selected}
                                onClick={() =>
                                  onSelectCharger(
                                    charger.id,
                                  )
                                }
                              ><GreenChargeTranslatedText text={"View details"} fallback={"View details"} /><ArrowRight
                                  size={17}
                                  aria-hidden="true"
                                />
                              </button>
                            )}

                            {onCalculateRoute && (
                              <button
                                type="button"
                                className="app-button app-button-primary min-h-11"
                                onClick={() =>
                                  onCalculateRoute(
                                    charger.id,
                                  )
                                }
                              >
                                <CarFront
                                  size={18}
                                  aria-hidden="true"
                                /><GreenChargeTranslatedText text={"Calculate route"} fallback={"Calculate route"} /></button>
                            )}
                          </div>
                        )}
                    </li>
                  );
                },
              )}
            </ul>
          )}

          {/* RESULTS COUNT */}

          {visibleChargers.length <
            chargers.length && (
              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Showing"} fallback={"Showing"} />{' '}
                {visibleChargers.length}<GreenChargeTranslatedText text={"of"} fallback={" of"} />{' '}
                {chargers.length}<GreenChargeTranslatedText text={"recommended charging stations."} fallback={" recommended charging stations."} /></p>
            )}

          {/* PROVIDER AND LIMITATIONS */}

          <footer className="flex min-w-0 flex-col gap-2 border-t border-line pt-3 text-xs text-muted">
            <p><GreenChargeTranslatedText text={"Driving times are estimates and do not include live traffic. Charger availability and reported prices are not verified in real time."} fallback={"Driving times are estimates and do not include live traffic. Charger availability and reported prices are not verified in real time."} /></p>

            <p><GreenChargeTranslatedText text={"Calculated:"} fallback={"Calculated:"} />{' '}
              {formatDateTime(
                data.calculatedAt,
                language,
              )}
            </p>

            {data.provider === 'osrm' && (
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
            )}
          </footer>
        </>
      )}
    </section>
  );
}
