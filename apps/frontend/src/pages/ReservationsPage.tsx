
import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  CalendarCheck,
  CalendarDays,
  MapPin,
  Search,
  LoaderCircle,
  AlertTriangle,
  Info,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react';

import {
  useNavigate,
  useSearchParams,
} from 'react-router-dom';

import { useSettings } from '../hooks/useSettings';

import {
  useChargers,
  useChargerDetails,
} from '../hooks/useChargers';

import { useReservations } from '../hooks/useReservations';

import ReservationForm from '../components/reservations/ReservationForm';
import ReservationCalendar from '../components/reservations/ReservationCalendar';
import ReservationList from '../components/reservations/ReservationList';

import type {
  ReservationListFilter,
} from '../components/reservations/ReservationList';

import {
  addCalendarDays,
  buildCreateReservationRequest,
  createReservationFormFromHandoff,
  getCalendarDayRange,
  getLondonDate,
  getReservationEnd,
  parseReservationHandoff,
  validateReservationForm,
} from '../utils/reservation.utils';

import {
  formatPower,
} from '../utils/formatters';

import {
  RESERVATION_LIMITS,
  RESERVATION_ACCESS_LABELS,
} from '../types/reservation.types';

import type {
  DemoReservation,
  ReservationAvailabilityQuery,
  ReservationFormValues,
  ReservationListQuery,
  ReservationValidationIssue,
} from '../types/reservation.types';

import type {
  ChargerSearchItem,
} from '../types/charger.types';

// ============================================
// PAGE TYPES
// ============================================

type ReservationTab = 'create' | 'list';

const SEARCH_PAGE_SIZE = 10;

// ============================================
// STATION PICKER
// ============================================

interface StationPickerProps {
  selectedChargerId: string | null;
  onSelect: (charger: ChargerSearchItem) => void;
  onClose: () => void;
}

