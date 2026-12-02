import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useId } from 'react';

import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Info,
  LoaderCircle,
  MapPin,
  ShieldCheck,
  Zap,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  DEMO_RESERVATION_NOTICE,
  RESERVATION_ACCESS_LABELS,
  RESERVATION_DURATIONS,
} from '../../types/reservation.types';

import {
  formatDateTime,
  formatPower,
} from '../../utils/formatters';

import {
  fromLondonDateTimeInput,
  getReservationEnd,
  hasReservationConflict,
  isAvailabilityCovered,
  toLondonDateTimeInput,
} from '../../utils/reservation.utils';

import type {
  ChargerDetails,
} from '../../types/charger.types';

import type {
  DemoReservation,
  ReservationAvailabilityResponse,
  ReservationFormValues,
  ReservationValidationIssue,
} from '../../types/reservation.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface ReservationFormProps {
  values: ReservationFormValues;
  charger: ChargerDetails | null;
  availability: ReservationAvailabilityResponse | null;
  ownerAvailable: boolean;
  now: number;
  chargerLoading?: boolean;
  chargerError?: string | null;
  availabilityLoading?: boolean;
  availabilityError?: string | null;
  validationIssues?: readonly ReservationValidationIssue[];
  isSubmitting?: boolean;
  disabled?: boolean;
  compact?: boolean;
  error?: string | null;
  success?: DemoReservation | null;
  onChange: (changes: Partial<ReservationFormValues>) => void;
  onChooseCharger: () => void;
  onRefreshAvailability: () => void;
  onRetryOwner?: () => void;
  onSubmit: () => void;
  onDismissMessage?: () => void;
}

// ============================================
// MAIN COMPONENT
// ============================================

