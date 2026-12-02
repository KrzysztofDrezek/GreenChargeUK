import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useId,
  useState,
} from 'react';

import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  CalendarClock,
  Clock,
  Flag,
  Info,
  MapPin,
  Plus,
  Route,
  RotateCcw,
  Trash2,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import LocationSearch from '../common/LocationSearch';

import LocationPickerDialog from '../common/LocationPickerDialog';

import {
  JOURNEY_LIMITS,
} from '../../types/journey.types';

import type {
  JourneyWaypointInput,
  JourneyValidationIssue,
} from '../../types/journey.types';

import type {
  SelectedLocation,
} from '../../types/geocoding.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface JourneyLocationConfigurationProps {
  origin: SelectedLocation | null;

  destination: SelectedLocation | null;

  waypoints: readonly JourneyWaypointInput[];

  departureAt: string;

  onOriginChange: (
    location: SelectedLocation | null,
  ) => void;

  onDestinationChange: (
    location: SelectedLocation | null,
  ) => void;

  onSwapLocations: () => void;

  onDepartureChange: (
    departureAt: string,
  ) => void;

  onResetDeparture: () => void;

  onAddWaypoint: () => void;

  onRemoveWaypoint: (
    waypointId: string,
  ) => void;

  onWaypointLocationChange: (
    waypointId: string,

    location: SelectedLocation | null,
  ) => void;

  onWaypointDurationChange: (
    waypointId: string,

    durationMinutes: number,
  ) => void;

  onMoveWaypoint: (
    waypointId: string,

    direction: 'up' | 'down',
  ) => void;

  validationIssues?: readonly JourneyValidationIssue[];

  disabled?: boolean;

  compact?: boolean;
}

// ============================================
// INTERNAL TYPES
// ============================================

type LocationPickerTarget =
  | {
      type: 'origin';
    }
  | {
      type: 'destination';
    }
  | {
      type: 'waypoint';

      waypointId: string;
    };

const ALLOWED_COUNTRIES = ['GB'] as const;

const JOURNEY_TIMEZONE = 'Europe/London';

const HOUR_MS = 60 * 60 * 1000;

// ============================================
// DATE AND TIME UTILITIES
// ============================================

function toLondonDateTimeInput(
  value: string,
): string {
  const timestamp = Date.parse(value);

  if (!Number.isFinite(timestamp)) {
    return '';
  }

  const formatter =
    new Intl.DateTimeFormat('en-GB', {
      timeZone: JOURNEY_TIMEZONE,

      year: 'numeric',

      month: '2-digit',

      day: '2-digit',

      hour: '2-digit',

      minute: '2-digit',

      hourCycle: 'h23',
    });

  const parts = formatter.formatToParts(
    new Date(timestamp),
  );

  const getPart = (
    type: Intl.DateTimeFormatPartTypes,
  ): string =>
    parts.find(
      (part) => part.type === type,
    )?.value ?? '';

  return (
    `${getPart('year')}-` +
    `${getPart('month')}-` +
    `${getPart('day')}T` +
    `${getPart('hour')}:` +
    `${getPart('minute')}`
  );
}

function fromLondonDateTimeInput(
  value: string,

  previousValue = '',
): string | null {
  if (!value) {
    return '';
  }

  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(
      value,
    )
  ) {
    return null;
  }

  const baseTimestamp =
    Date.parse(`${value}:00Z`);

  if (!Number.isFinite(baseTimestamp)) {
    return null;
  }

  // London uses UTC during winter
  // and UTC+1 during British Summer Time.

  const candidates = [
    baseTimestamp,

    baseTimestamp - HOUR_MS,
  ]
    .map(
      (timestamp) =>
        new Date(timestamp).toISOString(),
    )
    .filter(
      (candidate) =>
        toLondonDateTimeInput(candidate) === value,
    );

  if (candidates.length === 0) {
    return null;
  }

  // Preserve the previously selected instant
  // during the repeated autumn clock-change hour.

  const previousTimestamp =
    Date.parse(previousValue);

  const matchingPrevious =
    candidates.find(
      (candidate) =>
        Date.parse(candidate) === previousTimestamp,
    );

  if (matchingPrevious) {
    return matchingPrevious;
  }

  // Prefer the earliest valid future instant
  // if the local time occurs twice.

  const sorted = candidates.sort(
    (first, second) =>
      Date.parse(first) - Date.parse(second),
  );

  return (
    sorted.find(
      (candidate) =>
        Date.parse(candidate) >= Date.now(),
    ) ??
    sorted[0] ??
    null
  );
}

