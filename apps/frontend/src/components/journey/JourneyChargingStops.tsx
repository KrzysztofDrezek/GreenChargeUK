
import { useId } from 'react';

import {
  AlertTriangle,
  BatteryCharging,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Leaf,
  MapPin,
  Plug,
  Route,
  ShieldCheck,
  Star,
  Timer,
  Zap,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  formatDateTime,
  formatDistance,
  formatNumber,
  formatPercentage,
  formatPower,
  formatTravelDuration,
} from '../../utils/formatters';

import {
  CHARGER_ACCESS_LABELS,
} from '../../types/charger.types';

import type {
  JourneyChargingStop,
  JourneyPlanResponse,
} from '../../types/journey.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface JourneyChargingStopsProps {
  plan: JourneyPlanResponse;

  isStale?: boolean;

  isLoading?: boolean;

  compact?: boolean;

  selectedChargerId?: string | null;

  onSelectCharger?: (
    chargerId: string,
  ) => void;

  onShowMap?: (
    chargerId: string,
  ) => void;

  onReserve?: (
    stop: JourneyChargingStop,
  ) => void;
}

// ============================================
// BATTERY LEVEL BAR
// ============================================

interface BatteryLevelProps {
  label: string;

  percentage: number;

  reserve: number;

  formattedPercentage: string;
}

function BatteryLevel({
  label,
  percentage,
  reserve,
  formattedPercentage,
}: BatteryLevelProps) {
  const level = Math.max(
    0,
    Math.min(100, percentage),
  );

  const reserveLevel = Math.max(
    0,
    Math.min(100, reserve),
  );

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted">
          {label}
        </span>

        <span className="font-semibold tabular-nums">
          {formattedPercentage}
        </span>
      </div>

      <div
        role="img"
        aria-label={
          `${label}: ${formattedPercentage}. ` +
          `Minimum reserve: ${reserve} percent.`
        }
        className="relative h-5 overflow-hidden rounded-md border border-line bg-surface"
      >
        <div
          className={
            level >= reserveLevel
              ? 'absolute inset-y-0 left-0 bg-primary'
              : 'absolute inset-y-0 left-0 bg-danger'
          }
          style={{
            width: `${level}%`,
          }}
        />

        <div
          className="absolute inset-y-0 border-r-2 border-dashed border-danger bg-danger/20"
          style={{
            width: `${reserveLevel}%`,
          }}
        />
      </div>
    </div>
  );
}

// ============================================
// DETAIL ITEM
// ============================================

interface DetailItemProps {
  label: string;

  value: string;
}

function DetailItem({
  label,
  value,
}: DetailItemProps) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">
        {label}
      </dt>

      <dd className="mt-1 wrap-break-word text-sm font-semibold tabular-nums">
        {value}
      </dd>
    </div>
  );
}

// ============================================
// RESERVATION DURATION
// ============================================

function getReservationDuration(
  stop: JourneyChargingStop,
): number {
  const start = Date.parse(
    stop.chargingStartsAt,
  );

  const end = Date.parse(
    stop.chargingEndsAt,
  );

  const durationHours =
    (end - start) / 3_600_000;

  if (
    !Number.isFinite(durationHours) ||
    durationHours <= 0
  ) {
    return 0;
  }

  return Math.max(
    1,
    Math.ceil(durationHours),
  );
}

// ============================================
// INDIVIDUAL CHARGING STOP
// ============================================

interface ChargingStopCardProps {
  stop: JourneyChargingStop;

  stopNumber: number;

  reserve: number;

  isStale: boolean;

  isLoading: boolean;

  journeyFeasible: boolean;

  selected: boolean;

  singleColumn: boolean;

  onSelectCharger?: (
    chargerId: string,
  ) => void;

  onShowMap?: (
    chargerId: string,
  ) => void;

  onReserve?: (
    stop: JourneyChargingStop,
  ) => void;
}

