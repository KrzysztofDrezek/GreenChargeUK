import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useId, useState } from 'react';

import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  LoaderCircle,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  RESERVATION_STATUS_LABELS,
} from '../../types/reservation.types';

import {
  canCancelReservation,
  getReservationDisplayStatus,
} from '../../utils/reservation.utils';

import {
  formatDateTime,
} from '../../utils/formatters';

import type {
  DemoReservation,
  ReservationDisplayStatus,
} from '../../types/reservation.types';

// ============================================
// TYPES AND CONFIGURATION
// ============================================

export type ReservationListFilter =
  | 'all'
  | 'upcoming'
  | 'confirmed'
  | 'cancelled';

export interface ReservationListProps {
  reservations: readonly DemoReservation[];
  total: number;
  limit: number;
  offset: number;
  filter: ReservationListFilter;
  ownerAvailable: boolean;
  now: number;
  isLoading?: boolean;
  isCancelling?: boolean;
  disabled?: boolean;
  error?: string | null;
  cancellationError?: string | null;
  cancellationSuccess?: DemoReservation | null;
  onFilterChange: (filter: ReservationListFilter) => void;
  onPageChange: (offset: number) => void;
  onRefresh: () => void;
  onCancel: (reservationId: string) => Promise<DemoReservation | null>;
  onViewStation?: (chargerId: string) => void;
  onDismissMessage?: () => void;
}

const FILTER_OPTIONS: {
  value: ReservationListFilter;
  label: string;
}[] = [
  { value: 'all', label: 'All reservations' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'confirmed', label: 'Confirmed & history' },
  { value: 'cancelled', label: 'Cancelled' },
];

const STATUS_STYLES:
  Record<ReservationDisplayStatus, string> = {
    upcoming: 'border-primary/40 bg-primary/10 text-brand',
    in_progress: 'border-info/40 bg-info/10 text-info',
    completed: 'border-success/40 bg-success/10 text-success',
    cancelled: 'border-line bg-surface-secondary text-muted',
  };

// ============================================
// INDIVIDUAL RESERVATION CARD
// ============================================

interface ReservationCardProps {
  reservation: DemoReservation;
  now: number;
  disabled: boolean;
  confirming: boolean;
  isCancelling: boolean;
  onRequestCancel: () => void;
  onConfirmCancel: () => void;
  onKeepReservation: () => void;
  onViewStation?: (chargerId: string) => void;
}

