import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useId,
  useState,
} from 'react';

import {
  AlertTriangle,
  Battery,
  BatteryCharging,
  ChartNoAxesCombined,
  CheckCircle2,
  Info,
  Table2,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  formatDateTime,
  formatDistance,
  formatNumber,
  formatPercentage,
  formatTime,
} from '../../utils/formatters';

import type {
  JourneyPlanResponse,
  JourneyTimelineEventType,
} from '../../types/journey.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface JourneyBatteryChartProps {
  plan: JourneyPlanResponse;

  isStale?: boolean;

  compact?: boolean;
}

// ============================================
// CHART TYPES
// ============================================

type BatteryChartView =
  | 'chart'
  | 'table';

interface BatteryPoint {
  id: string;

  label: string;

  eventType: JourneyTimelineEventType;

  timestamp: number;

  socPercentage: number;

  energyKwh: number;

  remainingRangeKm: number;

  reserveMaintained: boolean;
}

// ============================================
// CHART DIMENSIONS
// ============================================

const CHART = {
  width: 800,

  height: 340,

  paddingLeft: 58,

  paddingRight: 24,

  paddingTop: 28,

  paddingBottom: 64,
} as const;

const Y_AXIS_VALUES = [
  0,
  20,
  40,
  60,
  80,
  100,
] as const;

const EVENT_LABELS:
  Record<JourneyTimelineEventType, string> = {
    departure: 'Departure',

    driving: 'Driving',

    waypoint: 'Intermediate stop',

    waiting: 'Waiting',

    charging: 'Charging',

    arrival: 'Arrival',
  };

// ============================================
// BUILD CHART DATA
// ============================================

function buildBatteryPoints(
  plan: JourneyPlanResponse,
): BatteryPoint[] {
  const points: BatteryPoint[] = [];

  for (const event of plan.timeline) {
    if (event.batteryAtStart) {
      points.push({
        id: `${event.id}-start`,

        label: `${event.title} — start`,

        eventType: event.type,

        timestamp:
          Date.parse(event.startsAt),

        socPercentage:
          event.batteryAtStart.socPercentage,

        energyKwh:
          event.batteryAtStart.energyKwh,

        remainingRangeKm:
          event.batteryAtStart
            .estimatedRemainingRangeKm,

        reserveMaintained:
          event.batteryAtStart
            .reserveMaintained,
      });
    }

    if (event.batteryAtEnd) {
      points.push({
        id: `${event.id}-end`,

        label: `${event.title} — end`,

        eventType: event.type,

        timestamp:
          Date.parse(event.endsAt),

        socPercentage:
          event.batteryAtEnd.socPercentage,

        energyKwh:
          event.batteryAtEnd.energyKwh,

        remainingRangeKm:
          event.batteryAtEnd
            .estimatedRemainingRangeKm,

        reserveMaintained:
          event.batteryAtEnd
            .reserveMaintained,
      });
    }
  }

  const validPoints = points
    .filter(
      (point) =>
        Number.isFinite(point.timestamp) &&
        Number.isFinite(point.socPercentage) &&
        point.socPercentage >= 0 &&
        point.socPercentage <= 100 &&
        Number.isFinite(point.energyKwh) &&
        Number.isFinite(point.remainingRangeKm),
    )
    .sort(
      (first, second) =>
        first.timestamp - second.timestamp,
    );

  // Remove duplicate states occurring at
  // the boundary between consecutive events.

  return validPoints.filter(
    (point, index, allPoints) => {
      if (index === 0) {
        return true;
      }

      const previous =
        allPoints[index - 1];

      if (!previous) {
        return true;
      }

      return (
        previous.timestamp !== point.timestamp ||
        previous.socPercentage !==
          point.socPercentage ||
        previous.energyKwh !== point.energyKwh
      );
    },
  );
}

// ============================================
// CHART HELPERS
// ============================================

