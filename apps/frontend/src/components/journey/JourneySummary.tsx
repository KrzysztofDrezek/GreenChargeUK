import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useId } from 'react';

import {
  AlertTriangle,
  Battery,
  BatteryCharging,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flag,
  Info,
  Leaf,
  MapPin,
  Route,
  ShieldCheck,
  Star,
  Timer,
  Zap,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  formatDistance,
  formatDateTime,
  formatNumber,
  formatPercentage,
  formatTravelDuration,
} from '../../utils/formatters';

import {
  JOURNEY_OPTIMISATION_LABELS,
  JOURNEY_STATUS_LABELS,
} from '../../types/journey.types';

import type {
  JourneyPlanResponse,
} from '../../types/journey.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface JourneySummaryProps {
  plan: JourneyPlanResponse;
  isStale?: boolean;
  executionTimeMs?: number | null;
  compact?: boolean;
}

// ============================================
// METRIC CARD
// ============================================

interface MetricCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  description?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}

function MetricCard({
  icon: Icon,
  label,
  value,
  description,
  tone = 'default',
}: MetricCardProps) {
  const toneClass = {
    default: 'text-content',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-danger',
  }[tone];

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-line bg-surface-secondary p-4">
      <div className="flex items-start gap-2">
        <Icon
          size={20}
          className={`shrink-0 ${toneClass}`}
          aria-hidden="true"
        />

        <p className="text-sm font-medium text-muted">
          {label}
        </p>
      </div>

      <p
        className={`wrap-break-word text-2xl font-bold tabular-nums ${toneClass}`}
      >
        {value}
      </p>

      {description && (
        <p className="text-xs text-muted">
          {description}
        </p>
      )}
    </div>
  );
}

// ============================================
// DETAIL ROW
// ============================================

interface DetailRowProps {
  label: string;
  value: string;
}