function ChargingStopCard({
  stop,
  stopNumber,
  reserve,
  isStale,
  isLoading,
  journeyFeasible,
  selected,
  singleColumn,
  onSelectCharger,
  onShowMap,
  onReserve,
}: ChargingStopCardProps) {
  const headingId = useId();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const language = settings.language;

  const {
    charger,
    charging,
    energyForecast,
  } = stop;

  const percentage = (
    value: number,
  ): string =>
    formatPercentage(
      value,
      language,
      2,
    );

  const duration = (
    value: number,
  ): string =>
    formatTravelDuration(
      value,
      language,
    );

  const distance = (
    value: number,
  ): string =>
    formatDistance(
      value,
      resolvedDistanceUnit,
      language,
    );

  const energy = (
    value: number,
  ): string =>
    `${formatNumber(value, language, 2)} kWh`;

  const dateTime = (
    value: string,
  ): string =>
    formatDateTime(
      value,
      language,
    );

  const address = [
    charger.address,
    charger.city,
    charger.postcode,
  ]
    .filter(Boolean)
    .join(', ');

  const reservationDuration =
    getReservationDuration(stop);

  const validReservationDuration =
    reservationDuration >= 1 &&
    reservationDuration <= 6;

  const canReserve =
    journeyFeasible &&
    !isStale &&
    !isLoading &&
    validReservationDuration &&
    stop.simulatedReservationAvailable &&
    charger.accessCategory !== 'unknown';

  const gridClass =
    singleColumn
      ? 'grid grid-cols-1 gap-4'
      : 'grid grid-cols-1 gap-4 sm:grid-cols-2';

  const forecastClass =
    energyForecast.status === 'complete'
      ? 'status-success'
      : energyForecast.status === 'partial'
        ? 'status-warning'
        : 'status-info';

  // Recheck the current time when the
  // reservation action is requested.

  const handleReserve = (): void => {
    if (
      !canReserve ||
      Date.parse(stop.chargingStartsAt) <= Date.now()
    ) {
      return;
    }

    onReserve?.(stop);
  };

  return (
    <article
      aria-labelledby={headingId}
      className={[
        'min-w-0 space-y-5 rounded-xl border p-4',

        selected
          ? 'border-primary bg-primary/5'
          : 'border-line bg-surface',
      ].join(' ')}
    >
      {/* STATION HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary bg-primary/10 font-bold text-brand">
            {stopNumber}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted">
              Charging stop {stopNumber}
            </p>

            <h3
              id={headingId}
              className="mt-1 wrap-break-word font-semibold"
            >
              {charger.chargerName}
            </h3>

            <p className="mt-1 wrap-break-word text-sm text-muted">
              {charger.operator ?? 'Unknown operator'}
            </p>

            {address && (
              <p className="mt-2 flex items-start gap-2 text-xs text-muted">
                <MapPin
                  size={15}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <span className="wrap-break-word">
                  {address}
                </span>
              </p>
            )}
          </div>
        </div>

        {charger.isPreferredOperator && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-primary bg-primary/10 px-3 py-2 text-xs font-medium text-brand">
            <Star
              size={15}
              aria-hidden="true"
            />

            Preferred operator
          </span>
        )}
      </div>

      {/* ACCESS INFORMATION */}

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs font-medium">
          <ShieldCheck
            size={16}
            aria-hidden="true"
          />

          {
            CHARGER_ACCESS_LABELS[
              charger.accessCategory
            ]
          }
        </span>

        <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs font-medium">
          <Zap
            size={16}
            className="text-brand"
            aria-hidden="true"
          />

          {
            formatPower(
              charging.effectiveChargingPowerKw,
              language,
            )
          }
          {' effective power'}
        </span>
      </div>

      {charger.requiresAccessConfirmation && (
        <div className="status-message status-warning">
          <AlertTriangle
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm">
            This station requires access
            confirmation. Verify that you are
            authorised to use it before travelling
            or making a demonstration reservation.
          </p>
        </div>
      )}

      {/* CHARGING SCHEDULE */}

      <div className="space-y-4 rounded-xl border border-line bg-surface-secondary p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Clock
            size={19}
            className="text-brand"
            aria-hidden="true"
          />

          Charging schedule
        </h4>

        <dl className={gridClass}>
          <DetailItem
            label="Estimated arrival"
            value={dateTime(stop.arrivalAt)}
          />

          <DetailItem
            label="Charging starts"
            value={dateTime(stop.chargingStartsAt)}
          />

          <DetailItem
            label="Charging ends"
            value={dateTime(stop.chargingEndsAt)}
          />

          <DetailItem
            label="Estimated departure"
            value={dateTime(stop.departureAt)}
          />

          <DetailItem
            label="Charging duration"
            value={
              duration(
                charging.estimatedChargingMinutes,
              )
            }
          />

          <DetailItem
            label="Optional energy waiting time"
            value={duration(stop.waitingMinutes)}
          />
        </dl>

        {stop.waitingMinutes > 0 && (
          <div className="status-message status-info">
            <Leaf
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="text-sm">
              The planner has included waiting
              time before charging to take
              advantage of the selected energy
              optimisation strategy.
            </p>
          </div>
        )}
      </div>

      {/* BATTERY SIMULATION */}

      <div className="space-y-4 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <BatteryCharging
            size={20}
            className="text-brand"
            aria-hidden="true"
          />

          Battery and energy
        </h4>

        <BatteryLevel
          label="Battery on arrival"
          percentage={
            stop.batteryOnArrival.socPercentage
          }
          reserve={reserve}
          formattedPercentage={
            percentage(
              stop.batteryOnArrival.socPercentage,
            )
          }
        />

        <BatteryLevel
          label="Battery after charging"
          percentage={
            stop.batteryOnDeparture.socPercentage
          }
          reserve={reserve}
          formattedPercentage={
            percentage(
              stop.batteryOnDeparture.socPercentage,
            )
          }
        />

        <p className="text-xs text-muted">
          Dashed marker: minimum battery reserve
          {' '}
          ({percentage(reserve)}).
        </p>

        <dl className={gridClass}>
          <DetailItem
            label="Energy added to battery"
            value={
              energy(
                charging.energyAddedToBatteryKwh,
              )
            }
          />

          <DetailItem
            label="Energy drawn from charger"
            value={
              energy(
                charging.estimatedGridEnergyKwh,
              )
            }
          />

          <DetailItem
            label="Station charging power"
            value={
              formatPower(
                charging.chargerPowerKw,
                language,
              )
            }
          />

          <DetailItem
            label="Vehicle charging power limit"
            value={
              formatPower(
                charging.vehiclePowerLimitKw,
                language,
              )
            }
          />

          <DetailItem
            label="Charging efficiency"
            value={
              percentage(
                charging.chargingEfficiencyPercentage,
              )
            }
          />

          <DetailItem
            label="Estimated remaining range"
            value={
              distance(
                stop.batteryOnDeparture
                  .estimatedRemainingRangeKm,
              )
            }
          />
        </dl>

        {charging.taperIncluded && (
          <div className="flex items-start gap-2 text-xs text-muted">
            <Info
              size={16}
              className="shrink-0"
              aria-hidden="true"
            />

            <p>
              The charging estimate includes
              reduced charging power at higher
              battery levels.
            </p>
          </div>
        )}
      </div>

      {/* CLEAN ENERGY FORECAST */}

      <div className="space-y-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Leaf
            size={20}
            className="text-brand"
            aria-hidden="true"
          />

          Clean energy forecast
        </h4>

        {energyForecast.averageCleanEnergyPercentage !== null ? (
          <>
            <p className="text-2xl font-bold text-brand tabular-nums">
              {
                percentage(
                  energyForecast.averageCleanEnergyPercentage,
                )
              }
            </p>

            <p className="text-xs text-muted">
              Forecast share of clean electricity
              during the planned charging period.
            </p>

            <div
              role="img"
              aria-label={
                `Forecast clean energy: ${
                  percentage(
                    energyForecast.averageCleanEnergyPercentage,
                  )
                }`
              }
              className="h-3 overflow-hidden rounded-full bg-surface-secondary"
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{
                  width: `${
                    Math.max(
                      0,
                      Math.min(
                        100,
                        energyForecast.averageCleanEnergyPercentage,
                      ),
                    )
                  }%`,
                }}
              />
            </div>
          </>
        ) : (
          <p className="font-semibold">
            Forecast unavailable
          </p>
        )}

        <div
          className={
            `status-message ${forecastClass}`
          }
        >
          {energyForecast.status === 'complete' ? (
            <CheckCircle2
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />
          ) : (
            <Info
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />
          )}

          <div className="min-w-0">
            <p className="text-sm font-medium">
              {energyForecast.status === 'complete'
                ? 'Complete forecast'
                : energyForecast.status === 'partial'
                  ? 'Partial forecast'
                  : 'Energy forecast unavailable'}
            </p>

            <p className="mt-1 text-xs">
              Forecast coverage:
              {' '}
              {
                percentage(
                  energyForecast.coveragePercentage,
                )
              }
            </p>
          </div>
        </div>

        <dl className={gridClass}>
          <DetailItem
            label="Forecast period begins"
            value={dateTime(energyForecast.from)}
          />

          <DetailItem
            label="Forecast period ends"
            value={dateTime(energyForecast.to)}
          />
        </dl>

        {energyForecast.fetchedAt && (
          <p className="text-xs text-muted">
            Forecast retrieved:
            {' '}
            {dateTime(energyForecast.fetchedAt)}
          </p>
        )}

        <p className="text-xs text-muted">
          Source: UK Carbon Intensity API.
          This is a forecast of the national
          electricity generation mix, not a
          verified energy supply at this station.
        </p>
      </div>

      {/* COMPATIBLE CONNECTORS */}

      <div className="space-y-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Plug
            size={19}
            className="text-brand"
            aria-hidden="true"
          />

          Compatible connectors
        </h4>

        <div className="grid grid-cols-1 gap-2">
          {charger.compatibleConnectors.map(
            (connector, index) => (
              <div
                key={`${connector.connectorType}-${index}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line bg-surface-secondary p-3"
              >
                <div className="min-w-0">
                  <p className="wrap-break-word text-sm font-semibold">
                    {connector.connectorType}
                  </p>

                  <p className="mt-1 text-xs text-muted">
                    Station power:
                    {' '}
                    {
                      formatPower(
                        connector.stationPowerKw,
                        language,
                      )
                    }
                  </p>
                </div>

                <div>
                  <p className="text-sm font-semibold text-brand">
                    {
                      formatPower(
                        connector.effectivePowerKw,
                        language,
                      )
                    }
                  </p>

                  <p className="text-xs text-muted">
                    Effective power
                  </p>
                </div>
              </div>
            ),
          )}
        </div>
      </div>

      {/* ROUTING INFORMATION */}

      <div className="space-y-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Route
            size={20}
            className="text-brand"
            aria-hidden="true"
          />

          Driving and detour
        </h4>

        <dl className={gridClass}>
          <DetailItem
            label="Distance from previous stop"
            value={
              distance(
                stop.distanceFromPreviousStopKm,
              )
            }
          />

          <DetailItem
            label="Driving time from previous stop"
            value={
              duration(
                stop.drivingMinutesFromPreviousStop,
              )
            }
          />

          <DetailItem
            label="Additional driving distance"
            value={distance(stop.detourDistanceKm)}
          />

          <DetailItem
            label="Additional driving time"
            value={duration(stop.detourMinutes)}
          />
        </dl>

        <p className="text-xs text-muted">
          Detour estimates may be approximate.
          Review any routing warnings in the
          journey summary.
        </p>
      </div>

      {/* REPORTED CHARGING PRICE */}

      <div className="space-y-2 rounded-xl border border-line bg-surface-secondary p-4">
        <h4 className="text-sm font-semibold">
          Reported charging price
        </h4>

        {charger.reportedChargingCost ? (
          <p className="wrap-break-word text-sm">
            {charger.reportedChargingCost}
          </p>
        ) : (
          <p className="text-sm text-muted">
            Price information unavailable.
          </p>
        )}

        <p className="text-xs text-muted">
          Prices are supplied by the station
          catalogue and may be outdated.
          Confirm current tariffs directly
          with the operator.
        </p>
      </div>

      {/* DEMONSTRATION RESERVATION */}

      <div className="space-y-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <CalendarCheck
            size={20}
            className="text-brand"
            aria-hidden="true"
          />

          Demonstration reservation
        </h4>

        <div
          className={[
            'status-message',

            stop.simulatedReservationAvailable
              ? 'status-success'
              : 'status-warning',
          ].join(' ')}
        >
          {stop.simulatedReservationAvailable ? (
            <CheckCircle2
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />
          )}

          <p className="text-sm">
            {stop.simulatedReservationAvailable
              ? 'A demonstration reservation was available when this journey was calculated.'
              : 'Demonstration reservation availability could not be confirmed.'}
          </p>
        </div>

        {validReservationDuration && (
          <dl className={gridClass}>
            <DetailItem
              label="Reservation start"
              value={
                dateTime(
                  stop.chargingStartsAt,
                )
              }
            />

            <DetailItem
              label="Reservation duration"
              value={
                `${reservationDuration} ${
                  reservationDuration === 1
                    ? 'hour'
                    : 'hours'
                }`
              }
            />
          </dl>
        )}

        {validReservationDuration && (
          <p className="text-xs text-muted">
            Demonstration reservations use
            whole-hour durations, rounded up
            from the estimated charging time.
            The final reservation end time may
            therefore be later than the planned
            charging end time.
          </p>
        )}

        {!validReservationDuration && (
          <p className="text-sm text-muted">
            This charging session does not fit
            the supported reservation duration
            of 1–6 hours.
          </p>
        )}

        {isStale && (
          <p className="text-sm text-warning">
            Recalculate the journey before
            making a reservation.
          </p>
        )}

        <p className="text-xs text-muted">
          This is an internal GreenChargeUK
          demonstration reservation. It does
          not reserve a physical charging point
          or confirm actual station availability.
        </p>

        {onReserve && (
          <button
            type="button"
            className="app-button-primary min-h-11 w-full justify-center"
            disabled={!canReserve}
            onClick={handleReserve}
          >
            <CalendarCheck
              size={18}
              aria-hidden="true"
            />

            Create demo reservation
          </button>
        )}
      </div>

      {/* STATION ACTIONS */}

      {(onSelectCharger || onShowMap) && (
        <div className="flex flex-wrap gap-2">
          {onSelectCharger && (
            <button
              type="button"
              className="app-button min-h-11 flex-1 justify-center"
              onClick={() =>
                onSelectCharger(
                  charger.chargerId,
                )
              }
            >
              <ExternalLink
                size={17}
                aria-hidden="true"
              />

              Station details
            </button>
          )}

          {onShowMap && (
            <button
              type="button"
              className="app-button min-h-11 flex-1 justify-center"
              onClick={() =>
                onShowMap(
                  charger.chargerId,
                )
              }
            >
              <MapPin
                size={17}
                aria-hidden="true"
              />

              Show on map
            </button>
          )}
        </div>
      )}
    </article>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function JourneyChargingStops({
  plan,
  isStale = false,
  isLoading = false,
  compact = false,
  selectedChargerId = null,
  onSelectCharger,
  onShowMap,
  onReserve,
}: JourneyChargingStopsProps) {
  const headingId = useId();

  const {
    settings,
  } = useSettings();

  const language = settings.language;

  const singleColumn =
    compact ||
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const journeyFeasible =
    plan.status !== 'infeasible' &&
    plan.summary.destinationReachable &&
    plan.summary.reserveMaintained &&
    plan.plannedRoute !== null;

  return (
    <section
      className="app-card min-w-0 space-y-6"
      aria-labelledby={headingId}
    >
      {/* HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <BatteryCharging
              size={24}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-lg font-semibold"
            >
              Planned charging stops
            </h2>

            <p className="mt-1 text-sm text-muted">
              Compatible charging stations,
              estimated battery levels and
              scheduled charging periods.
            </p>
          </div>
        </div>

        <span className="rounded-lg bg-surface-secondary px-3 py-2 text-sm font-medium">
          {
            formatNumber(
              plan.chargingStops.length,
              language,
            )
          }
          {' '}
          {
            plan.chargingStops.length === 1
              ? 'stop'
              : 'stops'
          }
        </span>
      </div>

      {/* INFEASIBLE JOURNEY */}

      {!journeyFeasible && (
        <div className="status-message status-warning">
          <AlertTriangle
            size={22}
            className="shrink-0"
            aria-hidden="true"
          />

          <div>
            <p className="font-semibold">
              Complete charging plan unavailable
            </p>

            <p className="mt-1 text-sm">
              The planner could not verify a
              complete journey. Review your
              vehicle configuration, charger
              access preferences or search
              corridor.
            </p>

            <p className="mt-2 text-xs">
              Any stops shown below belong
              to an incomplete plan and cannot
              be reserved from this result.
            </p>
          </div>
        </div>
      )}

      {/* DIRECT JOURNEY */}

      {journeyFeasible &&
        plan.chargingStops.length === 0 && (
          <div className="status-message status-success">
            <CheckCircle2
              size={24}
              className="shrink-0"
              aria-hidden="true"
            />

            <div>
              <p className="font-semibold">
                No charging stops required
              </p>

              <p className="mt-1 text-sm">
                Your vehicle can complete this
                journey while maintaining the
                configured minimum battery
                reserve.
              </p>
            </div>
          </div>
        )}

      {/* TOTAL CHARGING TIME */}

      {journeyFeasible &&
        plan.chargingStops.length > 0 && (
          <div
            className={
              singleColumn
                ? 'grid grid-cols-1 gap-3'
                : 'grid grid-cols-1 gap-3 sm:grid-cols-3'
            }
          >
            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Timer
                  size={16}
                  aria-hidden="true"
                />

                Total charging time
              </p>

              <p className="mt-2 text-lg font-bold tabular-nums">
                {
                  formatTravelDuration(
                    plan.summary.chargingMinutes,
                    language,
                  )
                }
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Clock
                  size={16}
                  aria-hidden="true"
                />

                Total waiting time
              </p>

              <p className="mt-2 text-lg font-bold tabular-nums">
                {
                  formatTravelDuration(
                    plan.summary.waitingMinutes,
                    language,
                  )
                }
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Zap
                  size={16}
                  aria-hidden="true"
                />

                Total grid energy
              </p>

              <p className="mt-2 text-lg font-bold tabular-nums">
                {
                  formatNumber(
                    plan.summary.estimatedGridEnergyKwh,
                    language,
                    2,
                  )
                }
                {' kWh'}
              </p>
            </div>
          </div>
        )}

      {/* CHARGING STOP CARDS */}

      {plan.chargingStops.length > 0 && (
        <div className="min-w-0 space-y-4">
          {plan.chargingStops.map(
            (stop, index) => (
              <ChargingStopCard
                key={
                  `${stop.charger.chargerId}-${stop.index}`
                }
                stop={stop}
                stopNumber={index + 1}
                reserve={
                  plan.vehicle.minimumSocPercentage
                }
                isStale={isStale}
                isLoading={isLoading}
                journeyFeasible={journeyFeasible}
                singleColumn={singleColumn}
                selected={
                  selectedChargerId ===
                  stop.charger.chargerId
                }
                onSelectCharger={onSelectCharger}
                onShowMap={onShowMap}
                onReserve={onReserve}
              />
            ),
          )}
        </div>
      )}

      {/* GENERAL DISCLAIMER */}

      <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
        <Info
          size={17}
          className="shrink-0"
          aria-hidden="true"
        />

        <p>
          Charging durations depend on vehicle
          specifications, battery temperature,
          charging curves and actual station
          performance. Station occupancy and
          operator reservations are not verified
          in real time.
        </p>
      </div>
    </section>
  );
}

export default JourneyChargingStops;