function getChartX(
  timestamp: number,

  firstTimestamp: number,

  lastTimestamp: number,
): number {
  const availableWidth =
    CHART.width -
    CHART.paddingLeft -
    CHART.paddingRight;

  const duration = Math.max(
    1,

    lastTimestamp - firstTimestamp,
  );

  const progress =
    (timestamp - firstTimestamp) /
    duration;

  return (
    CHART.paddingLeft +
    progress * availableWidth
  );
}

function getChartY(
  percentage: number,
): number {
  const availableHeight =
    CHART.height -
    CHART.paddingTop -
    CHART.paddingBottom;

  return (
    CHART.paddingTop +
    availableHeight *
      (1 - percentage / 100)
  );
}

function getAxisTimestamps(
  firstTimestamp: number,

  lastTimestamp: number,

  tickCount: number,
): number[] {
  if (lastTimestamp <= firstTimestamp) {
    return [firstTimestamp];
  }

  return Array.from(
    {
      length: tickCount + 1,
    },

    (_, index) =>
      Math.round(
        firstTimestamp +
        (
          lastTimestamp -
          firstTimestamp
        ) *
        index /
        tickCount,
      ),
  );
}

// ============================================
// BATTERY METRIC
// ============================================

interface BatteryMetricProps {
  label: string;

  value: string;

  description?: string;

  success?: boolean;
}

