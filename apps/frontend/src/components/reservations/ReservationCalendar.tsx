import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useId } from 'react';

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  LoaderCircle,
  AlertTriangle,
  Info,
  Check,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  addCalendarDays,
  buildReservationCalendarDay,
  getLondonDate,
  getReservationEnd,
  hasReservationConflict,
  isAvailabilityCovered,
} from '../../utils/reservation.utils';

import type {
  ReservationAvailabilityResponse,
  ReservationCalendarSlotStatus,
  ReservationDuration,
} from '../../types/reservation.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface ReservationCalendarProps {
  chargerId: string | null;
  date: string;
  startsAt: string;
  durationHours: ReservationDuration;
  availability: ReservationAvailabilityResponse | null;
  isLoading?: boolean;
  error?: string | null;
  disabled?: boolean;
  compact?: boolean;
  now: number;
  onDateChange: (date: string) => void;
  onSelectStart: (startsAt: string) => void;
  onRefresh: () => void;
}

// ============================================
// CALENDAR CONFIGURATION
// ============================================

const STATUS_LABELS:
  Record<ReservationCalendarSlotStatus, string> = {
    available: 'Available',
    reserved: 'Reserved',
    past: 'Past',
    selected: 'Selected',
    unknown: 'Unknown',
  };

const STATUS_STYLES:
  Record<ReservationCalendarSlotStatus, string> = {
    available: 'border-success/40 bg-success/10 text-success',
    reserved: 'border-danger/40 bg-danger/10 text-danger',
    past: 'border-line bg-surface-secondary text-muted',
    selected: 'border-primary bg-primary/15 text-brand',
    unknown: 'border-warning/40 bg-warning/10 text-warning',
  };

const LEGEND_STATUSES: ReservationCalendarSlotStatus[] = [
  'available',
  'reserved',
  'selected',
  'past',
  'unknown',
];

function formatSlotTime(
  value: string,
  locale: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  }).format(new Date(value));
}

function formatCalendarDate(
  date: string,
  locale: string,
): string {
  const timestamp = Date.parse(`${date}T12:00:00Z`);

  if (!Number.isFinite(timestamp)) {
    return 'Select a date';
  }

  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/London',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestamp));
}

// ============================================
// MAIN COMPONENT
// ============================================