function ReservationCard({
  reservation,
  now,
  disabled,
  confirming,
  isCancelling,
  onRequestCancel,
  onConfirmCancel,
  onKeepReservation,
  onViewStation,
}: ReservationCardProps) {
  const greenChargeT = useGreenChargeTranslation();

  const confirmationId = useId();

  const { settings } = useSettings();
  const language = settings.language;

  const status = getReservationDisplayStatus(
    reservation,
    now,
  );

  const cancellable = canCancelReservation(
    reservation,
    now,
  );

  const singleColumn =
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  return (
    <article className="min-w-0 space-y-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">
            {reservation.bookingReference}
          </p>

          <h3 className="mt-1 wrap-break-word font-semibold">
            {reservation.chargerName}
          </h3>

          <p className="mt-1 text-sm text-muted">
            {reservation.operator ?? greenChargeT("Unknown operator")}
            {reservation.city
              ? ` · ${reservation.city}`
              : ''}
          </p>
        </div>

        <span
          className={[
            'rounded-lg border px-3 py-2',
            'text-xs font-semibold',
            STATUS_STYLES[status],
          ].join(' ')}
        >
          {RESERVATION_STATUS_LABELS[status]}
        </span>
      </div>

      <dl
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-3'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
        }
      >
        <div className="rounded-lg bg-surface-secondary p-3">
          <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Session starts"} fallback={"Session starts"} /></dt>

          <dd className="mt-1 wrap-break-word text-sm font-semibold">
            {formatDateTime(
              reservation.startsAt,
              language,
            )}
          </dd>
        </div>

        <div className="rounded-lg bg-surface-secondary p-3">
          <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Session ends"} fallback={"Session ends"} /></dt>

          <dd className="mt-1 wrap-break-word text-sm font-semibold">
            {formatDateTime(
              reservation.endsAt,
              language,
            )}
          </dd>
        </div>

        <div className="rounded-lg bg-surface-secondary p-3">
          <dt className="flex items-center gap-2 text-xs text-muted">
            <Clock size={15} aria-hidden="true" /><GreenChargeTranslatedText text={"Duration"} fallback={"Duration"} /></dt>

          <dd className="mt-1 text-sm font-semibold">
            {reservation.durationHours}
            {' '}
            {reservation.durationHours === 1
              ? greenChargeT("hour")
              : greenChargeT("hours")}
          </dd>
        </div>

        <div className="rounded-lg bg-surface-secondary p-3">
          <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Reservation created"} fallback={"Reservation created"} /></dt>

          <dd className="mt-1 wrap-break-word text-sm font-semibold">
            {formatDateTime(
              reservation.createdAt,
              language,
            )}
          </dd>
        </div>
      </dl>

      {reservation.cancelledAt && (
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Cancelled:"} fallback={"Cancelled:"} />{' '}
          {formatDateTime(
            reservation.cancelledAt,
            language,
          )}
        </p>
      )}

      <div className="flex items-start gap-2 text-xs text-muted">
        <Info
          size={16}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"Demonstration reservation only. No physical charging point is reserved."} fallback={"Demonstration reservation only. No physical charging point is reserved."} /></p>
      </div>

      {/* RESERVATION ACTIONS */}

      <div className="flex flex-wrap gap-2">
        {onViewStation && (
          <button
            type="button"
            className="app-button min-h-11 flex-1"
            disabled={disabled}
            onClick={() =>
              onViewStation(reservation.chargerId)
            }
          >
            <MapPin size={17} aria-hidden="true" /><GreenChargeTranslatedText text={"View station"} fallback={"View station"} /></button>
        )}

        {cancellable && !confirming && (
          <button
            type="button"
            className="app-button min-h-11 flex-1 border-danger/40 text-danger"
            disabled={disabled}
            aria-expanded={false}
            onClick={onRequestCancel}
          >
            <X size={17} aria-hidden="true" /><GreenChargeTranslatedText text={"Cancel reservation"} fallback={"Cancel reservation"} /></button>
        )}
      </div>

      {/* CANCELLATION CONFIRMATION */}

      {confirming && (
        <section
          aria-labelledby={confirmationId}
          className="space-y-3 rounded-lg border border-danger/40 bg-danger/5 p-4"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              size={20}
              className="shrink-0 text-danger"
              aria-hidden="true"
            />

            <div className="min-w-0">
              <h4
                id={confirmationId}
                className="font-semibold"
              ><GreenChargeTranslatedText text={"Cancel this reservation?"} fallback={"Cancel this reservation?"} /></h4>

              <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"This will release the reserved time in GreenChargeUK. The reservation will remain in your history."} fallback={"This will release the reserved time in GreenChargeUK. The reservation will remain in your history."} /></p>
            </div>
          </div>

          {!cancellable && (
            <p role="alert" className="text-sm text-danger"><GreenChargeTranslatedText text={"This reservation has already started and can no longer be cancelled."} fallback={"This reservation has already started and can no longer be cancelled."} /></p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="app-button min-h-11 flex-1"
              disabled={isCancelling}
              onClick={onKeepReservation}
            ><GreenChargeTranslatedText text={"Keep reservation"} fallback={"Keep reservation"} /></button>

            <button
              type="button"
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-danger bg-danger px-4 py-2 text-center text-sm font-semibold text-white"
              disabled={
                disabled ||
                isCancelling ||
                !cancellable
              }
              onClick={onConfirmCancel}
            >
              {isCancelling && (
                <LoaderCircle
                  size={17}
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}

              {isCancelling
                ? greenChargeT("Cancelling…")
                : greenChargeT("Confirm cancellation")}
            </button>
          </div>
        </section>
      )}

      {!cancellable &&
        reservation.status === 'confirmed' && (
          <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Started or completed reservations cannot be cancelled."} fallback={"Started or completed reservations cannot be cancelled."} /></p>
        )}
    </article>
  );
}

// ============================================
// RESERVATION LIST
// ============================================