export function ReservationForm({
  values,
  charger,
  availability,
  ownerAvailable,
  now,
  chargerLoading = false,
  chargerError = null,
  availabilityLoading = false,
  availabilityError = null,
  validationIssues = [],
  isSubmitting = false,
  disabled = false,
  compact = false,
  error = null,
  success = null,
  onChange,
  onChooseCharger,
  onRefreshAvailability,
  onRetryOwner,
  onSubmit,
  onDismissMessage,
}: ReservationFormProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();
  const startId = useId();
  const accessId = useId();
  const durationId = useId();

  const { settings } = useSettings();
  const language = settings.language;

  const locked = disabled || isSubmitting;

  const singleColumn =
    compact ||
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  const confirmedCharger =
    charger && charger.id === values.chargerId
      ? charger
      : null;

  const access = confirmedCharger?.access;

  const requiresConfirmation =
    access?.bookingEligibility === 'confirmation_required';

  const accessUnavailable =
    Boolean(confirmedCharger) &&
    (
      !access ||
      access.category === 'unknown' ||
      access.bookingEligibility === 'unavailable'
    );

  const endsAt = getReservationEnd(
    values.startsAt,
    values.durationHours,
  );

  const effectiveAvailability =
    availabilityLoading || availabilityError
      ? null
      : availability;

  const availabilityCovered =
    Boolean(
      values.chargerId &&
      endsAt &&
      isAvailabilityCovered(
        effectiveAvailability,
        values.chargerId,
        values.startsAt,
        endsAt,
      ),
    );

  const conflict =
    Boolean(
      values.chargerId &&
      endsAt &&
      hasReservationConflict(
        effectiveAvailability,
        values.chargerId,
        values.startsAt,
        endsAt,
      ),
    );

  const validFutureStart =
    Number.isFinite(Date.parse(values.startsAt)) &&
    Date.parse(values.startsAt) > now;

  const canSubmit =
    !success &&
    !locked &&
    !chargerLoading &&
    !chargerError &&
    !availabilityLoading &&
    !availabilityError &&
    ownerAvailable &&
    confirmedCharger !== null &&
    !accessUnavailable &&
    (!requiresConfirmation || values.accessConfirmed) &&
    validFutureStart &&
    endsAt !== null &&
    availabilityCovered &&
    !conflict;

  const maximumPower = Math.max(
    0,
    ...(confirmedCharger?.connectors.map(
      (connector) => connector.powerKw ?? 0,
    ) ?? []),
  );

  const getError = (field: string): string | undefined =>
    validationIssues.find(
      (issue) => issue.field === field,
    )?.message;

  const startError = getError('startsAt');
  const durationError = getError('durationHours');

  return (
    <section
      className="app-card min-w-0 space-y-5"
      aria-labelledby={headingId}
      aria-busy={isSubmitting}
    >
      {/* HEADER */}

      <div className="flex min-w-0 items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-3 text-brand">
          <CalendarCheck size={24} aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <h2 id={headingId} className="text-lg font-semibold"><GreenChargeTranslatedText text={"Create demo reservation"} fallback={"Create demo reservation"} /></h2>

          <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Choose a charging station, start time and session duration."} fallback={"Choose a charging station, start time and session duration."} /></p>
        </div>
      </div>

      {/* DEMO NOTICE */}

      <div className="status-message status-info">
        <Info size={18} className="shrink-0" aria-hidden="true" />

        <p className="text-sm">
          {DEMO_RESERVATION_NOTICE}
        </p>
      </div>

      {/* OWNER STATUS */}

      {!ownerAvailable ? (
        <div role="alert" className="status-message status-warning">
          <AlertTriangle
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sm font-semibold"><GreenChargeTranslatedText text={"Local reservation identity unavailable"} fallback={"Local reservation identity unavailable"} /></p>

            <p className="text-xs"><GreenChargeTranslatedText text={"Enable browser storage to create and manage reservations."} fallback={"Enable browser storage to create and manage reservations."} /></p>

            {onRetryOwner && (
              <button
                type="button"
                className="app-button min-h-11"
                disabled={locked}
                onClick={onRetryOwner}
              ><GreenChargeTranslatedText text={"Retry local storage"} fallback={"Retry local storage"} /></button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2 text-sm">
          <ShieldCheck
            size={20}
            className="shrink-0 text-success"
            aria-hidden="true"
          />

          <div>
            <p className="font-medium"><GreenChargeTranslatedText text={"Local reservation identity ready"} fallback={"Local reservation identity ready"} /></p>

            <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"No registration required. Reservations belong to this browser profile. Clearing browser data may remove access to your reservations."} fallback={"No registration required. Reservations belong to this browser profile. Clearing browser data may remove access to your reservations."} /></p>
          </div>
        </div>
      )}

      <form
        className="min-w-0 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();

          if (canSubmit) {
            onSubmit();
          }
        }}
      >
        {/* CHARGING STATION */}

        <div className="space-y-3 rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <MapPin
                size={19}
                className="text-brand"
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Charging station"} fallback={"Charging station"} /></h3>

            <button
              type="button"
              className="app-button min-h-11"
              disabled={locked}
              onClick={onChooseCharger}
            >
              {confirmedCharger
                ? greenChargeT("Change station")
                : greenChargeT("Choose station")}
            </button>
          </div>

          {chargerLoading && (
            <div role="status" className="flex items-center gap-2 text-sm">
              <LoaderCircle
                size={20}
                className="animate-spin text-brand motion-reduce:animate-none"
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Loading charging station…"} fallback={"Loading charging station…"} /></div>
          )}

          {chargerError && (
            <p role="alert" className="text-sm text-danger">
              {chargerError}
            </p>
          )}

          {!confirmedCharger && !chargerLoading && !chargerError && (
            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Select a charging station before creating a reservation."} fallback={"Select a charging station before creating a reservation."} /></p>
          )}

          {confirmedCharger && (
            <div className="space-y-3 rounded-lg bg-surface-secondary p-3">
              <div className="min-w-0">
                <p className="wrap-break-word font-semibold">
                  {confirmedCharger.name}
                </p>

                <p className="mt-1 text-sm text-muted">
                  {confirmedCharger.operator ?? greenChargeT("Unknown operator")}
                </p>

                <p className="mt-1 wrap-break-word text-xs text-muted">
                  {[
                    confirmedCharger.address,
                    confirmedCharger.city,
                    confirmedCharger.postcode,
                  ].filter(Boolean).join(', ')}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                {maximumPower > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-2">
                    <Zap size={15} aria-hidden="true" />
                    {formatPower(maximumPower, language)}
                  </span>
                )}

                <span className="rounded-lg border border-line bg-surface px-3 py-2">
                  {access
                    ? RESERVATION_ACCESS_LABELS[access.category]
                    : greenChargeT("Access requirements unknown")}
                </span>
              </div>

              <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Reported charging cost:"} fallback={"Reported charging cost:"} />{' '}
                {confirmedCharger.usageCost || greenChargeT("Not provided")}
              </p>
            </div>
          )}

          {getError('chargerId') && (
            <p role="alert" className="text-sm text-danger">
              {getError('chargerId')}
            </p>
          )}
        </div>

        {/* DATE AND TIME */}

        <div className="space-y-3 rounded-xl border border-line p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <Clock
              size={19}
              className="text-brand"
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Charging session"} fallback={"Charging session"} /></h3>

          <div className="space-y-2">
            <label htmlFor={startId} className="block text-sm font-medium"><GreenChargeTranslatedText text={"Reservation start"} fallback={"Reservation start"} /></label>

            <input
              id={startId}
              type="datetime-local"
              className="app-input w-full min-w-0"
              min={toLondonDateTimeInput(
                new Date(now).toISOString(),
              )}
              step={60}
              value={toLondonDateTimeInput(values.startsAt)}
              disabled={locked}
              required
              aria-invalid={Boolean(startError)}
              aria-describedby={`${startId}-help`}
              onChange={(event) => {
                const converted = fromLondonDateTimeInput(
                  event.currentTarget.value,
                  values.startsAt,
                  now,
                );

                onChange({
                  startsAt: converted ?? '',
                });
              }}
            />

            <p id={`${startId}-help`} className="text-xs text-muted"><GreenChargeTranslatedText text={"UK local time (GMT/BST). You can also select a start time using the reservation calendar."} fallback={"UK local time (GMT/BST). You can also select a start time using the reservation calendar."} /></p>

            {startError && (
              <p role="alert" className="text-sm text-danger">
                {startError}
              </p>
            )}
          </div>

          {/* DURATION */}

          <div className="space-y-2">
            <p id={durationId} className="text-sm font-medium"><GreenChargeTranslatedText text={"Charging duration"} fallback={"Charging duration"} /></p>

            <div
              role="group"
              aria-labelledby={durationId}
              className={
                singleColumn
                  ? 'grid grid-cols-2 gap-2'
                  : 'grid grid-cols-3 gap-2 sm:grid-cols-6'
              }
            >
              {RESERVATION_DURATIONS.map((duration) => (
                <button
                  key={duration}
                  type="button"
                  disabled={locked}
                  aria-pressed={values.durationHours === duration}
                  className={[
                    'min-h-11 w-full',
                    values.durationHours === duration
                      ? 'app-button-primary'
                      : 'app-button',
                  ].join(' ')}
                  onClick={() =>
                    onChange({ durationHours: duration })
                  }
                >
                  {duration} h
                </button>
              ))}
            </div>

            {durationError && (
              <p role="alert" className="text-sm text-danger">
                {durationError}
              </p>
            )}

            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Reservations must last between 1 and 6 whole hours."} fallback={"Reservations must last between 1 and 6 whole hours."} /></p>
          </div>

          {/* SESSION SUMMARY */}

          {endsAt && (
            <dl className="space-y-2 rounded-lg bg-surface-secondary p-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-muted"><GreenChargeTranslatedText text={"Start"} fallback={"Start"} /></dt>
                <dd className="font-semibold">
                  {formatDateTime(values.startsAt, language)}
                </dd>
              </div>

              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-muted"><GreenChargeTranslatedText text={"End"} fallback={"End"} /></dt>
                <dd className="font-semibold">
                  {formatDateTime(endsAt, language)}
                </dd>
              </div>

              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-muted"><GreenChargeTranslatedText text={"Duration"} fallback={"Duration"} /></dt>
                <dd className="font-semibold">
                  {values.durationHours} h
                </dd>
              </div>
            </dl>
          )}
        </div>

        {/* ACCESS REQUIREMENTS */}

        {accessUnavailable && (
          <div role="alert" className="status-message status-warning">
            <AlertTriangle size={18} aria-hidden="true" />

            <p className="text-sm"><GreenChargeTranslatedText text={"Reservations are unavailable for this charging station because its access requirements cannot be verified."} fallback={"Reservations are unavailable for this charging station because its access requirements cannot be verified."} /></p>
          </div>
        )}

        {requiresConfirmation && (
          <div className="space-y-3 rounded-xl border border-warning/40 bg-warning/5 p-4">
            <h3 className="font-semibold"><GreenChargeTranslatedText text={"Station access confirmation"} fallback={"Station access confirmation"} /></h3>

            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"This station has additional access requirements. A demonstration reservation does not grant access."} fallback={"This station has additional access requirements. A demonstration reservation does not grant access."} /></p>

            <label
              htmlFor={accessId}
              className="flex min-h-11 cursor-pointer items-start gap-3"
            >
              <input
                id={accessId}
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0 accent-primary"
                checked={values.accessConfirmed}
                disabled={locked}
                onChange={(event) =>
                  onChange({
                    accessConfirmed: event.currentTarget.checked,
                  })
                }
              />

              <span className="text-sm"><GreenChargeTranslatedText text={"I confirm that I meet the membership, prior arrangement or authorisation requirements for this station."} fallback={"I confirm that I meet the membership, prior arrangement or authorisation requirements for this station."} /></span>
            </label>

            {getError('accessConfirmed') && (
              <p role="alert" className="text-sm text-danger">
                {getError('accessConfirmed')}
              </p>
            )}
          </div>
        )}

        {/* AVAILABILITY */}

        {confirmedCharger && !success && (
          <div className="space-y-3">
            {availabilityLoading ? (
              <div role="status" className="status-message status-info">
                <LoaderCircle
                  size={18}
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />

                <p className="text-sm"><GreenChargeTranslatedText text={"Checking selected session…"} fallback={"Checking selected session…"} /></p>
              </div>
            ) : availabilityError ? (
              <div role="alert" className="status-message status-danger">
                <AlertTriangle size={18} aria-hidden="true" />

                <p className="text-sm">{availabilityError}</p>
              </div>
            ) : !validFutureStart ? (
              <div className="status-message status-warning">
                <AlertTriangle size={18} aria-hidden="true" />

                <p className="text-sm"><GreenChargeTranslatedText text={"Select a valid future start time."} fallback={"Select a valid future start time."} /></p>
              </div>
            ) : conflict ? (
              <div role="alert" className="status-message status-danger">
                <AlertTriangle size={18} aria-hidden="true" />

                <p className="text-sm"><GreenChargeTranslatedText text={"The selected session overlaps an existing demo reservation."} fallback={"The selected session overlaps an existing demo reservation."} /></p>
              </div>
            ) : availabilityCovered ? (
              <div role="status" className="status-message status-success">
                <CheckCircle2 size={18} aria-hidden="true" />

                <p className="text-sm"><GreenChargeTranslatedText text={"The entire selected session is available for a demo reservation."} fallback={"The entire selected session is available for a demo reservation."} /></p>
              </div>
            ) : (
              <div className="status-message status-warning">
                <Info size={18} aria-hidden="true" />

                <p className="text-sm"><GreenChargeTranslatedText text={"Availability has not been verified for the entire selected session."} fallback={"Availability has not been verified for the entire selected session."} /></p>
              </div>
            )}

            <button
              type="button"
              className="app-button min-h-11 w-full"
              disabled={locked || availabilityLoading}
              onClick={onRefreshAvailability}
            ><GreenChargeTranslatedText text={"Refresh availability"} fallback={"Refresh availability"} /></button>
          </div>
        )}

        {/* SUBMISSION ERROR */}

        {error && (
          <div role="alert" className="status-message status-danger">
            <AlertTriangle
              size={20}
              className="shrink-0"
              aria-hidden="true"
            />

            <div className="min-w-0 space-y-2">
              <p className="font-semibold"><GreenChargeTranslatedText text={"Reservation could not be confirmed"} fallback={"Reservation could not be confirmed"} /></p>

              <p className="text-sm wrap-break-word">
                {error}
              </p>

              <p className="text-xs"><GreenChargeTranslatedText text={"Check your reservations before trying again, particularly after a connection failure."} fallback={"Check your reservations before trying again, particularly after a connection failure."} /></p>

              {onDismissMessage && (
                <button
                  type="button"
                  className="app-button min-h-11"
                  onClick={onDismissMessage}
                ><GreenChargeTranslatedText text={"Dismiss"} fallback={"Dismiss"} /></button>
              )}
            </div>
          </div>
        )}

        {/* SUBMISSION SUCCESS */}

        {success && (
          <div role="status" className="status-message status-success">
            <CheckCircle2
              size={22}
              className="shrink-0"
              aria-hidden="true"
            />

            <div className="min-w-0 space-y-2">
              <p className="font-semibold"><GreenChargeTranslatedText text={"Demo reservation confirmed"} fallback={"Demo reservation confirmed"} /></p>

              <p className="text-sm wrap-break-word">
                {success.chargerName}
              </p>

              <p className="text-sm font-semibold tabular-nums"><GreenChargeTranslatedText text={"Reference:"} fallback={"Reference: "} />{success.bookingReference}
              </p>

              <p className="text-xs">
                {formatDateTime(success.startsAt, language)}
                {' — '}
                {formatDateTime(success.endsAt, language)}
              </p>

              {onDismissMessage && (
                <button
                  type="button"
                  className="app-button min-h-11"
                  onClick={onDismissMessage}
                ><GreenChargeTranslatedText text={"Dismiss"} fallback={"Dismiss"} /></button>
              )}
            </div>
          </div>
        )}

        {/* SUBMIT BUTTON */}

        <button
          type="submit"
          className="app-button-primary min-h-11 w-full justify-center"
          disabled={!canSubmit}
        >
          {isSubmitting && (
            <LoaderCircle
              size={19}
              className="animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          )}

          {isSubmitting
            ? greenChargeT("Creating reservation…")
            : greenChargeT("Create demo reservation")}
        </button>

        {!canSubmit && !isSubmitting && !success && (
          <p className="text-center text-xs text-muted"><GreenChargeTranslatedText text={"Confirm the station, future start time, access requirements and session availability to continue."} fallback={"Confirm the station, future start time, access requirements and session availability to continue."} /></p>
        )}
      </form>
    </section>
  );
}

export default ReservationForm;