export function ReservationCalendar({
  chargerId,
  date,
  startsAt,
  durationHours,
  availability,
  isLoading = false,
  error = null,
  disabled = false,
  compact = false,
  now,
  onDateChange,
  onSelectStart,
  onRefresh,
}: ReservationCalendarProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();
  const dateInputId = useId();

  const { settings } = useSettings();

  const locale = {
    en: 'en-GB',
    pl: 'pl-PL',
    de: 'de-DE',
    fr: 'fr-FR',
    es: 'es-ES',
  }[settings.language];

  const today = getLondonDate(
    new Date(now).toISOString(),
  );

  const singleColumn =
    compact ||
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  const effectiveAvailability =
    isLoading || error
      ? null
      : availability;

  const selectedEndsAt =
    getReservationEnd(startsAt, durationHours);

  const calendar = chargerId
    ? buildReservationCalendarDay({
        date,
        chargerId,
        availability: effectiveAvailability,
        selectedStartsAt: startsAt,
        selectedEndsAt: selectedEndsAt ?? undefined,
        now,
      })
    : null;

  function changeDate(days: number): void {
    const nextDate = addCalendarDays(date, days);

    if (nextDate && nextDate >= today) {
      onDateChange(nextDate);
    }
  }

  const availableCount =
    calendar?.slots.filter(
      (slot) => slot.status === 'available',
    ).length ?? 0;

  const reservedCount =
    calendar?.slots.filter(
      (slot) => slot.status === 'reserved',
    ).length ?? 0;

  return (
    <section
      className="app-card min-w-0 space-y-5"
      aria-labelledby={headingId}
      aria-busy={isLoading}
    >
      {/* HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <CalendarDays size={24} aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <h2 id={headingId} className="text-lg font-semibold"><GreenChargeTranslatedText text={"Reservation calendar"} fallback={"Reservation calendar"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Select a start time and check availability for your entire charging session."} fallback={"Select a start time and check availability for your entire charging session."} /></p>
          </div>
        </div>

        <button
          type="button"
          className="app-button min-h-11"
          disabled={disabled || isLoading || !chargerId}
          onClick={onRefresh}
        >
          <RefreshCw size={17} aria-hidden="true" /><GreenChargeTranslatedText text={"Refresh availability"} fallback={"Refresh availability"} /></button>
      </div>

      {/* DATE CONTROLS */}

      <div className="space-y-3 rounded-xl border border-line p-4">
        <label
          htmlFor={dateInputId}
          className="block text-sm font-medium"
        ><GreenChargeTranslatedText text={"Reservation date"} fallback={"Reservation date"} /></label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="app-icon-button"
            aria-label={greenChargeT("Previous day")}
            disabled={disabled || date <= today}
            onClick={() => changeDate(-1)}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>

          <input
            id={dateInputId}
            type="date"
            className="app-input min-w-0 flex-1"
            min={today}
            value={date}
            disabled={disabled}
            onChange={(event) => {
              const value = event.currentTarget.value;

              if (value && value >= today) {
                onDateChange(value);
              }
            }}
          />

          <button
            type="button"
            className="app-icon-button"
            aria-label={greenChargeT("Next day")}
            disabled={disabled}
            onClick={() => changeDate(1)}
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Today', offset: 0 },
            { label: 'Tomorrow', offset: 1 },
            { label: 'In 3 days', offset: 3 },
            { label: 'In 7 days', offset: 7 },
          ].map((option) => {
            const targetDate = addCalendarDays(
              today,
              option.offset,
            );

            const selected = targetDate === date;

            return (
              <button
                key={option.offset}
                type="button"
                className={
                  selected
                    ? 'app-button-primary min-h-11'
                    : 'app-button min-h-11'
                }
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => onDateChange(targetDate)}
              >
                {greenChargeT(option.label)}
              </button>
            );
          })}
        </div>

        <p className="text-sm font-semibold">
          {formatCalendarDate(date, locale)}
        </p>

        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"All times use the UK timezone (GMT/BST)."} fallback={"All times use the UK timezone (GMT/BST)."} /></p>
      </div>

      {/* STATION REQUIRED */}

      {!chargerId && (
        <div className="status-message status-info">
          <Info size={18} aria-hidden="true" />

          <p className="text-sm"><GreenChargeTranslatedText text={"Select a charging station to view its reservation calendar."} fallback={"Select a charging station to view its reservation calendar."} /></p>
        </div>
      )}

      {/* LOADING AND ERROR */}

      {chargerId && isLoading && (
        <div
          className="flex items-center justify-center gap-3 rounded-xl border border-line p-6"
          role="status"
        >
          <LoaderCircle
            size={24}
            className="animate-spin text-brand motion-reduce:animate-none"
            aria-hidden="true"
          />

          <span className="text-sm"><GreenChargeTranslatedText text={"Checking reservation availability…"} fallback={"Checking reservation availability…"} /></span>
        </div>
      )}

      {chargerId && error && !isLoading && (
        <div role="alert" className="status-message status-danger">
          <AlertTriangle
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-sm">{error}</p>

            <button
              type="button"
              className="app-button"
              disabled={disabled}
              onClick={onRefresh}
            ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          </div>
        </div>
      )}

      {/* AVAILABILITY SUMMARY */}

      {calendar && !isLoading && !error && (
        <div className="space-y-3">
          <div
            className={
              singleColumn
                ? 'grid grid-cols-1 gap-3'
                : 'grid grid-cols-2 gap-3'
            }
          >
            <div className="rounded-xl border border-line bg-surface-secondary p-3">
              <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Free future intervals"} fallback={"Free future intervals"} /></p>

              <p className="mt-1 text-2xl font-bold text-success">
                {calendar.availabilityKnown
                  ? availableCount
                  : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-secondary p-3">
              <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Reserved future intervals"} fallback={"Reserved future intervals"} /></p>

              <p className="mt-1 text-2xl font-bold text-danger">
                {calendar.availabilityKnown
                  ? reservedCount
                  : '—'}
              </p>
            </div>
          </div>

          {!calendar.availabilityKnown && (
            <div className="status-message status-warning">
              <Info size={18} aria-hidden="true" />

              <p className="text-sm"><GreenChargeTranslatedText text={"Availability has not been verified for the entire displayed day."} fallback={"Availability has not been verified for the entire displayed day."} /></p>
            </div>
          )}
        </div>
      )}

      {/* CALENDAR LEGEND */}

      {calendar && (
        <div
          className="flex flex-wrap gap-x-4 gap-y-2"
          aria-label={greenChargeT("Calendar legend")}
        >
          {LEGEND_STATUSES.map((status) => (
            <span
              key={status}
              className="inline-flex items-center gap-2 text-xs"
            >
              <span
                className={[
                  'h-4 w-4 rounded border',
                  STATUS_STYLES[status],
                ].join(' ')}
                aria-hidden="true"
              />

              {STATUS_LABELS[status]}
            </span>
          ))}
        </div>
      )}

      {/* TIME SLOTS */}

      {calendar && !isLoading && !error && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Select your start time"} fallback={"Select your start time"} /></h3>

            <span className="text-xs text-muted"><GreenChargeTranslatedText text={"Session duration:"} fallback={"Session duration: "} />{durationHours} h
            </span>
          </div>

          <div
            role="group"
            aria-label={greenChargeT("Reservation start times")}
            className={
              singleColumn
                ? 'grid grid-cols-1 gap-2'
                : 'grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4'
            }
          >
            {calendar.slots.map((slot) => {
              const proposedEnd = getReservationEnd(
                slot.startsAt,
                durationHours,
              );

              const fullPeriodAvailable =
                chargerId !== null &&
                proposedEnd !== null &&
                isAvailabilityCovered(
                  effectiveAvailability,
                  chargerId,
                  slot.startsAt,
                  proposedEnd,
                ) &&
                !hasReservationConflict(
                  effectiveAvailability,
                  chargerId,
                  slot.startsAt,
                  proposedEnd,
                );

              const freeInterval =
                slot.status === 'available' ||
                slot.status === 'selected';

              const selectable =
                freeInterval &&
                fullPeriodAvailable &&
                !disabled;

              const isStart =
                Date.parse(slot.startsAt) ===
                Date.parse(startsAt);

              const statusLabel = isStart && freeInterval
                ? 'Selected start'
                : freeInterval && !fullPeriodAvailable
                  ? 'Session unavailable'
                  : STATUS_LABELS[slot.status];

              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={!selectable}
                  aria-pressed={isStart}
                  aria-label={
                    `${formatSlotTime(slot.startsAt, locale)}, ` +
                    statusLabel
                  }
                  className={[
                    'flex min-h-14 min-w-0 flex-col',
                    'items-center justify-center gap-1',
                    'rounded-lg border px-2 py-2 text-center',
                    'disabled:cursor-not-allowed',
                    STATUS_STYLES[slot.status],
                    isStart ? 'ring-2 ring-primary' : '',
                    freeInterval && !fullPeriodAvailable
                      ? 'opacity-60'
                      : '',
                  ].join(' ')}
                  onClick={() => onSelectStart(slot.startsAt)}
                >
                  <span className="flex items-center justify-center gap-1 font-semibold tabular-nums">
                    {isStart && freeInterval && (
                      <Check size={15} aria-hidden="true" />
                    )}

                    {formatSlotTime(slot.startsAt, locale)}
                  </span>

                  <span className="text-xs">
                    {statusLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {calendar.slots.length !== 48 && (
            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"This day contains"} fallback={"This day contains "} />{calendar.slots.length}
              {' '}<GreenChargeTranslatedText text={"half-hour intervals due to the UK clock change."} fallback={"half-hour intervals due to the UK clock change."} /></p>
          )}
        </div>
      )}

      {/* SELECTED PERIOD */}

      {chargerId && selectedEndsAt && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
          <h3 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Selected charging session"} fallback={"Selected charging session"} /></h3>

          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted"><GreenChargeTranslatedText text={"Starts"} fallback={"Starts"} /></dt>

              <dd className="font-semibold">
                {getLondonDate(startsAt)}
                {' · '}
                {formatSlotTime(startsAt, locale)}
              </dd>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted"><GreenChargeTranslatedText text={"Ends"} fallback={"Ends"} /></dt>

              <dd className="font-semibold">
                {getLondonDate(selectedEndsAt)}
                {' · '}
                {formatSlotTime(selectedEndsAt, locale)}
              </dd>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted"><GreenChargeTranslatedText text={"Duration"} fallback={"Duration"} /></dt>

              <dd className="font-semibold">
                {durationHours} h
              </dd>
            </div>
          </dl>
        </div>
      )}

      {/* DEMONSTRATION NOTICE */}

      <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
        <Info
          size={17}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"Calendar availability represents GreenChargeUK demonstration reservations only. It does not reflect live charging point occupancy. Availability is checked again when a reservation is submitted."} fallback={"Calendar availability represents GreenChargeUK demonstration reservations only. It does not reflect live charging point occupancy. Availability is checked again when a reservation is submitted."} /></p>
      </div>
    </section>
  );
}

export default ReservationCalendar;