function StationPicker({
  selectedChargerId,
  onSelect,
  onClose,
}: StationPickerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const { settings } = useSettings();

  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);

  const catalogue = useChargers({
    countryCode: settings.country,
    search: search || undefined,
    limit: SEARCH_PAGE_SIZE,
    offset,
    sortBy: 'name',
    sortDirection: 'asc',
  }, true);

  const chargers = catalogue.data?.chargers ?? [];
  const total = catalogue.data?.total ?? 0;

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  function submitSearch(): void {
    setOffset(0);
    setSearch(draft.trim());
  }

  return (
    <dialog
      ref={dialogRef}
      className="reservation-station-dialog fixed inset-0 m-auto max-h-[90dvh] w-[95vw] max-w-3xl overflow-y-auto rounded-2xl border border-line bg-surface p-4 text-content shadow-xl backdrop:bg-black/60 sm:p-6"
      aria-labelledby="reservation-station-picker-heading"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="min-w-0 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="reservation-station-picker-heading"
              className="text-lg font-semibold"
            >
              Choose charging station
            </h2>

            <p className="mt-1 text-sm text-muted">
              Search by station name, city or operator.
            </p>
          </div>

          <button
            type="button"
            className="app-icon-button"
            aria-label="Close station picker"
            onClick={onClose}
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <input
            type="search"
            className="app-input min-w-0 flex-1"
            aria-label="Search charging stations"
            placeholder="Name, city or operator"
            value={draft}
            maxLength={200}
            onChange={(event) =>
              setDraft(event.currentTarget.value)
            }
          />

          <button
            type="submit"
            className="app-button-primary min-h-11"
          >
            <Search size={18} aria-hidden="true" />
            Search
          </button>
        </form>

        {catalogue.status === 'loading' && (
          <div
            role="status"
            className="flex items-center justify-center gap-3 p-6"
          >
            <LoaderCircle
              size={24}
              className="animate-spin text-brand motion-reduce:animate-none"
              aria-hidden="true"
            />

            <span className="text-sm">
              Loading charging stations…
            </span>
          </div>
        )}

        {catalogue.status === 'error' && (
          <div role="alert" className="status-message status-danger">
            <AlertTriangle size={18} aria-hidden="true" />

            <div className="space-y-2">
              <p className="text-sm">
                Unable to load charging stations.
              </p>

              <button
                type="button"
                className="app-button"
                onClick={catalogue.refresh}
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {catalogue.status === 'success' &&
          chargers.length === 0 && (
            <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
              No matching charging stations found.
            </p>
          )}

        {catalogue.status === 'success' &&
          chargers.length > 0 && (
            <>
              <p role="status" className="text-sm text-muted">
                Showing {offset + 1}–
                {Math.min(offset + chargers.length, total)}
                {' of '}
                {total} stations
              </p>

              <ul className="space-y-2">
                {chargers.map((charger) => {
                  const access = charger.access;

                  const unavailable =
                    !access ||
                    access.category === 'unknown' ||
                    access.bookingEligibility === 'unavailable';

                  const selected =
                    selectedChargerId === charger.id;

                  const maximumPower = Math.max(
                    0,
                    ...charger.connectors.map(
                      (connector) => connector.powerKw ?? 0,
                    ),
                  );

                  return (
                    <li key={charger.id}>
                      <div
                        className={[
                          'min-w-0 space-y-3 rounded-xl border p-3',
                          selected
                            ? 'border-primary bg-primary/5'
                            : 'border-line bg-surface-secondary',
                        ].join(' ')}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <MapPin
                            size={20}
                            className="shrink-0 text-brand"
                            aria-hidden="true"
                          />

                          <div className="min-w-0 flex-1">
                            <p className="wrap-break-word font-semibold">
                              {charger.name}
                            </p>

                            <p className="mt-1 text-xs text-muted">
                              {charger.operator ?? 'Unknown operator'}
                            </p>

                            <p className="mt-1 wrap-break-word text-xs text-muted">
                              {[
                                charger.address,
                                charger.city,
                                charger.postcode,
                              ].filter(Boolean).join(', ')}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 text-xs">
                          {maximumPower > 0 && (
                            <span className="rounded-lg border border-line bg-surface px-2 py-1">
                              {formatPower(
                                maximumPower,
                                settings.language,
                              )}
                            </span>
                          )}

                          <span className="rounded-lg border border-line bg-surface px-2 py-1">
                            {access
                              ? RESERVATION_ACCESS_LABELS[access.category]
                              : 'Access unknown'}
                          </span>
                        </div>

                        <button
                          type="button"
                          className={
                            unavailable
                              ? 'app-button min-h-11 w-full'
                              : 'app-button-primary min-h-11 w-full'
                          }
                          disabled={unavailable}
                          onClick={() => onSelect(charger)}
                        >
                          {unavailable
                            ? 'Reservation unavailable'
                            : selected
                              ? 'Use selected station'
                              : 'Select station'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {total > SEARCH_PAGE_SIZE && (
                <nav
                  className="flex flex-wrap items-center justify-between gap-2"
                  aria-label="Station search pagination"
                >
                  <button
                    type="button"
                    className="app-button"
                    disabled={offset === 0}
                    onClick={() =>
                      setOffset(
                        Math.max(0, offset - SEARCH_PAGE_SIZE),
                      )
                    }
                  >
                    <ChevronLeft size={17} aria-hidden="true" />
                    Previous
                  </button>

                  <span className="text-xs text-muted">
                    Page {Math.floor(offset / SEARCH_PAGE_SIZE) + 1}
                    {' of '}
                    {Math.ceil(total / SEARCH_PAGE_SIZE)}
                  </span>

                  <button
                    type="button"
                    className="app-button"
                    disabled={offset + SEARCH_PAGE_SIZE >= total}
                    onClick={() =>
                      setOffset(offset + SEARCH_PAGE_SIZE)
                    }
                  >
                    Next
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </>
          )}
      </div>
    </dialog>
  );
}

// ============================================
// PAGE UTILITIES
// ============================================

function buildAvailabilityQuery(
  chargerId: string | null,
  date: string,
): ReservationAvailabilityQuery | null {
  if (!chargerId) {
    return null;
  }

  const firstDay = getCalendarDayRange(date);

  const secondDay = getCalendarDayRange(
    addCalendarDays(date, 1),
  );

  if (!firstDay || !secondDay) {
    return null;
  }

  return {
    chargerId,
    from: firstDay.from,
    to: secondDay.to,
  };
}

function buildListQuery(
  filter: ReservationListFilter,
  offset: number,
): ReservationListQuery {
  const base = {
    limit: RESERVATION_LIMITS.defaultPageSize,
    offset,
  };

  switch (filter) {
    case 'upcoming':
      return {
        ...base,
        status: 'confirmed',
        upcomingOnly: true,
      };

    case 'confirmed':
      return {
        ...base,
        status: 'confirmed',
      };

    case 'cancelled':
      return {
        ...base,
        status: 'cancelled',
      };

    default:
      return base;
  }
}

// ============================================
// MAIN PAGE
// ============================================

export function ReservationsPage() {
  const navigate = useNavigate();
  const [parameters] = useSearchParams();

  const { settings, reducedMotion } = useSettings();

  const [form, setForm] = useState<ReservationFormValues>(
    () => createReservationFormFromHandoff(
      parseReservationHandoff(parameters),
    ),
  );

  const [date, setDate] = useState(
    () => getLondonDate(form.startsAt) || getLondonDate(),
  );

  const [now, setNow] = useState(() => Date.now());

  const [tab, setTab] =
    useState<ReservationTab>('create');

  const [pickerOpen, setPickerOpen] = useState(false);

  const [filter, setFilter] =
    useState<ReservationListFilter>('all');

  const [offset, setOffset] = useState(0);

  const [validationIssues, setValidationIssues] =
    useState<ReservationValidationIssue[]>([]);

  const contentRef = useRef<HTMLDivElement>(null);
  const pickerReturnFocusRef = useRef<HTMLElement | null>(null);

  const chargerQuery = useChargerDetails(form.chargerId);

  const charger =
    chargerQuery.data?.id === form.chargerId
      ? chargerQuery.data
      : null;

  const availabilityQuery = buildAvailabilityQuery(
    form.chargerId,
    date,
  );

  const reservations = useReservations({
    listQuery: buildListQuery(filter, offset),
    availabilityQuery,
  });

  const { list, availability, mutations } = reservations;

  const singleColumn =
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  useEffect(() => {
    const timer = window.setInterval(
      () => setNow(Date.now()),
      15_000,
    );

    return () => window.clearInterval(timer);
  }, []);

  // ==========================================
  // FORM MANAGEMENT
  // ==========================================

  function updateForm(
    changes: Partial<ReservationFormValues>,
  ): void {
    if (reservations.isMutating) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      ...changes,
      accessConfirmed:
        changes.chargerId !== undefined &&
        changes.chargerId !== previous.chargerId
          ? false
          : changes.accessConfirmed ??
            previous.accessConfirmed,
    }));

    if (changes.startsAt) {
      const selectedDate = getLondonDate(changes.startsAt);

      if (selectedDate) {
        setDate(selectedDate);
      }
    }

    setValidationIssues([]);
    reservations.clearMutation();
  }

  function selectStart(startsAt: string): void {
    updateForm({ startsAt });
  }

  function changeCalendarDate(nextDate: string): void {
    if (reservations.isMutating) {
      return;
    }

    if (nextDate !== date) {
      setDate(nextDate);

      if (getLondonDate(form.startsAt) !== nextDate) {
        setForm((previous) => ({
          ...previous,
          startsAt: '',
        }));

        setValidationIssues([]);
        reservations.clearMutation();
      }
    }
  }

  // ==========================================
  // STATION SELECTION
  // ==========================================

  function openPicker(): void {
    pickerReturnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    setPickerOpen(true);
  }

  function closePicker(): void {
    setPickerOpen(false);

    requestAnimationFrame(() => {
      pickerReturnFocusRef.current?.focus();
    });
  }

  function selectCharger(
    selectedCharger: ChargerSearchItem,
  ): void {
    updateForm({
      chargerId: selectedCharger.id,
      accessConfirmed: false,
    });

    closePicker();
  }

  // ==========================================
  // RESERVATION CREATION
  // ==========================================

  async function submitReservation(): Promise<void> {
    if (reservations.isMutating) {
      return;
    }

    const context = {
      charger,
      availability: availability.data,
      ownerAvailable: reservations.ownerAvailable,
    };

    const issues = validateReservationForm(
      form,
      context,
      Date.now(),
    );

    setValidationIssues(issues);

    if (issues.length > 0) {
      return;
    }

    const request = buildCreateReservationRequest(
      form,
      context,
    );

    const result = await reservations.createReservation(
      request,
    );

    if (result) {
      setFilter('all');
      setOffset(0);
    }
  }

  // ==========================================
  // RESERVATION MANAGEMENT
  // ==========================================

  function changeFilter(
    nextFilter: ReservationListFilter,
  ): void {
    setFilter(nextFilter);
    setOffset(0);
    reservations.clearMutation();
  }

  async function cancelReservation(
    reservationId: string,
  ): Promise<DemoReservation | null> {
    return reservations.cancelReservation(
      reservationId,
    );
  }

  function showStation(chargerId: string): void {
    navigate(
      `/chargers?chargerId=${encodeURIComponent(chargerId)}`,
    );
  }

  function changeTab(nextTab: ReservationTab): void {
    setTab(nextTab);

    requestAnimationFrame(() => {
      contentRef.current?.scrollIntoView({
        behavior: reducedMotion ? 'instant' : 'smooth',
        block: 'start',
      });
    });
  }

  const createSuccess =
    mutations.action === 'create' && mutations.isSuccess
      ? mutations.data
      : null;

  const cancellationSuccess =
    mutations.action === 'cancel' && mutations.isSuccess
      ? mutations.data
      : null;

  const endsAt = getReservationEnd(
    form.startsAt,
    form.durationHours,
  );

  // ==========================================
  // PAGE RENDER
  // ==========================================

  return (
    <div className="reservations-page min-w-0 space-y-6">
      <section className="app-hero space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold sm:text-3xl">
              Reservations
            </h1>

            <p className="mt-3 max-w-2xl text-sm text-muted sm:text-base">
              Plan your charging sessions, check
              reservation availability and manage
              your demonstration bookings.
            </p>
          </div>

          <div className="rounded-2xl bg-primary/10 p-5 text-brand">
            <CalendarCheck size={44} aria-hidden="true" />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-lg border border-line bg-surface/70 px-3 py-2">
            No registration required
          </span>

          <span className="rounded-lg border border-line bg-surface/70 px-3 py-2">
            1–6 hour sessions
          </span>

          <span className="rounded-lg border border-line bg-surface/70 px-3 py-2">
            Demonstration reservations
          </span>
        </div>
      </section>

      {/* PAGE NAVIGATION */}

      <nav
        className="app-card flex flex-wrap gap-3"
        aria-label="Reservation sections"
      >
        <button
          type="button"
          className={[
            'min-h-11 flex-1 justify-center',
            tab === 'create'
              ? 'app-button-primary'
              : 'app-button',
          ].join(' ')}
          aria-pressed={tab === 'create'}
          disabled={reservations.isMutating}
          onClick={() => changeTab('create')}
        >
          <CalendarCheck size={19} aria-hidden="true" />
          New reservation
        </button>

        <button
          type="button"
          className={[
            'min-h-11 flex-1 justify-center',
            tab === 'list'
              ? 'app-button-primary'
              : 'app-button',
          ].join(' ')}
          aria-pressed={tab === 'list'}
          disabled={reservations.isMutating}
          onClick={() => changeTab('list')}
        >
          <CalendarDays size={19} aria-hidden="true" />
          My reservations
        </button>

        <button
          type="button"
          className="app-icon-button"
          aria-label="Refresh reservation data"
          title="Refresh reservation data"
          disabled={reservations.isMutating}
          onClick={reservations.refreshAll}
        >
          <RefreshCw size={20} aria-hidden="true" />
        </button>
      </nav>

      {/* PAGE CONTENT */}

      <div
        ref={contentRef}
        className="min-w-0 scroll-mt-24"
      >
        {tab === 'create' && (
          <div
            className={
              singleColumn
                ? 'grid min-w-0 grid-cols-1 gap-5'
                : 'grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2'
            }
          >
            <ReservationForm
              values={form}
              charger={charger}
              availability={availability.data}
              ownerAvailable={reservations.ownerAvailable}
              now={now}
              chargerLoading={
                chargerQuery.status === 'loading'
              }
              chargerError={
                chargerQuery.status === 'error'
                  ? 'Unable to load the selected charging station.'
                  : null
              }
              availabilityLoading={availability.isLoading}
              availabilityError={availability.error}
              validationIssues={validationIssues}
              isSubmitting={reservations.isCreating}
              disabled={reservations.isMutating}
              compact={singleColumn}
              error={
                mutations.action === 'create'
                  ? mutations.error
                  : null
              }
              success={createSuccess}
              onChange={updateForm}
              onChooseCharger={openPicker}
              onRefreshAvailability={availability.refresh}
              onRetryOwner={reservations.refreshOwner}
              onSubmit={() => {
                void submitReservation();
              }}
              onDismissMessage={reservations.clearMutation}
            />

            <ReservationCalendar
              chargerId={form.chargerId}
              date={date}
              startsAt={form.startsAt}
              durationHours={form.durationHours}
              availability={availability.data}
              isLoading={availability.isLoading}
              error={availability.error}
              disabled={reservations.isMutating}
              compact={singleColumn}
              now={now}
              onDateChange={changeCalendarDate}
              onSelectStart={selectStart}
              onRefresh={availability.refresh}
            />
          </div>
        )}

        {tab === 'list' && (
          <ReservationList
            reservations={list.reservations}
            total={list.total}
            limit={RESERVATION_LIMITS.defaultPageSize}
            offset={offset}
            filter={filter}
            ownerAvailable={reservations.ownerAvailable}
            now={now}
            isLoading={list.isLoading}
            isCancelling={reservations.isCancelling}
            disabled={reservations.isMutating}
            error={list.error}
            cancellationError={
              mutations.action === 'cancel'
                ? mutations.error
                : null
            }
            cancellationSuccess={cancellationSuccess}
            onFilterChange={changeFilter}
            onPageChange={setOffset}
            onRefresh={list.refresh}
            onCancel={cancelReservation}
            onViewStation={showStation}
            onDismissMessage={reservations.clearMutation}
          />
        )}
      </div>

      {/* SUCCESS SHORTCUT */}

      {tab === 'create' && createSuccess && (
        <section className="app-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold">
              Reservation saved
            </p>

            <p className="mt-1 text-sm text-muted">
              You can manage or cancel it
              in My reservations.
            </p>
          </div>

          <button
            type="button"
            className="app-button-primary min-h-11"
            onClick={() => changeTab('list')}
          >
            View my reservations
          </button>
        </section>
      )}

      {/* CROSS-MIDNIGHT INFORMATION */}

      {tab === 'create' &&
        endsAt &&
        getLondonDate(form.startsAt) !== getLondonDate(endsAt) && (
          <div className="status-message status-info">
            <Info size={18} aria-hidden="true" />

            <p className="text-sm">
              Your selected charging session continues
              into the following day. Availability
              includes both calendar dates.
            </p>
          </div>
        )}

      {/* PRIVACY AND DEMO INFORMATION */}

      <section className="app-card space-y-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Info
            size={20}
            className="text-brand"
            aria-hidden="true"
          />

          About reservations
        </h2>

        <p className="text-sm text-muted">
          GreenChargeUK stores demonstration reservations
          independently of charging network operators.
          Creating a reservation does not guarantee access
          to a physical charging point.
        </p>

        <p className="text-sm text-muted">
          Your reservations are linked to this browser
          profile using a securely generated local token.
          Clearing application storage may permanently
          remove access to previous reservations.
        </p>

        <p className="text-sm text-muted">
          No payments are collected and no personal
          registration details are required.
        </p>
      </section>

      {pickerOpen && (
        <StationPicker
          selectedChargerId={form.chargerId}
          onSelect={selectCharger}
          onClose={closePicker}
        />
      )}
    </div>
  );
}

export default ReservationsPage;