function formatDeparture(
  departureAt: string,

  locale: string,
): string {
  const timestamp =
    Date.parse(departureAt);

  if (!Number.isFinite(timestamp)) {
    return 'Not selected';
  }

  return new Intl.DateTimeFormat(locale, {
    timeZone: JOURNEY_TIMEZONE,

    weekday: 'short',

    day: 'numeric',

    month: 'short',

    year: 'numeric',

    hour: '2-digit',

    minute: '2-digit',

    timeZoneName: 'short',
  }).format(
    new Date(timestamp),
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function JourneyLocationConfiguration({
  origin,
  destination,
  waypoints,
  departureAt,
  onOriginChange,
  onDestinationChange,
  onSwapLocations,
  onDepartureChange,
  onResetDeparture,
  onAddWaypoint,
  onRemoveWaypoint,
  onWaypointLocationChange,
  onWaypointDurationChange,
  onMoveWaypoint,
  validationIssues = [],
  disabled = false,
  compact = false,
}: JourneyLocationConfigurationProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const [referenceTime] = useState(
  () => Date.now(),
);

  const departureId = useId();

  const departureHelpId =
    `${departureId}-help`;

  const departureErrorId =
    `${departureId}-error`;

  const {
    settings,
  } = useSettings();

  const [
    pickerTarget,
    setPickerTarget,
  ] = useState<LocationPickerTarget | null>(
    null,
  );

  const [
    localDepartureError,
    setLocalDepartureError,
  ] = useState<string | null>(
    null,
  );

  const [
    departureDraft,
    setDepartureDraft,
  ] = useState<string | null>(
    null,
  );

  const [quickDeparture, setQuickDeparture] = useState<{
    minutes: number;
    departureAt: string;
  } | null>(null);

  const activeQuickDeparture =
    quickDeparture?.departureAt === departureAt
      ? quickDeparture.minutes
      : null;

  const locale =
    settings.language === 'pl'
      ? 'pl-PL'
      : settings.language === 'de'
        ? 'de-DE'
        : settings.language === 'fr'
          ? 'fr-FR'
          : settings.language === 'es'
            ? 'es-ES'
            : 'en-GB';

  const singleColumn =
    compact ||
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const canAddWaypoint =
    waypoints.length <
    JOURNEY_LIMITS.maximumWaypoints;

  // ==========================================
  // VALIDATION HELPERS
  // ==========================================

  const getError = (
    field: string,
  ): string | undefined =>
    validationIssues.find(
      (issue) =>
        issue.field === field ||
        issue.field.startsWith(`${field}.`),
    )?.message;

  const originError =
    getError('origin');

  const destinationError =
    getError('destination');

  const locationsError =
    getError('locations');

  const departureError =
    localDepartureError ??
    getError('departureAt');

  // ==========================================
  // LOCATION PICKER
  // ==========================================

  const pickerLocation =
    pickerTarget?.type === 'origin'
      ? origin
      : pickerTarget?.type === 'destination'
        ? destination
        : pickerTarget?.type === 'waypoint'
          ? waypoints.find(
              (waypoint) =>
                waypoint.id ===
                  pickerTarget.waypointId,
            )?.location ?? null
          : null;

  const handleMapSelection = (
    location: SelectedLocation,
  ): void => {
    if (!pickerTarget || disabled) {
      return;
    }

    switch (pickerTarget.type) {
      case 'origin':
        onOriginChange(location);

        break;

      case 'destination':
        onDestinationChange(location);

        break;

      case 'waypoint':
        onWaypointLocationChange(
          pickerTarget.waypointId,

          location,
        );

        break;
    }

    setPickerTarget(null);
  };

  // ==========================================
  // DEPARTURE CONFIGURATION
  // ==========================================

  const handleDepartureChange = (
    value: string,
  ): void => {
    setQuickDeparture(null);

    const converted =
      fromLondonDateTimeInput(
        value,

        departureAt,
      );

    if (converted === null) {
      setDepartureDraft(value);

      setLocalDepartureError(
        'This local time is not valid in the UK timezone. Please select another time.',
      );

      onDepartureChange('');

      return;
    }

    setDepartureDraft(null);

    setLocalDepartureError(null);

    onDepartureChange(converted);
  };

  const handleResetDeparture = (): void => {
    setQuickDeparture(null);

    setDepartureDraft(null);

    setLocalDepartureError(null);

    onResetDeparture();
  };

  const minimumDeparture =
  toLondonDateTimeInput(
    new Date(referenceTime).toISOString(),
  );

const maximumDeparture =
  toLondonDateTimeInput(
    new Date(
      referenceTime +
      JOURNEY_LIMITS.maximumDepartureDaysAhead *
        24 *
        HOUR_MS,
    ).toISOString(),
  );

  // ==========================================
  // JOURNEY COMPLETION STATUS
  // ==========================================

  const totalLocations =
    waypoints.length + 2;

  const confirmedLocations =
    Number(origin !== null) +
    Number(destination !== null) +
    waypoints.filter(
      (waypoint) =>
        waypoint.location !== null,
    ).length;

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
            <Route
              size={24}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-lg font-semibold"
            ><GreenChargeTranslatedText text={"Journey locations"} fallback={"Journey locations"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Choose your starting point, destination and any intermediate stops along the way."} fallback={"Choose your starting point, destination and any intermediate stops along the way."} /></p>
          </div>
        </div>

        <span
          className="rounded-lg bg-surface-secondary px-3 py-2 text-sm font-medium"
          aria-live="polite"
        >
          {confirmedLocations}/{totalLocations}
          {' '}<GreenChargeTranslatedText text={"confirmed"} fallback={"confirmed"} /></span>
      </div>

      {/* STARTING LOCATION */}

      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary bg-primary/10 text-brand">
            <MapPin
              size={19}
              aria-hidden="true"
            />
          </span>

          <h3 className="font-semibold"><GreenChargeTranslatedText text={"Starting point"} fallback={"Starting point"} /></h3>
        </div>

        <LocationSearch
          label={greenChargeT("Departure location")}
          value={origin}
          onChange={onOriginChange}
          defaultCountry="GB"
          allowedCountries={[
            ...ALLOWED_COUNTRIES,
          ]}
          allowCountrySelection={false}
          allowGeolocation={true}
          onPickOnMap={() =>
            setPickerTarget({
              type: 'origin',
            })
          }
          disabled={disabled}
          required={true}
          compact={compact}
        />

        {originError && (
          <p
            role="alert"
            className="text-sm text-danger"
          >
            {originError}
          </p>
        )}
      </div>

      {/* INTERMEDIATE WAYPOINTS */}

      {waypoints.length > 0 && (
        <div className="min-w-0 space-y-3">
          {waypoints.map(
            (waypoint, index) => {
              const waypointError =
                getError(
                  `waypoints.${index}`,
                );

              const durationError =
                getError(
                  `waypoints.${index}.stopDurationMinutes`,
                );

              const durationId =
                `${headingId}-${waypoint.id}-duration`;

              return (
                <div
                  key={waypoint.id}
                  className="min-w-0 space-y-4 rounded-xl border border-line bg-surface-secondary p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface font-semibold tabular-nums"
                        aria-hidden="true"
                      >
                        {index + 1}
                      </span>

                      <h3 className="font-semibold"><GreenChargeTranslatedText text={"Stop"} fallback={"Stop "} />{index + 1}
                      </h3>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="app-icon-button"
                        aria-label={
                          greenChargeT("Move stop {{value0}} up", { value0: String(index + 1) })
                        }
                        title={greenChargeT("Move stop up")}
                        disabled={
                          disabled ||
                          index === 0
                        }
                        onClick={() =>
                          onMoveWaypoint(
                            waypoint.id,

                            'up',
                          )
                        }
                      >
                        <ArrowUp
                          size={18}
                          aria-hidden="true"
                        />
                      </button>

                      <button
                        type="button"
                        className="app-icon-button"
                        aria-label={
                          greenChargeT("Move stop {{value0}} down", { value0: String(index + 1) })
                        }
                        title={greenChargeT("Move stop down")}
                        disabled={
                          disabled ||
                          index === waypoints.length - 1
                        }
                        onClick={() =>
                          onMoveWaypoint(
                            waypoint.id,

                            'down',
                          )
                        }
                      >
                        <ArrowDown
                          size={18}
                          aria-hidden="true"
                        />
                      </button>

                      <button
                        type="button"
                        className="app-icon-button text-danger"
                        aria-label={
                          greenChargeT("Remove stop {{value0}}", { value0: String(index + 1) })
                        }
                        title={greenChargeT("Remove stop")}
                        disabled={disabled}
                        onClick={() =>
                          onRemoveWaypoint(
                            waypoint.id,
                          )
                        }
                      >
                        <Trash2
                          size={18}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  <LocationSearch
                    label={
                      greenChargeT("Intermediate location {{value0}}", { value0: String(index + 1) })
                    }
                    value={waypoint.location}
                    onChange={(location: SelectedLocation | null) =>
                      onWaypointLocationChange(
                        waypoint.id,

                        location,
                      )
                    }
                    defaultCountry="GB"
                    allowedCountries={[
                      ...ALLOWED_COUNTRIES,
                    ]}
                    allowCountrySelection={false}
                    allowGeolocation={true}
                    onPickOnMap={() =>
                      setPickerTarget({
                        type: 'waypoint',

                        waypointId: waypoint.id,
                      })
                    }
                    disabled={disabled}
                    required={true}
                    compact={compact}
                  />

                  {waypointError &&
                    waypointError !== durationError && (
                      <p
                        role="alert"
                        className="text-sm text-danger"
                      >
                        {waypointError}
                      </p>
                    )}

                  <div className="space-y-2">
                    <label
                      htmlFor={durationId}
                      className="flex items-center gap-2 text-sm font-medium"
                    >
                      <Clock
                        size={17}
                        aria-hidden="true"
                      /><GreenChargeTranslatedText text={"Planned stop duration"} fallback={"Planned stop duration"} /></label>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id={durationId}
                        type="number"
                        inputMode="numeric"
                        className="app-input min-w-0 flex-1"
                        min={0}
                        max={
                          JOURNEY_LIMITS.maximumWaypointDurationMinutes
                        }
                        step={1}
                        value={
                          Number.isFinite(
                            waypoint.stopDurationMinutes,
                          )
                            ? waypoint.stopDurationMinutes
                            : ''
                        }
                        disabled={disabled}
                        aria-invalid={
                          Boolean(durationError)
                        }
                        aria-describedby={
                          durationError
                            ? `${durationId}-error`
                            : `${durationId}-help`
                        }
                        onChange={(event) =>
                          onWaypointDurationChange(
                            waypoint.id,

                            event.currentTarget.valueAsNumber,
                          )
                        }
                      />

                      <span className="text-sm text-muted"><GreenChargeTranslatedText text={"minutes"} fallback={"minutes"} /></span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[
                        0,
                        15,
                        30,
                        60,
                        120,
                      ].map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          className={[
                            'app-button min-h-11',

                            waypoint.stopDurationMinutes === minutes
                              ? 'border-primary bg-primary/10 text-brand'
                              : '',
                          ].join(' ')}
                          aria-pressed={
                            waypoint.stopDurationMinutes === minutes
                          }
                          disabled={disabled}
                          onClick={() =>
                            onWaypointDurationChange(
                              waypoint.id,

                              minutes,
                            )
                          }
                        >
                          {minutes} min
                        </button>
                      ))}
                    </div>

                    <p
                      id={`${durationId}-help`}
                      className="text-xs text-muted"
                    ><GreenChargeTranslatedText text={"Optional time spent at this location, excluding automatic charging stops."} fallback={"Optional time spent at this location, excluding automatic charging stops."} /></p>

                    {durationError && (
                      <p
                        id={`${durationId}-error`}
                        className="text-sm text-danger"
                      >
                        {durationError}
                      </p>
                    )}
                  </div>
                </div>
              );
            },
          )}
        </div>
      )}

      {/* ADD WAYPOINT */}

      <button
        type="button"
        className="app-button min-h-11 w-full justify-center border-dashed"
        disabled={
          disabled ||
          !canAddWaypoint
        }
        onClick={onAddWaypoint}
      >
        <Plus
          size={19}
          aria-hidden="true"
        /><GreenChargeTranslatedText text={"Add intermediate stop"} fallback={"Add intermediate stop"} /><span className="text-xs text-muted">
          ({waypoints.length}/
          {JOURNEY_LIMITS.maximumWaypoints})
        </span>
      </button>

      {!canAddWaypoint && (
        <p className="text-sm text-muted"><GreenChargeTranslatedText text={"The maximum number of intermediate stops has been reached."} fallback={"The maximum number of intermediate stops has been reached."} /></p>
      )}

      {/* DESTINATION */}

      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary bg-primary/10 text-brand">
            <Flag
              size={19}
              aria-hidden="true"
            />
          </span>

          <h3 className="font-semibold"><GreenChargeTranslatedText text={"Destination"} fallback={"Destination"} /></h3>
        </div>

        <LocationSearch
          label={greenChargeT("Destination location")}
          value={destination}
          onChange={onDestinationChange}
          defaultCountry="GB"
          allowedCountries={[
            ...ALLOWED_COUNTRIES,
          ]}
          allowCountrySelection={false}
          allowGeolocation={true}
          onPickOnMap={() =>
            setPickerTarget({
              type: 'destination',
            })
          }
          disabled={disabled}
          required={true}
          compact={compact}
        />

        {destinationError && (
          <p
            role="alert"
            className="text-sm text-danger"
          >
            {destinationError}
          </p>
        )}
      </div>

      {/* SWAP ORIGIN AND DESTINATION */}

      <button
        type="button"
        className="app-button min-h-11 w-full justify-center"
        disabled={
          disabled ||
          (
            origin === null &&
            destination === null
          )
        }
        onClick={onSwapLocations}
      >
        <ArrowDownUp
          size={18}
          aria-hidden="true"
        /><GreenChargeTranslatedText text={"Swap starting point and destination"} fallback={"Swap starting point and destination"} /></button>

      {waypoints.length > 0 && (
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Swapping the starting point and destination does not change the order of intermediate stops. Use the arrow buttons to reorder them if necessary."} fallback={"Swapping the starting point and destination does not change the order of intermediate stops. Use the arrow buttons to reorder them if necessary."} /></p>
      )}

      {locationsError && (
        <div className="status-message status-warning">
          <Info
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p
            role="alert"
            className="text-sm"
          >
            {locationsError}
          </p>
        </div>
      )}

      {/* DEPARTURE DATE AND TIME */}

      <div className="min-w-0 space-y-4 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarClock
              size={21}
              className="shrink-0 text-brand"
              aria-hidden="true"
            />

            <h3 className="font-semibold"><GreenChargeTranslatedText text={"Departure date and time"} fallback={"Departure date and time"} /></h3>
          </div>

          <button
            type="button"
            className="app-button min-h-11"
            disabled={disabled}
            onClick={handleResetDeparture}
          >
            <RotateCcw
              size={16}
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Reset"} fallback={"Reset"} /></button>
        </div>

        <div
          className={
            singleColumn
              ? 'grid grid-cols-1 gap-3'
              : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
          }
        >
          <div className="min-w-0 space-y-2">
            <label
              htmlFor={departureId}
              className="block text-sm font-medium"
            ><GreenChargeTranslatedText text={"Planned departure"} fallback={"Planned departure"} /></label>

            <input
              id={departureId}
              type="datetime-local"
              className="app-input w-full min-w-0"
              value={
                departureDraft ??
                toLondonDateTimeInput(
                  departureAt,
                )
              }
              min={minimumDeparture}
              max={maximumDeparture}
              step={60}
              disabled={disabled}
              required={true}
              aria-invalid={
                Boolean(departureError)
              }
              aria-describedby={
                departureError
                  ? `${departureHelpId} ${departureErrorId}`
                  : departureHelpId
              }
              onChange={(event) =>
                handleDepartureChange(
                  event.currentTarget.value,
                )
              }
            />

            <p
              id={departureHelpId}
              className="text-xs text-muted"
            ><GreenChargeTranslatedText text={"UK local time (GMT/BST)."} fallback={"UK local time (GMT/BST)."} /></p>
          </div>

          <div className="rounded-lg bg-surface-secondary p-3">
            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Selected departure"} fallback={"Selected departure"} /></p>

            <p className="mt-1 font-semibold wrap-break-word">
              {formatDeparture(
                departureAt,

                locale,
              )}
            </p>

            <p className="mt-1 text-xs text-muted">
              Europe/London
            </p>
          </div>
        </div>

        {departureError && (
          <p
            id={departureErrorId}
            role="alert"
            className="text-sm text-danger"
          >
            {departureError}
          </p>
        )}

        {/* QUICK DEPARTURE OPTIONS */}

        <div className="space-y-2">
          <p className="text-sm font-medium"><GreenChargeTranslatedText text={"Quick departure options"} fallback={"Quick departure options"} /></p>

          <div className="flex flex-wrap gap-2">
            {[
              {
                label: 'In 15 minutes',

                minutes: 15,
              },
              {
                label: 'In 30 minutes',

                minutes: 30,
              },
              {
                label: 'In 1 hour',

                minutes: 60,
              },
              {
                label: 'In 2 hours',

                minutes: 120,
              },
              {
                label: 'In 24 hours',

                minutes: 1440,
              },
            ].map((option) => (
              <button
                key={option.minutes}
                type="button"
                className={
                  activeQuickDeparture === option.minutes
                    ? 'app-button-primary min-h-11'
                    : 'app-button min-h-11'
                }
                aria-pressed={activeQuickDeparture === option.minutes}
                disabled={disabled}
                onClick={() => {
                  const timestamp =
                    Math.ceil(
                      (
                        Date.now() +
                        option.minutes * 60_000
                      ) / 60_000,
                    ) * 60_000;

                  setDepartureDraft(null);

                  setLocalDepartureError(null);

                  const selectedDeparture =
                    new Date(timestamp).toISOString();

                  setQuickDeparture({
                    minutes: option.minutes,
                    departureAt: selectedDeparture,
                  });

                  onDepartureChange(selectedDeparture);
                }}
              >
                {greenChargeT(option.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="status-message status-info">
          <Info
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"Journeys can be planned up to"} fallback={"Journeys can be planned up to"} />{' '}
            {
              JOURNEY_LIMITS.maximumDepartureDaysAhead
            }
            {' '}<GreenChargeTranslatedText text={"days in advance. Clean energy forecasts are only available for a limited period, so future journeys may not include complete energy information."} fallback={"days in advance. Clean energy forecasts are only available for a limited period, so future journeys may not include complete energy information."} /></p>
        </div>
      </div>

      {/* PRIVACY AND ROUTING INFORMATION */}

      <div className="flex items-start gap-2 text-xs text-muted">
        <Info
          size={16}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"Selected coordinates are sent to routing providers to calculate your journey. Routes use road-network estimates and do not include live traffic conditions."} fallback={"Selected coordinates are sent to routing providers to calculate your journey. Routes use road-network estimates and do not include live traffic conditions."} /></p>
      </div>

      {/* MAP LOCATION PICKER */}

      <LocationPickerDialog
        isOpen={
          pickerTarget !== null &&
          !disabled
        }
        onClose={() =>
          setPickerTarget(null)
        }
        onSelect={handleMapSelection}
        value={pickerLocation}
        countryCode="GB"
        title={
          pickerTarget?.type === 'origin'
            ? greenChargeT("Select starting point")
            : pickerTarget?.type === 'destination'
              ? greenChargeT("Select destination")
              : greenChargeT("Select intermediate stop")
        }
        disabled={disabled}
      />
    </section>
  );
}

export default JourneyLocationConfiguration;