function BatteryMetric({
  label,
  value,
  description,
  success = false,
}: BatteryMetricProps) {
  return (
    <div className="min-w-0 space-y-2 rounded-xl border border-line bg-surface-secondary p-4">
      <p className="text-xs text-muted">
        {label}
      </p>

      <p
        className={[
          'wrap-break-word text-xl font-bold tabular-nums',

          success
            ? 'text-success'
            : 'text-content',
        ].join(' ')}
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
// MAIN COMPONENT
// ============================================

export function JourneyBatteryChart({
  plan,
  isStale = false,
  compact = false,
}: JourneyBatteryChartProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const chartId = useId();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const language = settings.language;

  const [view, setView] =
    useState<BatteryChartView>('chart');

  const [
    selectedPointId,
    setSelectedPointId,
  ] = useState<string | null>(null);

  const points =
    buildBatteryPoints(plan);

  const reserve =
    plan.vehicle.minimumSocPercentage;

  const firstPoint =
    points[0];

  const lastPoint =
    points[points.length - 1];

  const selectedPoint =
    points.find(
      (point) =>
        point.id === selectedPointId,
    ) ??
    firstPoint ??
    null;

  const hasChartData =
    points.length >= 2 &&
    firstPoint !== undefined &&
    lastPoint !== undefined &&
    lastPoint.timestamp >
      firstPoint.timestamp;

  const journeyFeasible =
    plan.status !== 'infeasible' &&
    plan.summary.destinationReachable &&
    plan.summary.reserveMaintained &&
    plan.plannedRoute !== null;

  const preferTable =
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const effectiveView =
    preferTable
      ? 'table'
      : view;

  const singleColumn =
    compact || preferTable;

  const gridClass =
    singleColumn
      ? 'grid grid-cols-1 gap-3'
      : 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4';

  // ==========================================
  // FORMATTERS
  // ==========================================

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
    `${formatNumber(value, language, 2)} kWh`;

  const distance = (
    value: number,
  ): string =>
    formatDistance(
      value,
      resolvedDistanceUnit,
      language,
    );

  // ==========================================
  // SVG COORDINATES
  // ==========================================

  const firstTimestamp =
    firstPoint?.timestamp ?? 0;

  const lastTimestamp =
    lastPoint?.timestamp ?? 1;

  const chartBottom =
    getChartY(0);

  const chartRight =
    CHART.width -
    CHART.paddingRight;

  const reserveY =
    getChartY(reserve);

  const chartPoints = points.map(
    (point) => ({
      ...point,

      x: getChartX(
        point.timestamp,

        firstTimestamp,

        lastTimestamp,
      ),

      y: getChartY(
        point.socPercentage,
      ),
    }),
  );

  const linePath =
    chartPoints
      .map(
        (point, index) =>
          `${index === 0 ? 'M' : 'L'} ` +
          `${point.x} ${point.y}`,
      )
      .join(' ');

  const firstChartPoint =
    chartPoints[0];

  const lastChartPoint =
    chartPoints[chartPoints.length - 1];

  const areaPath =
    firstChartPoint && lastChartPoint
      ? (
          `${linePath} ` +
          `L ${lastChartPoint.x} ${chartBottom} ` +
          `L ${firstChartPoint.x} ${chartBottom} Z`
        )
      : '';

  const axisTimestamps =
    getAxisTimestamps(
      firstTimestamp,

      lastTimestamp,

      compact ? 3 : 5,
    );

  const selectedChartPoint =
    chartPoints.find(
      (point) =>
        point.id === selectedPoint?.id,
    );

  // ==========================================
  // CHARGING PERIODS
  // ==========================================

  const chargingPeriods =
    plan.timeline
      .filter(
        (event) =>
          event.type === 'charging',
      )
      .map((event) => ({
        id: event.id,

        startsAt:
          Date.parse(event.startsAt),

        endsAt:
          Date.parse(event.endsAt),
      }))
      .filter(
        (period) =>
          Number.isFinite(period.startsAt) &&
          Number.isFinite(period.endsAt) &&
          period.endsAt > period.startsAt &&
          period.startsAt >= firstTimestamp &&
          period.endsAt <= lastTimestamp,
      );

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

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
            ><GreenChargeTranslatedText text={"Journey battery profile"} fallback={"Journey battery profile"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Estimated battery levels throughout the journey, including driving, charging and planned stops."} fallback={"Estimated battery levels throughout the journey, including driving, charging and planned stops."} /></p>
          </div>
        </div>

        {!preferTable && (
          <div
            role="group"
            aria-label={greenChargeT("Battery profile view")}
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              className={[
                'app-button min-h-11',

                effectiveView === 'chart'
                  ? 'border-primary bg-primary/10 text-brand'
                  : '',
              ].join(' ')}
              aria-pressed={
                effectiveView === 'chart'
              }
              onClick={() =>
                setView('chart')
              }
            >
              <ChartNoAxesCombined
                size={17}
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Chart"} fallback={"Chart"} /></button>

            <button
              type="button"
              className={[
                'app-button min-h-11',

                effectiveView === 'table'
                  ? 'border-primary bg-primary/10 text-brand'
                  : '',
              ].join(' ')}
              aria-pressed={
                effectiveView === 'table'
              }
              onClick={() =>
                setView('table')
              }
            >
              <Table2
                size={17}
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Table"} fallback={"Table"} /></button>
          </div>
        )}
      </div>

      {/* STALE RESULT */}

      {isStale && (
        <div
          role="status"
          className="status-message status-warning"
        >
          <AlertTriangle
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"This battery profile belongs to the previous journey configuration. Recalculate the journey to update the estimates."} fallback={"This battery profile belongs to the previous journey configuration. Recalculate the journey to update the estimates."} /></p>
        </div>
      )}

      {/* BATTERY METRICS */}

      <div className={gridClass}>
        <BatteryMetric
          label={greenChargeT("Starting battery")}
          value={
            percentage(
              plan.summary.startingSocPercentage,
            )
          }
          description={
            energy(
              plan.batteryModel.startingEnergyKwh,
            )
          }
        />

        <BatteryMetric
          label={greenChargeT("Minimum reserve")}
          value={percentage(reserve)}
          description={
            energy(
              plan.batteryModel.minimumEnergyKwh,
            )
          }
        />

        <BatteryMetric
          label={greenChargeT("Lowest battery level")}
          value={
            journeyFeasible
              ? percentage(
                  plan.summary.minimumObservedSocPercentage,
                )
              : 'Unavailable'
          }
          success={journeyFeasible}
        />

        <BatteryMetric
          label={greenChargeT("Battery at destination")}
          value={
            journeyFeasible
              ? percentage(
                  plan.summary.arrivalSocPercentage,
                )
              : 'Unavailable'
          }
          success={journeyFeasible}
        />
      </div>

      {/* RESERVE STATUS */}

      <div
        className={[
          'status-message',

          journeyFeasible
            ? 'status-success'
            : 'status-warning',
        ].join(' ')}
      >
        {journeyFeasible ? (
          <CheckCircle2
            size={21}
            className="shrink-0"
            aria-hidden="true"
          />
        ) : (
          <AlertTriangle
            size={21}
            className="shrink-0"
            aria-hidden="true"
          />
        )}

        <div className="min-w-0">
          <p className="font-semibold">
            {journeyFeasible
              ? greenChargeT("Minimum battery reserve maintained")
              : greenChargeT("Complete battery profile not verified")}
          </p>

          <p className="mt-1 text-sm">
            {journeyFeasible
              ? (
                  `The lowest estimated battery level is ` +
                  `${percentage(plan.summary.minimumObservedSocPercentage)}. ` +
                  `The configured minimum is ${percentage(reserve)}.`
                )
              : (
                  'A complete journey could not be verified. ' +
                  'Any battery states shown below represent ' +
                  'the available part of the simulation.'
                )}
          </p>
        </div>
      </div>

      {/* EMPTY STATE */}

      {points.length === 0 && (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <Battery
            size={32}
            className="mx-auto text-muted"
            aria-hidden="true"
          />

          <p className="mt-3 font-semibold"><GreenChargeTranslatedText text={"Battery profile unavailable"} fallback={"Battery profile unavailable"} /></p>

          <p className="mt-2 text-sm text-muted"><GreenChargeTranslatedText text={"No valid battery simulation points were returned for this journey."} fallback={"No valid battery simulation points were returned for this journey."} /></p>
        </div>
      )}

      {/* SVG CHART */}

      {effectiveView === 'chart' &&
        hasChartData && (
          <div className="min-w-0 space-y-4 rounded-xl border border-line p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold"><GreenChargeTranslatedText text={"Battery level over time"} fallback={"Battery level over time"} /></h3>

              <span className="text-xs text-muted"><GreenChargeTranslatedText text={"State of charge (%)"} fallback={"State of charge (%)"} /></span>
            </div>

            <svg
              viewBox={
                `0 0 ${CHART.width} ${CHART.height}`
              }
              className="block h-auto w-full min-w-0"
              role="img"
              aria-labelledby={`${chartId}-title`}
              aria-describedby={`${chartId}-description`}
            >
              <title id={`${chartId}-title`}><GreenChargeTranslatedText text={"Journey battery level over time"} fallback={"Journey battery level over time"} /></title>

              <desc id={`${chartId}-description`}><GreenChargeTranslatedText text={"The line represents estimated battery levels at each journey event. Shaded charging periods indicate when the vehicle receives energy. The dashed horizontal line indicates the minimum battery reserve. Detailed values are available in the table view."} fallback={"The line represents estimated battery levels at each journey event. Shaded charging periods indicate when the vehicle receives energy. The dashed horizontal line indicates the minimum battery reserve. Detailed values are available in the table view."} /></desc>

              <defs>
                <pattern
                  id={`${chartId}-reserve`}
                  width="8"
                  height="8"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="8"
                    stroke="var(--color-danger)"
                    strokeWidth="2"
                    opacity="0.18"
                  />
                </pattern>

                <pattern
                  id={`${chartId}-charging`}
                  width="8"
                  height="8"
                  patternUnits="userSpaceOnUse"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="8"
                    stroke="var(--color-primary)"
                    strokeWidth="2"
                    opacity="0.22"
                  />
                </pattern>
              </defs>

              {/* RESERVE ZONE */}

              <rect
                x={CHART.paddingLeft}
                y={reserveY}
                width={
                  chartRight -
                  CHART.paddingLeft
                }
                height={
                  chartBottom -
                  reserveY
                }
                fill={
                  `url(#${chartId}-reserve)`
                }
              />

              {/* HORIZONTAL GRID */}

              {Y_AXIS_VALUES.map(
                (value) => {
                  const y =
                    getChartY(value);

                  return (
                    <g key={value}>
                      <line
                        x1={CHART.paddingLeft}
                        x2={chartRight}
                        y1={y}
                        y2={y}
                        stroke="var(--color-line)"
                        strokeDasharray="3 4"
                      />

                      <text
                        x={
                          CHART.paddingLeft - 12
                        }
                        y={y + 4}
                        textAnchor="end"
                        fontSize="12"
                        fill="var(--color-muted)"
                      >
                        {value}%
                      </text>
                    </g>
                  );
                },
              )}

              {/* CHARGING PERIODS */}

              {chargingPeriods.map(
                (period) => {
                  const startX =
                    getChartX(
                      period.startsAt,

                      firstTimestamp,

                      lastTimestamp,
                    );

                  const endX =
                    getChartX(
                      period.endsAt,

                      firstTimestamp,

                      lastTimestamp,
                    );

                  return (
                    <rect
                      key={period.id}
                      x={startX}
                      y={CHART.paddingTop}
                      width={
                        Math.max(
                          1,

                          endX - startX,
                        )
                      }
                      height={
                        chartBottom -
                        CHART.paddingTop
                      }
                      fill={
                        `url(#${chartId}-charging)`
                      }
                    />
                  );
                },
              )}

              {/* BATTERY AREA */}

              <path
                d={areaPath}
                fill="var(--color-primary)"
                fillOpacity="0.08"
              />

              {/* MINIMUM RESERVE LINE */}

              <line
                x1={CHART.paddingLeft}
                x2={chartRight}
                y1={reserveY}
                y2={reserveY}
                stroke="var(--color-danger)"
                strokeWidth="1.8"
                strokeDasharray="7 5"
              />

              {/* BATTERY LINE */}

              <path
                d={linePath}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* EVENT MARKERS */}

              {chartPoints.map(
                (point) => (
                  <circle
                    key={point.id}
                    cx={point.x}
                    cy={point.y}
                    r={
                      selectedPoint?.id === point.id
                        ? 6
                        : 3.5
                    }
                    fill={
                      point.reserveMaintained
                        ? 'var(--color-primary)'
                        : 'var(--color-danger)'
                    }
                    stroke="var(--color-surface)"
                    strokeWidth="1.5"
                  >
                    <title>
                      {greenChargeT(point.label)}
                      {': '}
                      {
                        percentage(
                          point.socPercentage,
                        )
                      }
                    </title>
                  </circle>
                ),
              )}

              {/* SELECTED EVENT */}

              {selectedChartPoint && (
                <g>
                  <line
                    x1={selectedChartPoint.x}
                    x2={selectedChartPoint.x}
                    y1={CHART.paddingTop}
                    y2={chartBottom}
                    stroke="var(--color-content)"
                    strokeDasharray="3 4"
                    strokeOpacity="0.5"
                  />

                  <text
                    x={
                      Math.max(
                        CHART.paddingLeft + 32,

                        Math.min(
                          chartRight - 32,

                          selectedChartPoint.x,
                        ),
                      )
                    }
                    y={
                      Math.max(
                        16,

                        selectedChartPoint.y - 14,
                      )
                    }
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="600"
                    fill="var(--color-content)"
                  >
                    {
                      percentage(
                        selectedChartPoint.socPercentage,
                      )
                    }
                  </text>
                </g>
              )}

              {/* X AXIS */}

              <line
                x1={CHART.paddingLeft}
                x2={chartRight}
                y1={chartBottom}
                y2={chartBottom}
                stroke="var(--color-line)"
                strokeWidth="1.5"
              />

              {axisTimestamps.map(
                (timestamp, index) => {
                  const x =
                    getChartX(
                      timestamp,

                      firstTimestamp,

                      lastTimestamp,
                    );

                  return (
                    <g key={`${timestamp}-${index}`}>
                      <line
                        x1={x}
                        x2={x}
                        y1={chartBottom}
                        y2={chartBottom + 6}
                        stroke="var(--color-line)"
                      />

                      <text
                        x={x}
                        y={chartBottom + 24}
                        textAnchor="middle"
                        fontSize="11"
                        fill="var(--color-muted)"
                      >
                        {
                          formatTime(
                            new Date(
                              timestamp,
                            ).toISOString(),

                            language,
                          )
                        }
                      </text>
                    </g>
                  );
                },
              )}

              <text
                x={CHART.width / 2}
                y={CHART.height - 8}
                textAnchor="middle"
                fontSize="12"
                fill="var(--color-muted)"
              ><GreenChargeTranslatedText text={"Journey time (UK local time)"} fallback={"Journey time (UK local time)"} /></text>
            </svg>

            {/* CHART LEGEND */}

            <div className="flex flex-wrap gap-x-5 gap-y-3 text-xs">
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-1 w-6 rounded-full bg-primary"
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Estimated battery level"} fallback={"Estimated battery level"} /></span>

              <span className="inline-flex items-center gap-2">
                <span
                  className="h-3 w-6 border-t-2 border-dashed border-danger"
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Minimum battery reserve"} fallback={"Minimum battery reserve"} />{' '}
                ({percentage(reserve)})
              </span>

              <span className="inline-flex items-center gap-2">
                <span
                  className="h-4 w-5 border border-primary bg-primary/10"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, transparent 0px, transparent 3px, currentColor 3px, currentColor 4px)',

                    color: 'var(--color-primary)',
                  }}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Charging period"} fallback={"Charging period"} /></span>
            </div>

            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Lines between recorded battery states represent estimated changes. They do not show live vehicle telemetry."} fallback={"Lines between recorded battery states represent estimated changes. They do not show live vehicle telemetry."} /></p>
          </div>
        )}

      {/* SELECTED BATTERY EVENT */}

      {effectiveView === 'chart' &&
        hasChartData &&
        selectedPoint && (
          <div className="min-w-0 space-y-4 rounded-xl border border-line bg-surface-secondary p-4">
            <label
              htmlFor={`${chartId}-event`}
              className="block text-sm font-semibold"
            ><GreenChargeTranslatedText text={"Inspect journey event"} fallback={"Inspect journey event"} /></label>

            <select
              id={`${chartId}-event`}
              className="app-select w-full min-w-0"
              value={selectedPoint.id}
              onChange={(event) =>
                setSelectedPointId(
                  event.currentTarget.value,
                )
              }
            >
              {points.map((point) => (
                <option
                  key={point.id}
                  value={point.id}
                >
                  {
                    formatDateTime(
                      new Date(
                        point.timestamp,
                      ).toISOString(),

                      language,
                    )
                  }
                  {' — '}
                  {greenChargeT(point.label)}
                  {' — '}
                  {
                    percentage(
                      point.socPercentage,
                    )
                  }
                </option>
              ))}
            </select>

            <dl
              className={
                singleColumn
                  ? 'grid grid-cols-1 gap-3'
                  : 'grid grid-cols-1 gap-3 sm:grid-cols-3'
              }
              aria-live="polite"
            >
              <div>
                <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Battery level"} fallback={"Battery level"} /></dt>

                <dd className="mt-1 text-xl font-bold tabular-nums">
                  {
                    percentage(
                      selectedPoint.socPercentage,
                    )
                  }
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Battery energy"} fallback={"Battery energy"} /></dt>

                <dd className="mt-1 font-semibold">
                  {
                    energy(
                      selectedPoint.energyKwh,
                    )
                  }
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Estimated remaining range"} fallback={"Estimated remaining range"} /></dt>

                <dd className="mt-1 font-semibold">
                  {
                    distance(
                      selectedPoint.remainingRangeKm,
                    )
                  }
                </dd>
              </div>
            </dl>

            <p
              className={
                selectedPoint.reserveMaintained
                  ? 'text-sm font-medium text-success'
                  : 'text-sm font-medium text-danger'
              }
            >
              {selectedPoint.reserveMaintained
                ? greenChargeT("Battery reserve maintained")
                : greenChargeT("Battery below minimum reserve")}
            </p>
          </div>
        )}

      {/* ACCESSIBLE DATA VIEW */}

      {points.length > 0 &&
        (
          effectiveView === 'table' ||
          !hasChartData
        ) && (
          <div className="min-w-0 space-y-3">
            <h3 className="font-semibold"><GreenChargeTranslatedText text={"Detailed battery states"} fallback={"Detailed battery states"} /></h3>

            {preferTable && (
              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"A readable data layout is enabled by your accessibility settings."} fallback={"A readable data layout is enabled by your accessibility settings."} /></p>
            )}

            {points.map((point) => (
              <article
                key={point.id}
                className="min-w-0 space-y-3 rounded-xl border border-line bg-surface-secondary p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-muted">
                      {
                        formatDateTime(
                          new Date(
                            point.timestamp,
                          ).toISOString(),

                          language,
                        )
                      }
                    </p>

                    <h4 className="mt-1 wrap-break-word text-sm font-semibold">
                      {greenChargeT(point.label)}
                    </h4>

                    <p className="mt-1 text-xs text-muted">
                      {
                        EVENT_LABELS[
                          point.eventType
                        ]
                      }
                    </p>
                  </div>

                  <p
                    className={[
                      'text-xl font-bold tabular-nums',

                      point.reserveMaintained
                        ? 'text-success'
                        : 'text-danger',
                    ].join(' ')}
                  >
                    {
                      percentage(
                        point.socPercentage,
                      )
                    }
                  </p>
                </div>

                <dl
                  className={
                    singleColumn
                      ? 'grid grid-cols-1 gap-3'
                      : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
                  }
                >
                  <div>
                    <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Battery energy"} fallback={"Battery energy"} /></dt>

                    <dd className="mt-1 text-sm font-semibold">
                      {
                        energy(
                          point.energyKwh,
                        )
                      }
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Estimated remaining range"} fallback={"Estimated remaining range"} /></dt>

                    <dd className="mt-1 text-sm font-semibold">
                      {
                        distance(
                          point.remainingRangeKm,
                        )
                      }
                    </dd>
                  </div>
                </dl>

                <p
                  className={
                    point.reserveMaintained
                      ? 'text-xs font-medium text-success'
                      : 'text-xs font-medium text-danger'
                  }
                >
                  {point.reserveMaintained
                    ? greenChargeT("Reserve maintained")
                    : greenChargeT("Below minimum reserve")}
                </p>
              </article>
            ))}
          </div>
        )}

      {/* DISCLAIMER */}

      <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
        <Info
          size={17}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"Battery levels are simulated using the configured vehicle capacity, estimated driving range, charging efficiency and planned road distances. Actual battery consumption may differ because of weather, speed, terrain, temperature and vehicle condition."} fallback={"Battery levels are simulated using the configured vehicle capacity, estimated driving range, charging efficiency and planned road distances. Actual battery consumption may differ because of weather, speed, terrain, temperature and vehicle condition."} /></p>
      </div>
    </section>
  );
}

export default JourneyBatteryChart;
