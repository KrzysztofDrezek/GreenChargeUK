import { useAppTranslation as useDynamicAppTranslation } from '../../i18n/useAppTranslation';
import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useId,
  useState,
} from 'react';

import {
  AlertTriangle,
  BatteryCharging,
  CarFront,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Info,
  ListOrdered,
  MapPin,
  Navigation,
  Route,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  formatDateTime,
  formatDistance,
  formatNumber,
  formatPercentage,
  formatTravelDuration,
} from '../../utils/formatters';

import type {
  JourneyPlanResponse,
  JourneyTimelineEvent,
  JourneyTimelineEventType,
} from '../../types/journey.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface JourneyTimelineProps {
  plan: JourneyPlanResponse;
  isStale?: boolean;
  compact?: boolean;
  selectedChargerId?: string | null;

  onSelectCharger?: (
    chargerId: string,
  ) => void;

  onShowMap?: (
    chargerId: string,
  ) => void;
}

// ============================================
// EVENT CONFIGURATION
// ============================================

const EVENT_CONFIG = {
  departure: {
    label: 'Departure',
    icon: Navigation,
    style: 'border-primary bg-primary/10 text-brand',
  },

  driving: {
    label: 'Driving',
    icon: CarFront,
    style: 'border-line bg-surface-secondary text-content',
  },

  waypoint: {
    label: 'Intermediate stop',
    icon: MapPin,
    style: 'border-info bg-info/10 text-info',
  },

  waiting: {
    label: 'Waiting',
    icon: Clock,
    style: 'border-warning bg-warning/10 text-warning',
  },

  charging: {
    label: 'Charging',
    icon: BatteryCharging,
    style: 'border-primary bg-primary/10 text-brand',
  },

  arrival: {
    label: 'Arrival',
    icon: Flag,
    style: 'border-success bg-success/10 text-success',
  },
} as const;

// ============================================
// TIMELINE FILTERS
// ============================================

type TimelineFilter =
  | 'all'
  | 'stops'
  | 'charging'
  | 'driving';

const FILTER_OPTIONS: {
  value: TimelineFilter;
  label: string;
}[] = [
  {
    value: 'all',
    label: 'All events',
  },
  {
    value: 'stops',
    label: 'Stops',
  },
  {
    value: 'charging',
    label: 'Charging',
  },
  {
    value: 'driving',
    label: 'Driving',
  },
];

function matchesFilter(
  event: JourneyTimelineEvent,
  filter: TimelineFilter,
): boolean {
  switch (filter) {
    case 'all':
      return true;

    case 'stops':
      return event.type !== 'driving';

    case 'charging':
      return (
        event.type === 'charging' ||
        event.type === 'waiting'
      );

    case 'driving':
      return event.type === 'driving';
  }
}

// ============================================
// INDIVIDUAL TIMELINE EVENT
// ============================================

interface TimelineEventCardProps {
  event: JourneyTimelineEvent;
  reservePercentage: number;
  expanded: boolean;
  selected: boolean;
  singleColumn: boolean;

  onToggle: () => void;

  onSelectCharger?: (
    chargerId: string,
  ) => void;

  onShowMap?: (
    chargerId: string,
  ) => void;
}