export function ReservationList({
  reservations,
  total,
  limit,
  offset,
  filter,
  ownerAvailable,
  now,
  isLoading = false,
  isCancelling = false,
  disabled = false,
  error = null,
  cancellationError = null,
  cancellationSuccess = null,
  onFilterChange,
  onPageChange,
  onRefresh,
  onCancel,
  onViewStation,
  onDismissMessage,
}: ReservationListProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const [pendingCancellationId, setPendingCancellationId] =
    useState<string | null>(null);

  const locked = disabled || isCancelling;

  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const firstResult = reservations.length > 0
    ? offset + 1
    : 0;

  const lastResult = Math.min(
    offset + reservations.length,
    total,
  );

  function changeFilter(
    nextFilter: ReservationListFilter,
  ): void {
    setPendingCancellationId(null);
    onFilterChange(nextFilter);
  }

  function changePage(nextOffset: number): void {
    setPendingCancellationId(null);
    onPageChange(Math.max(0, nextOffset));
  }

  async function confirmCancellation(
    reservation: DemoReservation,
  ): Promise<void> {
    if (
      locked ||
      pendingCancellationId !== reservation.id ||
      !canCancelReservation(reservation)
    ) {
      return;
    }

    const result = await onCancel(reservation.id);

    if (result) {
      setPendingCancellationId(null);
    }
  }

  return (
    <section
      className="app-card min-w-0 space-y-5"
      aria-labelledby={headingId}
      aria-busy={isLoading || isCancelling}
    >
      {/* HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <CalendarDays size={24} aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <h2 id={headingId} className="text-lg font-semibold"><GreenChargeTranslatedText text={"My reservations"} fallback={"My reservations"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Manage reservations associated with this browser profile."} fallback={"Manage reservations associated with this browser profile."} /></p>
          </div>
        </div>

        <button
          type="button"
          className="app-button min-h-11"
          disabled={
            locked ||
            isLoading ||
            !ownerAvailable
          }
          onClick={onRefresh}
        >
          <RefreshCw size={17} aria-hidden="true" /><GreenChargeTranslatedText text={"Refresh"} fallback={"Refresh"} /></button>
      </div>

      {!ownerAvailable && (
        <div role="alert" className="status-message status-warning">
          <AlertTriangle size={18} aria-hidden="true" />

          <p className="text-sm"><GreenChargeTranslatedText text={"Local reservation identity is unavailable. Enable browser storage to access your reservations."} fallback={"Local reservation identity is unavailable. Enable browser storage to access your reservations."} /></p>
        </div>
      )}

      {/* FILTERS */}

      {ownerAvailable && (
        <div
          role="group"
          aria-label={greenChargeT("Filter reservations")}
          className="flex flex-wrap gap-2"
        >
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={
                filter === option.value
                  ? 'app-button-primary min-h-11'
                  : 'app-button min-h-11'
              }
              aria-pressed={filter === option.value}
              disabled={locked}
              onClick={() => changeFilter(option.value)}
            >
              {greenChargeT(option.label)}
            </button>
          ))}
        </div>
      )}

      {/* CANCELLATION MESSAGES */}

      {ownerAvailable && cancellationSuccess && (
        <div role="status" className="status-message status-success">
          <CheckCircle2
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1 space-y-2">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Reservation cancelled"} fallback={"Reservation cancelled"} /></p>

            <p className="text-sm"><GreenChargeTranslatedText text={"Reference:"} fallback={"Reference:"} />{' '}
              {cancellationSuccess.bookingReference}
            </p>

            <p className="text-xs"><GreenChargeTranslatedText text={"The reserved period has been released."} fallback={"The reserved period has been released."} /></p>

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

      {ownerAvailable && cancellationError && (
        <div role="alert" className="status-message status-danger">
          <AlertTriangle size={20} aria-hidden="true" />

          <div className="min-w-0 flex-1 space-y-2">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Cancellation could not be confirmed"} fallback={"Cancellation could not be confirmed"} /></p>

            <p className="wrap-break-word text-sm">
              {cancellationError}
            </p>

            <p className="text-xs"><GreenChargeTranslatedText text={"Refresh your reservations to verify their current status before retrying."} fallback={"Refresh your reservations to verify their current status before retrying."} /></p>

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

      {/* LOADING STATE */}

      {ownerAvailable && isLoading && (
        <div
          role="status"
          className="flex items-center justify-center gap-3 rounded-xl border border-line p-6"
        >
          <LoaderCircle
            size={24}
            className="animate-spin text-brand motion-reduce:animate-none"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"Loading your reservations…"} fallback={"Loading your reservations…"} /></p>
        </div>
      )}

      {/* ERROR STATE */}

      {ownerAvailable && error && !isLoading && (
        <div role="alert" className="status-message status-danger">
          <AlertTriangle size={20} aria-hidden="true" />

          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-sm">{error}</p>

            <button
              type="button"
              className="app-button min-h-11"
              disabled={locked}
              onClick={onRefresh}
            ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          </div>
        </div>
      )}

      {/* EMPTY STATE */}

      {ownerAvailable &&
        !isLoading &&
        !error &&
        reservations.length === 0 && (
          <div className="space-y-3 rounded-xl border border-dashed border-line p-6 text-center">
            <CalendarDays
              size={40}
              className="mx-auto text-muted"
              aria-hidden="true"
            />

            <h3 className="font-semibold"><GreenChargeTranslatedText text={"No reservations found"} fallback={"No reservations found"} /></h3>

            <p className="text-sm text-muted">
              {filter === 'all'
                ? greenChargeT("Your demo reservations will appear here.")
                : greenChargeT("No reservations match the selected filter.")}
            </p>

            {filter !== 'all' && (
              <button
                type="button"
                className="app-button min-h-11"
                onClick={() => changeFilter('all')}
              ><GreenChargeTranslatedText text={"Show all reservations"} fallback={"Show all reservations"} /></button>
            )}
          </div>
        )}

      {/* RESERVATION CARDS */}

      {ownerAvailable &&
        !isLoading &&
        !error &&
        reservations.length > 0 && (
          <div className="space-y-3">
            <p role="status" className="text-xs text-muted"><GreenChargeTranslatedText text={"Showing"} fallback={"Showing "} />{firstResult}–{lastResult}<GreenChargeTranslatedText text={"of"} fallback={" of "} />{total}
              {' '}<GreenChargeTranslatedText text={"reservations"} fallback={"reservations"} /></p>

            <ul className="space-y-3">
              {reservations.map((reservation) => (
                <li key={reservation.id}>
                  <ReservationCard
                    reservation={reservation}
                    now={now}
                    disabled={locked}
                    confirming={
                      pendingCancellationId === reservation.id
                    }
                    isCancelling={
                      isCancelling &&
                      pendingCancellationId === reservation.id
                    }
                    onRequestCancel={() => {
                      onDismissMessage?.();
                      setPendingCancellationId(reservation.id);
                    }}
                    onKeepReservation={() =>
                      setPendingCancellationId(null)
                    }
                    onConfirmCancel={() => {
                      void confirmCancellation(reservation);
                    }}
                    onViewStation={onViewStation}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}

      {/* PAGINATION */}

      {ownerAvailable &&
        !isLoading &&
        !error &&
        (totalPages > 1 || offset > 0) && (
          <nav
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
            aria-label={greenChargeT("Reservation pagination")}
          >
            <button
              type="button"
              className="app-button min-h-11"
              disabled={locked || offset === 0}
              onClick={() =>
                changePage(offset - limit)
              }
            >
              <ChevronLeft size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Previous"} fallback={"Previous"} /></button>

            <span className="text-sm text-muted"><GreenChargeTranslatedText text={"Page"} fallback={"Page "} />{currentPage}<GreenChargeTranslatedText text={"of"} fallback={" of "} />{totalPages}
            </span>

            <button
              type="button"
              className="app-button min-h-11"
              disabled={
                locked ||
                offset + limit >= total
              }
              onClick={() =>
                changePage(offset + limit)
              }
            ><GreenChargeTranslatedText text={"Next"} fallback={"Next"} /><ChevronRight size={18} aria-hidden="true" />
            </button>
          </nav>
        )}

      <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
        <Info
          size={17}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"All reservation times are displayed in UK local time. Reservations are stored on the server and linked to your local browser identity."} fallback={"All reservation times are displayed in UK local time. Reservations are stored on the server and linked to your local browser identity."} /></p>
      </div>
    </section>
  );
}

export default ReservationList;