function DetailRow({
  label,
  value,
}: DetailRowProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b border-line py-3 last:border-b-0">
      <dt className="min-w-0 text-sm text-muted">
        {label}
      </dt>

      <dd className="min-w-0 wrap-break-word text-sm font-semibold tabular-nums">
        {value}
      </dd>
    </div>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function JourneySummary({
  plan,
  isStale = false,
  executionTimeMs = null,
  compact = false,
}: JourneySummaryProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const language = settings.language;
  const distanceUnit = resolvedDistanceUnit;

  const {
    summary,
    vehicle,
    batteryModel,
  } = plan;

  const singleColumn =
    compact ||
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const isReachable =
    summary.destinationReachable;

  const reserveMaintained =
    summary.reserveMaintained;

  const isFeasible =
    isReachable &&
    reserveMaintained &&
    plan.plannedRoute !== null &&
    plan.status !== 'infeasible';

  const hasLimitations =
    plan.status === 'partial';

  const hasChargingStops =
    summary.chargingStopCount > 0;

  // ==========================================
  // FORMATTERS
  // ==========================================

  const distance = (
    value: number | null,
  ): string =>
    value !== null &&
    Number.isFinite(value)
      ? formatDistance(
          value,
          distanceUnit,
          language,
        )
      : 'Unavailable';

  const duration = (
    value: number | null,
  ): string =>
    value !== null &&
    Number.isFinite(value)
      ? formatTravelDuration(
          value,
          language,
        )
      : 'Unavailable';

  const percentage = (
    value: number | null,
  ): string =>
    value !== null &&
    Number.isFinite(value)
      ? formatPercentage(
          value,
          language,
          2,
        )
      : 'Unavailable';

  const energy = (
    value: number,
  ): string =>
    Number.isFinite(value)
      ? `${formatNumber(value, language, 2)} kWh`
      : 'Unavailable';

  const dateTime = (
    value: string | null,
  ): string =>
    value !== null &&
    Number.isFinite(Date.parse(value))
      ? formatDateTime(value, language)
      : 'Unavailable';

  // ==========================================
  // STATUS PRESENTATION
  // ==========================================

  const statusClass =
    !isFeasible
      ? 'status-danger'
      : hasLimitations
        ? 'status-warning'
        : 'status-success';

  const StatusIcon =
    !isFeasible || hasLimitations
      ? AlertTriangle
      : CheckCircle2;

  const statusTitle =
    !isFeasible
      ? 'Journey not feasible'
      : JOURNEY_STATUS_LABELS[plan.status];

  const statusDescription =
    !isFeasible
      ? 'The planner could not verify a complete journey while maintaining the configured battery reserve.'
      : hasLimitations
        ? 'The destination is reachable, but some routing or energy information could not be fully verified.'
        : 'The planned journey reaches the destination while maintaining the configured minimum battery reserve.';

  const optimisationChanged =
    plan.optimisationRequested !==
    plan.optimisationApplied;

  const reserveMargin =
    summary.minimumObservedSocPercentage -
    vehicle.minimumSocPercentage;

  // ==========================================
  // ENERGY FORECAST PRESENTATION
  // ==========================================

  const cleanEnergyValue =
    !hasChargingStops
      ? 'Not required'
      : percentage(
          summary.averageChargingCleanEnergyPercentage,
        );

  const forecastDescription =
    !hasChargingStops
      ? 'No charging stops are required.'
      : summary.forecastCoveragePercentage === null
        ? 'Clean energy forecasts are unavailable.'
        : `Forecast coverage: ${percentage(
            summary.forecastCoveragePercentage,
          )}`;

  // ==========================================
  // LAYOUT
  // ==========================================

  const metricGridClass =
    singleColumn
      ? 'grid grid-cols-1 gap-3'
      : 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3';

  const detailGridClass =
    singleColumn
      ? 'grid grid-cols-1 gap-4'
      : 'grid grid-cols-1 gap-4 lg:grid-cols-2';

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

  return (
    <section
      className="app-card min-w-0 space-y-6"
      aria-labelledby={headingId}
    >
      {/* HEADER */}

      <div className="flex min-w-0 items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-3 text-brand">
          <Route
            size={24}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0">
          <h2
            id={headingId}
            className="text-lg font-semibold"
          ><GreenChargeTranslatedText text={"Journey summary"} fallback={"Journey summary"} /></h2>

          <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Estimated journey performance based on your vehicle configuration and available charging stations."} fallback={"Estimated journey performance based on your vehicle configuration and available charging stations."} /></p>
        </div>
      </div>

      {/* STALE RESULT WARNING */}

      {isStale && (
        <div
          role="status"
          className="status-message status-warning"
        >
          <AlertTriangle
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <div>
            <p className="font-semibold"><GreenChargeTranslatedText text={"Journey configuration has changed"} fallback={"Journey configuration has changed"} /></p>

            <p className="mt-1 text-sm"><GreenChargeTranslatedText text={"This result belongs to the previous configuration. Recalculate the journey before relying on these estimates."} fallback={"This result belongs to the previous configuration. Recalculate the journey before relying on these estimates."} /></p>
          </div>
        </div>
      )}

      {/* JOURNEY STATUS */}

      <div
        className={`status-message ${statusClass}`}
        role="status"
      >
        <StatusIcon
          size={24}
          className="shrink-0"
          aria-hidden="true"
        />

        <div className="min-w-0">
          <p className="font-semibold">
            {statusTitle}
          </p>

          <p className="mt-1 text-sm">
            {statusDescription}
          </p>
        </div>
      </div>

      {/* ORIGIN AND DESTINATION */}

      <div className="space-y-4 rounded-xl border border-line p-4">
        <div className={detailGridClass}>
          <div className="flex min-w-0 items-start gap-3">
            <MapPin
              size={21}
              className="mt-1 shrink-0 text-brand"
              aria-hidden="true"
            />

            <div className="min-w-0">
              <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Departure"} fallback={"Departure"} /></p>

              <p className="mt-1 wrap-break-word font-semibold">
                {plan.origin.displayName}
              </p>

              <p className="mt-1 text-sm text-muted">
                {dateTime(summary.departureAt)}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-start gap-3">
            <Flag
              size={21}
              className="mt-1 shrink-0 text-brand"
              aria-hidden="true"
            />

            <div className="min-w-0">
              <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Estimated arrival"} fallback={"Estimated arrival"} /></p>

              <p className="mt-1 wrap-break-word font-semibold">
                {plan.destination.displayName}
              </p>

              <p className="mt-1 text-sm text-muted">
                {isFeasible
                  ? dateTime(summary.estimatedArrivalAt)
                  : greenChargeT("Arrival could not be verified")}
              </p>
            </div>
          </div>
        </div>

        {plan.waypoints.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Intermediate locations"} fallback={"Intermediate locations"} /></p>

            <ol className="mt-2 space-y-2">
              {plan.waypoints.map(
                (waypoint, index) => (
                  <li
                    key={`${waypoint.id}-${index}`}
                    className="flex min-w-0 items-start gap-2 text-sm"
                  >
                    <span className="shrink-0 font-semibold">
                      {index + 1}.
                    </span>

                    <span className="wrap-break-word">
                      {waypoint.displayName}

                      {(waypoint.stopDurationMinutes ?? 0) > 0 && (
                        <span className="text-muted">
                          {' — '}
                          {duration(
                            waypoint.stopDurationMinutes ?? 0,
                          )}
                          {<GreenChargeTranslatedText text={"stop"} fallback={" stop"} />}
                        </span>
                      )}
                    </span>
                  </li>
                ),
              )}
            </ol>
          </div>
        )}
      </div>

      {/* PRIMARY METRICS */}

      <div className={metricGridClass}>
        <MetricCard
          icon={Route}
          label={
            isFeasible
              ? greenChargeT("Planned journey distance")
              : greenChargeT("Original road distance")
          }
          value={
            isFeasible
              ? distance(summary.plannedDistanceKm)
              : distance(summary.originalDistanceKm)
          }
          description={
            isFeasible
              ? greenChargeT("Original route: {{value0}}", { value0: String(distance(summary.originalDistanceKm)) })
              : greenChargeT("A feasible charging route was not verified.")
          }
        />

        <MetricCard
          icon={Clock}
          label={greenChargeT("Total journey time")}
          value={
            isFeasible
              ? duration(summary.totalJourneyMinutes)
              : 'Unavailable'
          }
          description={
            isFeasible
              ? greenChargeT("Driving: {{value0}}", { value0: String(duration(summary.drivingMinutes)) })
              : greenChargeT("A complete journey time cannot be estimated.")
          }
        />

        <MetricCard
          icon={BatteryCharging}
          label={greenChargeT("Charging stops")}
          value={
            isFeasible
              ? formatNumber(
                  summary.chargingStopCount,
                  language,
                )
              : 'Unavailable'
          }
          description={
            !isFeasible
              ? greenChargeT("A complete charging plan is unavailable.")
              : hasChargingStops
                ? greenChargeT("Charging time: {{value0}}", { value0: String(duration(summary.chargingMinutes)) })
                : greenChargeT("No charging stops required.")
          }
        />

        <MetricCard
          icon={Battery}
          label={greenChargeT("Battery at destination")}
          value={
            isFeasible
              ? percentage(summary.arrivalSocPercentage)
              : 'Unavailable'
          }
          tone={
            isFeasible
              ? 'success'
              : 'warning'
          }
          description={
            greenChargeT("Minimum reserve: {{value0}}", { value0: String(percentage(vehicle.minimumSocPercentage)) })
          }
        />

        <MetricCard
          icon={Leaf}
          label={greenChargeT("Forecast clean energy during charging")}
          value={
            isFeasible
              ? cleanEnergyValue
              : 'Unavailable'
          }
          tone={
            isFeasible &&
            hasChargingStops &&
            summary.averageChargingCleanEnergyPercentage !== null
              ? 'success'
              : 'default'
          }
          description={
            isFeasible
              ? forecastDescription
              : greenChargeT("No verified charging schedule.")
          }
        />

        <MetricCard
          icon={ShieldCheck}
          label={greenChargeT("Lowest battery level")}
          value={
            isFeasible
              ? percentage(
                  summary.minimumObservedSocPercentage,
                )
              : 'Unavailable'
          }
          tone={
            isFeasible
              ? 'success'
              : 'warning'
          }
          description={
            isFeasible
              ? greenChargeT("{{value0}} percentage points above reserve", { value0: String(formatNumber(reserveMargin, language, 2)) })
              : greenChargeT("Battery reserve could not be verified for the complete journey.")
          }
        />
      </div>

      {/* DETAILED METRICS */}

      {isFeasible && (
        <div className={detailGridClass}>
          <div className="min-w-0 rounded-xl border border-line p-4">
            <h3 className="flex items-center gap-2 font-semibold">
              <Timer
                size={20}
                className="shrink-0 text-brand"
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Journey time breakdown"} fallback={"Journey time breakdown"} /></h3>

            <dl className="mt-2">
              <DetailRow
                label={greenChargeT("Driving time")}
                value={duration(summary.drivingMinutes)}
              />

              <DetailRow
                label={greenChargeT("Charging time")}
                value={duration(summary.chargingMinutes)}
              />

              <DetailRow
                label={greenChargeT("Waiting for cleaner energy")}
                value={duration(summary.waitingMinutes)}
              />

              <DetailRow
                label={greenChargeT("Intermediate stops")}
                value={duration(summary.waypointMinutes)}
              />

              <DetailRow
                label={greenChargeT("Total journey time")}
                value={duration(summary.totalJourneyMinutes)}
              />

              <DetailRow
                label={greenChargeT("Additional journey distance")}
                value={distance(summary.additionalDistanceKm)}
              />
            </dl>
          </div>

          <div className="min-w-0 rounded-xl border border-line p-4">
            <h3 className="flex items-center gap-2 font-semibold">
              <Zap
                size={20}
                className="shrink-0 text-brand"
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Estimated energy consumption"} fallback={"Estimated energy consumption"} /></h3>

            <dl className="mt-2">
              <DetailRow
                label={greenChargeT("Usable battery capacity")}
                value={energy(vehicle.batteryCapacityKwh)}
              />

              <DetailRow
                label={greenChargeT("Starting battery energy")}
                value={energy(batteryModel.startingEnergyKwh)}
              />

              <DetailRow
                label={greenChargeT("Energy used for driving")}
                value={energy(summary.estimatedDrivingEnergyKwh)}
              />

              <DetailRow
                label={greenChargeT("Energy added to battery")}
                value={energy(summary.estimatedChargingEnergyKwh)}
              />

              <DetailRow
                label={greenChargeT("Energy drawn from chargers")}
                value={energy(summary.estimatedGridEnergyKwh)}
              />

              <DetailRow
                label={greenChargeT("Estimated charging losses")}
                value={
                  energy(
                    Math.max(
                      0,
                      summary.estimatedGridEnergyKwh -
                        summary.estimatedChargingEnergyKwh,
                    ),
                  )
                }
              />
            </dl>
          </div>
        </div>
      )}

      {/* OPTIMISATION SUMMARY */}

      <div className="min-w-0 space-y-3 rounded-xl border border-line bg-surface-secondary p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <Star
            size={19}
            className="shrink-0 text-brand"
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Planning strategy"} fallback={"Planning strategy"} /></h3>

        <dl className={detailGridClass}>
          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Requested optimisation"} fallback={"Requested optimisation"} /></dt>

            <dd className="mt-1 wrap-break-word font-semibold">
              {
                JOURNEY_OPTIMISATION_LABELS[
                  plan.optimisationRequested
                ]
              }
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Applied optimisation"} fallback={"Applied optimisation"} /></dt>

            <dd className="mt-1 wrap-break-word font-semibold">
              {
                JOURNEY_OPTIMISATION_LABELS[
                  plan.optimisationApplied
                ]
              }
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Compatible charging candidates"} fallback={"Compatible charging candidates"} /></dt>

            <dd className="mt-1 font-semibold tabular-nums">
              {
                formatNumber(
                  plan.candidates.length,
                  language,
                )
              }
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Preferred operator stops"} fallback={"Preferred operator stops"} /></dt>

            <dd className="mt-1 font-semibold tabular-nums">
              {isFeasible
                ? formatNumber(
                    summary.preferredOperatorStopCount,
                    language,
                  )
                : greenChargeT("Unavailable")}
            </dd>
          </div>
        </dl>

        {optimisationChanged && (
          <div className="status-message status-warning">
            <Info
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="text-sm"><GreenChargeTranslatedText text={"The requested optimisation strategy could not be fully applied. The planner used an alternative strategy."} fallback={"The requested optimisation strategy could not be fully applied. The planner used an alternative strategy."} /></p>
          </div>
        )}
      </div>

      {/* PLANNING WARNINGS */}

      {plan.warnings.length > 0 && (
        <div className="min-w-0 space-y-3">
          <h3 className="font-semibold"><GreenChargeTranslatedText text={"Journey information and warnings"} fallback={"Journey information and warnings"} /></h3>

          {plan.warnings.map(
            (warning, index) => {
              const warningClass =
                warning.severity === 'critical'
                  ? 'status-danger'
                  : warning.severity === 'warning'
                    ? 'status-warning'
                    : 'status-info';

              const WarningIcon =
                warning.severity === 'info'
                  ? Info
                  : AlertTriangle;

              return (
                <div
                  key={`${warning.code}-${warning.chargerId ?? ''}-${index}`}
                  className={`status-message ${warningClass}`}
                >
                  <WarningIcon
                    size={18}
                    className="shrink-0"
                    aria-hidden="true"
                  />

                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase">
                      {warning.severity === 'critical'
                        ? greenChargeT("Critical")
                        : warning.severity === 'warning'
                          ? greenChargeT("Warning")
                          : greenChargeT("Information")}
                    </p>

                    <p className="mt-1 wrap-break-word text-sm">
                      {warning.message}
                    </p>
                  </div>
                </div>
              );
            },
          )}
        </div>
      )}

      {/* CALCULATION METADATA */}

      <div className="space-y-2 border-t border-line pt-4">
        <div className="flex items-start gap-2 text-xs text-muted">
          <CalendarClock
            size={17}
            className="shrink-0"
            aria-hidden="true"
          />

          <p><GreenChargeTranslatedText text={"Calculated at:"} fallback={"Calculated at:"} />{' '}
            {dateTime(plan.calculatedAt)}
          </p>
        </div>

        {executionTimeMs !== null &&
          Number.isFinite(executionTimeMs) && (
            <div className="flex items-start gap-2 text-xs text-muted">
              <Timer
                size={17}
                className="shrink-0"
                aria-hidden="true"
              />

              <p><GreenChargeTranslatedText text={"Request completed in"} fallback={"Request completed in"} />{' '}
                {
                  formatNumber(
                    executionTimeMs / 1000,
                    language,
                    2,
                  )
                }
                {' '}<GreenChargeTranslatedText text={"seconds."} fallback={"seconds."} /></p>
            </div>
          )}

        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Road routing: OSRM. Charging station data: Open Charge Map. UK energy forecasts: Carbon Intensity API."} fallback={"Road routing: OSRM. Charging station data: Open Charge Map. UK energy forecasts: Carbon Intensity API."} /></p>

        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"All travel, battery and charging estimates are indicative. Live traffic, actual charging station occupancy and real operator reservations are not included."} fallback={"All travel, battery and charging estimates are indicative. Live traffic, actual charging station occupancy and real operator reservations are not included."} /></p>
      </div>
    </section>
  );
}

export default JourneySummary;