function TimelineEventCard({
  event,
  reservePercentage,
  expanded,
  selected,
  singleColumn,
  onToggle,
  onSelectCharger,
  onShowMap,
}: TimelineEventCardProps) {
  const greenChargeT = useGreenChargeTranslation();

  const id = useId();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const language = settings.language;

  const config = EVENT_CONFIG[event.type];

  const Icon = config.icon;

  const batteryStart =
    event.batteryAtStart;

  const batteryEnd =
    event.batteryAtEnd;

  const batteryChange =
    batteryStart && batteryEnd
      ? batteryEnd.socPercentage -
        batteryStart.socPercentage
      : null;

  const reserveMaintained =
    (
      batteryStart?.reserveMaintained ??
      true
    ) &&
    (
      batteryEnd?.reserveMaintained ??
      true
    );

  const percentage = (
    value: number,
  ): string =>
    formatPercentage(value, language, 2);

  const duration =
    formatTravelDuration(
      event.durationMinutes,
      language,
    );

  const hasDuration =
    event.durationMinutes > 0;

  const isCharging =
    event.type === 'charging';

  const gridClass =
    singleColumn
      ? 'grid grid-cols-1 gap-3'
      : 'grid grid-cols-1 gap-3 sm:grid-cols-2';

  return (
    <article
      className={[
        'min-w-0 overflow-hidden rounded-xl border',

        selected
          ? 'border-primary bg-primary/5'
          : 'border-line bg-surface',
      ].join(' ')}
    >
      {/* EVENT HEADER */}

      <button
        type="button"
        className="flex min-h-11 w-full min-w-0 items-start gap-3 p-4 text-left"
        aria-expanded={expanded}
        aria-controls={`${id}-details`}
        onClick={onToggle}
      >
        <span
          className={[
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',

            config.style,
          ].join(' ')}
        >
          <Icon
            size={21}
            aria-hidden="true"
          />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-muted">
            {greenChargeT(config.label)}
          </span>

          <span className="mt-1 block wrap-break-word font-semibold">
            {event.title}
          </span>

          <span className="mt-1 block text-xs text-muted">
            {
              formatDateTime(
                event.startsAt,
                language,
              )
            }
          </span>

          {hasDuration && (
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium">
              <Clock
                size={14}
                aria-hidden="true"
              />

              {duration}
            </span>
          )}

          {event.distanceKm !== null && (
            <span className="mt-2 block text-xs text-muted">
              {
                formatDistance(
                  event.distanceKm,
                  resolvedDistanceUnit,
                  language,
                )
              }
            </span>
          )}
        </span>

        <span className="shrink-0 text-muted">
          {expanded ? (
            <ChevronUp
              size={20}
              aria-hidden="true"
            />
          ) : (
            <ChevronDown
              size={20}
              aria-hidden="true"
            />
          )}
        </span>
      </button>

      {/* BATTERY QUICK SUMMARY */}

      {(batteryStart || batteryEnd) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-xs">
          <BatteryCharging
            size={16}
            className="shrink-0 text-brand"
            aria-hidden="true"
          />

          <span className="text-muted"><GreenChargeTranslatedText text={"Battery:"} fallback={"Battery:"} /></span>

          {batteryStart && (
            <span className="font-semibold tabular-nums">
              {
                percentage(
                  batteryStart.socPercentage,
                )
              }
            </span>
          )}

          {batteryStart &&
            batteryEnd &&
            batteryStart.socPercentage !==
              batteryEnd.socPercentage && (
                <span aria-hidden="true">
                  →
                </span>
              )}

          {batteryEnd &&
            (
              !batteryStart ||
              batteryStart.socPercentage !==
                batteryEnd.socPercentage
            ) && (
              <span
                className={[
                  'font-semibold tabular-nums',

                  isCharging
                    ? 'text-success'
                    : 'text-content',
                ].join(' ')}
              >
                {
                  percentage(
                    batteryEnd.socPercentage,
                  )
                }
              </span>
            )}

          {!reserveMaintained && (
            <span className="font-medium text-danger"><GreenChargeTranslatedText text={"Below reserve"} fallback={"Below reserve"} /></span>
          )}
        </div>
      )}

      {/* EVENT DETAILS */}

      <div
        id={`${id}-details`}
        hidden={!expanded}
        className="space-y-4 border-t border-line bg-surface-secondary p-4"
      >
        <dl className={gridClass}>
          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Starts"} fallback={"Starts"} /></dt>

            <dd className="mt-1 wrap-break-word text-sm font-semibold">
              {
                formatDateTime(
                  event.startsAt,
                  language,
                )
              }
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Ends"} fallback={"Ends"} /></dt>

            <dd className="mt-1 wrap-break-word text-sm font-semibold">
              {
                formatDateTime(
                  event.endsAt,
                  language,
                )
              }
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Duration"} fallback={"Duration"} /></dt>

            <dd className="mt-1 text-sm font-semibold">
              {duration}
            </dd>
          </div>

          {event.distanceKm !== null && (
            <div>
              <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Road distance"} fallback={"Road distance"} /></dt>

              <dd className="mt-1 text-sm font-semibold">
                {
                  formatDistance(
                    event.distanceKm,
                    resolvedDistanceUnit,
                    language,
                  )
                }
              </dd>
            </div>
          )}
        </dl>

        {/* DETAILED BATTERY STATES */}

        {(batteryStart || batteryEnd) && (
          <div className="space-y-3 rounded-lg border border-line bg-surface p-3">
            <h4 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Battery performance"} fallback={"Battery performance"} /></h4>

            <dl className={gridClass}>
              {batteryStart && (
                <div>
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Battery at start"} fallback={"Battery at start"} /></dt>

                  <dd className="mt-1 font-semibold tabular-nums">
                    {
                      percentage(
                        batteryStart.socPercentage,
                      )
                    }
                  </dd>

                  <dd className="mt-1 text-xs text-muted">
                    {
                      formatNumber(
                        batteryStart.energyKwh,
                        language,
                        2,
                      )
                    }
                    {' kWh'}
                  </dd>
                </div>
              )}

              {batteryEnd && (
                <div>
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Battery at end"} fallback={"Battery at end"} /></dt>

                  <dd className="mt-1 font-semibold tabular-nums">
                    {
                      percentage(
                        batteryEnd.socPercentage,
                      )
                    }
                  </dd>

                  <dd className="mt-1 text-xs text-muted">
                    {
                      formatNumber(
                        batteryEnd.energyKwh,
                        language,
                        2,
                      )
                    }
                    {' kWh'}
                  </dd>
                </div>
              )}

              {batteryChange !== null && (
                <div>
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Battery level change"} fallback={"Battery level change"} /></dt>

                  <dd
                    className={[
                      'mt-1 font-semibold tabular-nums',

                      batteryChange > 0
                        ? 'text-success'
                        : 'text-content',
                    ].join(' ')}
                  >
                    {batteryChange > 0
                      ? '+'
                      : ''}
                    {
                      formatNumber(
                        batteryChange,
                        language,
                        2,
                      )
                    }
                    {<GreenChargeTranslatedText text={"p.p."} fallback={" p.p."} />}
                  </dd>
                </div>
              )}

              {batteryEnd && (
                <div>
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Estimated remaining range"} fallback={"Estimated remaining range"} /></dt>

                  <dd className="mt-1 text-sm font-semibold">
                    {
                      formatDistance(
                        batteryEnd
                          .estimatedRemainingRangeKm,
                        resolvedDistanceUnit,
                        language,
                      )
                    }
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex items-start gap-2 text-xs">
              {reserveMaintained ? (
                <CheckCircle2
                  size={16}
                  className="shrink-0 text-success"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  size={16}
                  className="shrink-0 text-danger"
                  aria-hidden="true"
                />
              )}

              <p>
                {reserveMaintained
                  ? greenChargeT("Battery reserve maintained.")
                  : greenChargeT("Battery reserve not maintained.")}

                {<GreenChargeTranslatedText text={"Minimum reserve:"} fallback={" Minimum reserve: "} />}

                {percentage(reservePercentage)}.
              </p>
            </div>
          </div>
        )}

        {/* CHARGER ACTIONS */}

        {event.chargerId && (
          <div className="flex flex-wrap gap-2">
            {onSelectCharger && (
              <button
                type="button"
                className="app-button min-h-11 flex-1 justify-center"
                onClick={() => {
                  if (event.chargerId) {
                    onSelectCharger(
                      event.chargerId,
                    );
                  }
                }}
              >
                <Info
                  size={16}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Station details"} fallback={"Station details"} /></button>
            )}

            {onShowMap && (
              <button
                type="button"
                className="app-button min-h-11 flex-1 justify-center"
                onClick={() => {
                  if (event.chargerId) {
                    onShowMap(
                      event.chargerId,
                    );
                  }
                }}
              >
                <MapPin
                  size={16}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Show on map"} fallback={"Show on map"} /></button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

// ============================================
// JOURNEY TIME BREAKDOWN
// ============================================

interface TimeSegment {
  type: JourneyTimelineEventType;
  label: string;
  minutes: number;
  colour: string;
}

function JourneyTimeBreakdown({
  plan,
}: {
  plan: JourneyPlanResponse;
}) {
  const dynamicAppT = useDynamicAppTranslation();

  const {
    settings,
  } = useSettings();

  const language = settings.language;

  const segments: TimeSegment[] = [
    {
      type: 'driving',
      label: 'Driving',
      minutes: plan.summary.drivingMinutes,
      colour: 'var(--color-info)',
    },
    {
      type: 'charging',
      label: 'Charging',
      minutes: plan.summary.chargingMinutes,
      colour: 'var(--color-primary)',
    },
    {
      type: 'waiting',
      label: 'Waiting',
      minutes: plan.summary.waitingMinutes,
      colour: 'var(--color-warning)',
    },
    {
      type: 'waypoint',
      label: 'Intermediate stops',
      minutes: plan.summary.waypointMinutes,
      colour: 'var(--color-secondary)',
    },
  ];

  const validSegments =
    segments.filter(
      (segment) =>
        Number.isFinite(segment.minutes) &&
        segment.minutes > 0,
    );

  const total = validSegments.reduce(
    (sum, segment) =>
      sum + segment.minutes,
    0,
  );

  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface-secondary p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold"><GreenChargeTranslatedText text={"Journey time allocation"} fallback={"Journey time allocation"} /></h3>

        <span className="font-semibold tabular-nums">
          {
            formatTravelDuration(
              total,
              language,
            )
          }
        </span>
      </div>

      {total > 0 && (
        <div
          role="img"
          aria-label={
            validSegments
              .map(
                (segment) =>
                  `${segment.label}: ${
                    formatTravelDuration(
                      segment.minutes,
                      language,
                    )
                  }`,
              )
              .join('. ')
          }
          className="flex h-5 overflow-hidden rounded-lg border border-line bg-surface"
        >
          {validSegments.map(
            (segment) => (
              <div
                key={segment.type}
                className="h-full"
                style={{
                  width: `${
                    segment.minutes /
                    total * 100
                  }%`,

                  backgroundColor:
                    segment.colour,
                }}
              />
            ),
          )}
        </div>
      )}

      <dl className="space-y-3">
        {segments.map((segment) => (
          <div
            key={segment.type}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <dt className="flex items-center gap-2 text-sm">
              <span
                className="h-3 w-3 shrink-0 rounded-sm border border-line"
                style={{
                  backgroundColor:
                    segment.colour,
                }}
                aria-hidden="true"
              />

              {dynamicAppT(segment.label)}
            </dt>

            <dd className="flex flex-wrap items-center gap-3 text-sm">
              <span className="text-muted tabular-nums">
                {
                  formatPercentage(
                    total > 0
                      ? Math.max(
                          0,
                          segment.minutes,
                        ) / total * 100
                      : 0,
                    language,
                    1,
                  )
                }
              </span>

              <span className="font-semibold tabular-nums">
                {
                  formatTravelDuration(
                    segment.minutes,
                    language,
                  )
                }
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function JourneyTimeline({
  plan,
  isStale = false,
  compact = false,
  selectedChargerId = null,
  onSelectCharger,
  onShowMap,
}: JourneyTimelineProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const {
    settings,
  } = useSettings();

  const language = settings.language;

  const [filter, setFilter] =
    useState<TimelineFilter>('all');

  const [
    expandedEvents,
    setExpandedEvents,
  ] = useState<Set<string>>(
    () => new Set<string>(),
  );

  const [
    collapsedEvents,
    setCollapsedEvents,
  ] = useState<Set<string>>(
    () => new Set<string>(),
  );

  const singleColumn =
    compact ||
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const journeyFeasible =
    plan.status !== 'infeasible' &&
    plan.summary.destinationReachable &&
    plan.summary.reserveMaintained &&
    plan.plannedRoute !== null;

  const events = [...plan.timeline]
    .filter(
      (event) =>
        Number.isFinite(
          Date.parse(event.startsAt),
        ) &&
        Number.isFinite(
          Date.parse(event.endsAt),
        ) &&
        Date.parse(event.endsAt) >=
          Date.parse(event.startsAt),
    )
    .sort(
      (first, second) =>
        Date.parse(first.startsAt) -
        Date.parse(second.startsAt),
    );

  const visibleEvents =
    events.filter(
      (event) =>
        matchesFilter(event, filter),
    );

  // Charging events are expanded by
  // default. Other events start collapsed.

  const isExpanded = (
    event: JourneyTimelineEvent,
  ): boolean => {
    if (collapsedEvents.has(event.id)) {
      return false;
    }

    return (
      expandedEvents.has(event.id) ||
      event.type === 'charging'
    );
  };

  const toggleEvent = (
    event: JourneyTimelineEvent,
  ): void => {
    const currentlyExpanded =
      isExpanded(event);

    setExpandedEvents((previous) => {
      const next = new Set(previous);

      if (currentlyExpanded) {
        next.delete(event.id);
      } else {
        next.add(event.id);
      }

      return next;
    });

    setCollapsedEvents((previous) => {
      const next = new Set(previous);

      if (currentlyExpanded) {
        next.add(event.id);
      } else {
        next.delete(event.id);
      }

      return next;
    });
  };

  const allVisibleExpanded =
    visibleEvents.length > 0 &&
    visibleEvents.every(isExpanded);

  const toggleAllVisible = (): void => {
    const ids = visibleEvents.map(
      (event) => event.id,
    );

    setExpandedEvents((previous) => {
      const next = new Set(previous);

      for (const id of ids) {
        if (allVisibleExpanded) {
          next.delete(id);
        } else {
          next.add(id);
        }
      }

      return next;
    });

    setCollapsedEvents((previous) => {
      const next = new Set(previous);

      for (const id of ids) {
        if (allVisibleExpanded) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }

      return next;
    });
  };

  return (
    <section
      className="app-card min-w-0 space-y-6"
      aria-labelledby={headingId}
    >
      {/* HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <ListOrdered
              size={24}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-lg font-semibold"
            ><GreenChargeTranslatedText text={"Journey timeline"} fallback={"Journey timeline"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Follow the planned journey from departure to arrival, including all charging periods and intermediate stops."} fallback={"Follow the planned journey from departure to arrival, including all charging periods and intermediate stops."} /></p>
          </div>
        </div>

        <span className="rounded-lg bg-surface-secondary px-3 py-2 text-sm font-medium">
          {events.length}
          {' '}
          {events.length === 1
            ? greenChargeT("event")
            : greenChargeT("events")}
        </span>
      </div>

      {/* RESULT WARNINGS */}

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

          <p className="text-sm"><GreenChargeTranslatedText text={"This timeline belongs to the previous journey configuration. Recalculate to update the schedule."} fallback={"This timeline belongs to the previous journey configuration. Recalculate to update the schedule."} /></p>
        </div>
      )}

      {!journeyFeasible && (
        <div className="status-message status-warning">
          <AlertTriangle
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"A complete journey could not be verified. The timeline may only contain part of the attempted journey."} fallback={"A complete journey could not be verified. The timeline may only contain part of the attempted journey."} /></p>
        </div>
      )}

      {/* DEPARTURE AND ARRIVAL */}

      <div
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-3'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
        }
      >
        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Navigation
              size={17}
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Departure"} fallback={"Departure"} /></div>

          <p className="mt-2 wrap-break-word font-semibold">
            {plan.origin.displayName}
          </p>

          <p className="mt-1 text-sm">
            {
              formatDateTime(
                plan.summary.departureAt,
                language,
              )
            }
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Flag
              size={17}
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Estimated arrival"} fallback={"Estimated arrival"} /></div>

          <p className="mt-2 wrap-break-word font-semibold">
            {plan.destination.displayName}
          </p>

          <p className="mt-1 text-sm">
            {journeyFeasible &&
              plan.summary.estimatedArrivalAt
                ? formatDateTime(
                    plan.summary.estimatedArrivalAt,
                    language,
                  )
                : greenChargeT("Arrival not verified")}
          </p>
        </div>
      </div>

      {/* TIME ALLOCATION */}

      {journeyFeasible && (
        <JourneyTimeBreakdown
          plan={plan}
        />
      )}

      {/* FILTER CONTROLS */}

      {events.length > 0 && (
        <div className="space-y-3">
          <div
            role="group"
            aria-label={greenChargeT("Filter journey events")}
            className="flex flex-wrap gap-2"
          >
            {FILTER_OPTIONS.map(
              (option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={
                    filter === option.value
                  }
                  className={[
                    'app-button min-h-11',

                    filter === option.value
                      ? 'border-primary bg-primary/10 text-brand'
                      : '',
                  ].join(' ')}
                  onClick={() =>
                    setFilter(
                      option.value,
                    )
                  }
                >
                  {greenChargeT(option.label)}
                </button>
              ),
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              role="status"
              className="text-xs text-muted"
            ><GreenChargeTranslatedText text={"Showing"} fallback={"Showing"} />{' '}
              {visibleEvents.length}
              {<GreenChargeTranslatedText text={"of"} fallback={" of "} />}
              {events.length}
              {<GreenChargeTranslatedText text={"events"} fallback={" events"} />}
            </p>

            {visibleEvents.length > 0 && (
              <button
                type="button"
                className="app-button min-h-11"
                onClick={toggleAllVisible}
              >
                {allVisibleExpanded ? (
                  <ChevronUp
                    size={16}
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                  />
                )}

                {allVisibleExpanded
                  ? greenChargeT("Collapse all")
                  : greenChargeT("Expand all")}
              </button>
            )}
          </div>
        </div>
      )}

      {/* EMPTY STATE */}

      {visibleEvents.length === 0 && (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <Route
            size={30}
            className="mx-auto text-muted"
            aria-hidden="true"
          />

          <p className="mt-3 font-semibold">
            {events.length === 0
              ? greenChargeT("Journey timeline unavailable")
              : greenChargeT("No matching events")}
          </p>

          <p className="mt-2 text-sm text-muted">
            {events.length === 0
              ? greenChargeT("No valid timeline events were returned.")
              : greenChargeT("Choose another filter to view journey events.")}
          </p>

          {events.length > 0 && (
            <button
              type="button"
              className="app-button mt-4"
              onClick={() =>
                setFilter('all')
              }
            ><GreenChargeTranslatedText text={"Show all events"} fallback={"Show all events"} /></button>
          )}
        </div>
      )}

      {/* CHRONOLOGICAL TIMELINE */}

      {visibleEvents.length > 0 && (
        <ol className="min-w-0 space-y-0">
          {visibleEvents.map(
            (event, index) => (
              <li
                key={event.id}
                className="relative flex min-w-0 gap-3"
              >
                <div
                  className="relative flex w-4 shrink-0 justify-center"
                  aria-hidden="true"
                >
                  {index <
                    visibleEvents.length - 1 && (
                      <div className="absolute bottom-0 top-5 w-px bg-line" />
                    )}

                  <div className="relative z-10 mt-5 h-3 w-3 rounded-full border-2 border-primary bg-surface" />
                </div>

                <div
                  className={[
                    'min-w-0 flex-1',

                    index <
                      visibleEvents.length - 1
                        ? 'pb-4'
                        : '',
                  ].join(' ')}
                >
                  <TimelineEventCard
                    event={event}
                    reservePercentage={
                      plan.vehicle
                        .minimumSocPercentage
                    }
                    expanded={
                      isExpanded(event)
                    }
                    selected={
                      selectedChargerId !== null &&
                      selectedChargerId ===
                        event.chargerId
                    }
                    singleColumn={singleColumn}
                    onToggle={() =>
                      toggleEvent(event)
                    }
                    onSelectCharger={
                      onSelectCharger
                    }
                    onShowMap={onShowMap}
                  />
                </div>
              </li>
            ),
          )}
        </ol>
      )}

      {/* GENERAL INFORMATION */}

      <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
        <Info
          size={17}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"All times are displayed in UK local time. The schedule is estimated using road routing, vehicle battery simulation and available electricity generation forecasts. Actual traffic and charging conditions may affect your arrival time."} fallback={"All times are displayed in UK local time. The schedule is estimated using road routing, vehicle battery simulation and available electricity generation forecasts. Actual traffic and charging conditions may affect your arrival time."} /></p>
      </div>
    </section>
  );
}

export default JourneyTimeline;
