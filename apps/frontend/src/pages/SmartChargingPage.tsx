
import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Info,
  Leaf,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Search,
  Zap,
} from 'lucide-react';

import { useSettings } from '../hooks/useSettings';
import { useEnergy } from '../hooks/useEnergy';
import { useChargers } from '../hooks/useChargers';

import { ChargingDurationSelector } from '../components/dashboard/ChargingDurationSelector';
import { EnergyForecastChart } from '../components/dashboard/EnergyForecastChart';
import { EnergyMixChart } from '../components/dashboard/EnergyMixChart';

import {
  formatDateTime,
  formatNumber,
  formatPercentage,
} from '../utils/formatters';

import type {
  ChargingDuration,
} from '../types/settings.types';

export function SmartChargingPage() {
  const headingId = useId();
  const searchId = useId();
  const chargerId = useId();
  const navigate = useNavigate();

  const {
    settings,
    updateEnergyPreferences,
  } = useSettings();

  const language = settings.language;

  const duration =
    settings.energy.defaultChargingDuration;

  const {
    mix,
    bestWindow,
    refreshAll,
  } = useEnergy(duration);

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChargerId, setSelectedChargerId] =
    useState('');

  const [selectionError, setSelectionError] =
    useState<string | null>(null);

  const chargers = useChargers(
    {
      countryCode: settings.country,
      search: searchQuery || undefined,
      limit: 20,
      offset: 0,
      sortBy: 'name',
      sortDirection: 'asc',
    },
    Boolean(searchQuery),
  );

  const stations = chargers.data?.chargers ?? [];

  const window = bestWindow.data?.bestWindow ?? null;

  const selectedCharger = stations.find(
    (station) => station.id === selectedChargerId,
  );

  const busy =
    mix.isLoading ||
    mix.isRefreshing ||
    bestWindow.isLoading ||
    bestWindow.isRefreshing;

  const singleColumn =
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  const usableWindow =
    window !== null &&
    !bestWindow.isLoading &&
    !bestWindow.isRefreshing &&
    !bestWindow.isError &&
    bestWindow.data?.status === 'complete' &&
    window.durationHours === duration;

  function handleDurationChange(
    value: ChargingDuration,
  ): void {
    updateEnergyPreferences({
      defaultChargingDuration: value,
    });

    setSelectionError(null);
  }

  function handleSearch(): void {
    const query = searchInput.trim();

    if (query.length < 2) {
      setSelectionError(
        'Enter at least two characters to search for a station.',
      );
      return;
    }

    setSelectionError(null);
    setSelectedChargerId('');
    setSearchQuery(query);

    if (query === searchQuery) {
      chargers.refresh();
    }
  }

  function handleReservation(): void {
    if (!window || !usableWindow) {
      setSelectionError(
        'Calculate a valid charging window before continuing.',
      );
      return;
    }

    if (Date.parse(window.from) <= Date.now()) {
      setSelectionError(
        'The recommended charging window has passed. Refresh the forecast.',
      );
      return;
    }

    if (!selectedCharger) {
      setSelectionError(
        'Select a charging station before continuing.',
      );
      return;
    }

    if (
      !selectedCharger.access ||
      selectedCharger.access.bookingEligibility ===
        'unavailable'
    ) {
      setSelectionError(
        'This station cannot currently be selected for a demonstration reservation.',
      );
      return;
    }

    const parameters = new URLSearchParams({
      chargerId: selectedCharger.id,
      startsAt: window.from,
      durationHours: String(duration),
    });

    navigate(`/reservations?${parameters.toString()}`);
  }

  return (
    <div
      className="min-w-0 space-y-6"
      aria-labelledby={headingId}
    >
      <section className="app-hero space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-3 inline-flex items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-xs font-medium">
              <Leaf size={16} aria-hidden="true" />
              Intelligent energy optimisation
            </div>

            <h1
              id={headingId}
              className="text-2xl font-bold sm:text-3xl"
            >
              Smart Charging
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              Find the best time to charge your electric
              vehicle using available UK electricity
              generation forecasts.
            </p>
          </div>

          <div className="rounded-2xl border border-primary/20 bg-primary/10 p-5 text-brand">
            <Zap size={46} aria-hidden="true" />
          </div>
        </div>

        <button
          type="button"
          className="app-button min-h-11"
          disabled={busy}
          onClick={() => {
            setSelectionError(null);
            refreshAll();
          }}
        >
          <RefreshCw
            size={18}
            className={busy ? 'animate-spin' : ''}
            aria-hidden="true"
          />
          {busy ? 'Updating forecasts…' : 'Refresh forecasts'}
        </button>
      </section>

      <div
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-5'
            : 'grid grid-cols-1 gap-5 xl:grid-cols-2'
        }
      >
        <section className="app-card flex min-w-0 flex-col gap-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 p-3 text-brand">
              <Clock size={24} aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <h2 className="text-lg font-semibold">
                Configure your charging session
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-muted">
                Select how many consecutive hours you
                want to charge your vehicle.
              </p>
            </div>
          </div>

          <ChargingDurationSelector
            duration={duration}
            onChange={handleDurationChange}
            isLoading={bestWindow.isLoading}
          />

          <div className="status-message status-info">
            <Info
              size={19}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="text-sm leading-relaxed">
              GreenChargeUK compares consecutive
              half-hour forecast periods across the
              next two days to identify the window
              with the highest average clean energy share.
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-secondary p-4">
            <h3 className="font-semibold">
              What counts as clean energy?
            </h3>

            <div className="flex flex-wrap gap-2">
              {[
                'Wind',
                'Solar',
                'Hydroelectric',
                'Nuclear',
                'Biomass',
              ].map((fuel) => (
                <span
                  key={fuel}
                  className="inline-flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-brand"
                >
                  <Leaf size={14} aria-hidden="true" />
                  {fuel}
                </span>
              ))}
            </div>

            <p className="text-xs leading-relaxed text-muted">
              Clean energy categories follow the
              GreenChargeUK calculation methodology.
              This is not a guarantee of zero-emission
              electricity.
            </p>
          </div>
        </section>

        <section
          className="app-card flex min-w-0 flex-col gap-5"
          aria-busy={
            bestWindow.isLoading ||
            bestWindow.isRefreshing
          }
        >
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 p-3 text-brand">
              <Leaf size={24} aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <h2 className="text-lg font-semibold">
                Recommended charging window
              </h2>

              <p className="mt-2 text-sm text-muted">
                Optimised for your selected charging duration.
              </p>
            </div>
          </div>

          {bestWindow.isLoading && (
            <div
              role="status"
              className="flex min-h-40 flex-col items-center justify-center gap-3"
            >
              <LoaderCircle
                size={30}
                className="animate-spin text-brand"
                aria-hidden="true"
              />

              <p className="text-sm text-muted">
                Analysing clean energy forecasts…
              </p>
            </div>
          )}

          {bestWindow.isError && (
            <div
              role="alert"
              className="status-message status-warning"
            >
              <AlertTriangle
                size={20}
                className="shrink-0"
                aria-hidden="true"
              />

              <div className="flex min-w-0 flex-col gap-3">
                <p className="font-semibold">
                  Unable to update the charging forecast
                </p>

                <p className="text-sm">
                  {bestWindow.error?.message ??
                    'The energy forecast service is unavailable.'}
                </p>

                <button
                  type="button"
                  className="app-button min-h-11"
                  onClick={bestWindow.refresh}
                >
                  Try again
                </button>
              </div>
            </div>
          )}

          {window && (
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5">
                <p className="text-sm font-medium text-muted">
                  Average clean energy
                </p>

                <p className="text-4xl font-bold text-brand tabular-nums">
                  {formatPercentage(
                    window.averageCleanEnergyPercentage,
                    language,
                    2,
                  )}
                </p>

                <div
                  role="img"
                  aria-label={`Clean energy: ${formatPercentage(
                    window.averageCleanEnergyPercentage,
                    language,
                    2,
                  )}`}
                  className="h-3 overflow-hidden rounded-full bg-surface-secondary"
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          window.averageCleanEnergyPercentage,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4">
                  <dt className="text-xs text-muted">
                    Charging starts
                  </dt>

                  <dd className="wrap-break-word font-semibold">
                    {formatDateTime(window.from, language)}
                  </dd>
                </div>

                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4">
                  <dt className="text-xs text-muted">
                    Charging ends
                  </dt>

                  <dd className="wrap-break-word font-semibold">
                    {formatDateTime(window.to, language)}
                  </dd>
                </div>

                <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
                  <dt className="text-xs text-muted">
                    Charging duration
                  </dt>

                  <dd className="font-semibold">
                    {window.durationHours}
                    {' '}
                    {window.durationHours === 1
                      ? 'hour'
                      : 'hours'}
                  </dd>
                </div>

                <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
                  <dt className="text-xs text-muted">
                    Evaluated charging windows
                  </dt>

                  <dd className="font-semibold tabular-nums">
                    {formatNumber(
                      bestWindow.data?.evaluatedWindows ?? 0,
                      language,
                    )}
                  </dd>
                </div>
              </dl>

              <div
                className={[
                  'status-message',
                  usableWindow
                    ? 'status-success'
                    : 'status-warning',
                ].join(' ')}
              >
                {usableWindow ? (
                  <CheckCircle2
                    size={20}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    size={20}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                )}

                <p className="text-sm">
                  {usableWindow
                    ? 'Complete forecast data is available for the recommendation.'
                    : 'This recommendation may be incomplete or outdated. Refresh forecasts before booking.'}
                </p>
              </div>
            </div>
          )}

          {!window &&
            !bestWindow.isLoading &&
            !bestWindow.isError && (
              <div className="status-message status-warning">
                <AlertTriangle
                  size={20}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <p className="text-sm">
                  No suitable consecutive charging
                  window could be verified. Try a
                  shorter duration or refresh forecasts.
                </p>
              </div>
            )}

          {bestWindow.data?.fetchedAt && (
            <p className="text-xs leading-relaxed text-muted">
              Forecast retrieved:
              {' '}
              {formatDateTime(
                bestWindow.data.fetchedAt,
                language,
              )}
            </p>
          )}
        </section>
      </div>

      <section className="app-card flex min-w-0 flex-col gap-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <CalendarCheck size={24} aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <h2 className="text-lg font-semibold">
              Reserve your smart charging session
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-muted">
              Select a charging station and transfer
              the recommended start time and duration
              directly to the reservation system.
            </p>
          </div>
        </div>

        {!usableWindow && (
          <div className="status-message status-warning">
            <Info size={18} aria-hidden="true" />

            <p className="text-sm">
              A current, complete charging recommendation
              is required before continuing.
            </p>
          </div>
        )}

        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            handleSearch();
          }}
        >
          <label
            htmlFor={searchId}
            className="text-sm font-semibold"
          >
            Search charging stations
          </label>

          <div className="flex flex-wrap gap-3">
            <input
              id={searchId}
              type="search"
              className="app-input min-w-0 flex-1"
              value={searchInput}
              placeholder="Station, town or postcode"
              onChange={(event) => {
                setSearchInput(event.target.value);
              }}
            />

            <button
              type="submit"
              className="app-button min-h-11"
              disabled={chargers.isLoading}
            >
              <Search size={18} aria-hidden="true" />
              Search
            </button>
          </div>
        </form>

        {chargers.isLoading && (
          <p role="status" className="text-sm text-muted">
            Searching charging stations…
          </p>
        )}

        {chargers.status === 'error' && (
          <div role="alert" className="status-message status-warning">
            <AlertTriangle size={18} aria-hidden="true" />

            <div className="flex flex-col gap-3">
              <p className="text-sm">
                Charging stations could not be retrieved.
              </p>

              <button
                type="button"
                className="app-button min-h-11"
                onClick={chargers.refresh}
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {searchQuery &&
          chargers.status === 'success' &&
          stations.length === 0 && (
            <p className="text-sm text-muted">
              No matching charging stations found.
              Try a different location.
            </p>
          )}

        {stations.length > 0 && (
          <div className="flex min-w-0 flex-col gap-3">
            <label
              htmlFor={chargerId}
              className="text-sm font-semibold"
            >
              Select a charging station
            </label>

            <select
              id={chargerId}
              className="app-select w-full"
              value={selectedChargerId}
              onChange={(event) => {
                setSelectedChargerId(event.target.value);
                setSelectionError(null);
              }}
            >
              <option value="">
                Choose a station…
              </option>

              {stations.map((station) => (
                <option
                  key={station.id}
                  value={station.id}
                  disabled={
                    !station.access ||
                    station.access.bookingEligibility ===
                      'unavailable'
                  }
                >
                  {station.name}
                  {station.city ? ` — ${station.city}` : ''}
                </option>
              ))}
            </select>

            <p className="text-xs text-muted">
              Showing {stations.length} matching stations.
              Refine your search to find a specific charger.
            </p>
          </div>
        )}

        {selectedCharger && (
          <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-start gap-2">
              <MapPin
                size={20}
                className="shrink-0 text-brand"
                aria-hidden="true"
              />

              <div className="min-w-0">
                <p className="wrap-break-word font-semibold">
                  {selectedCharger.name}
                </p>

                <p className="mt-2 wrap-break-word text-sm text-muted">
                  {[
                    selectedCharger.address,
                    selectedCharger.city,
                    selectedCharger.postcode,
                  ].filter(Boolean).join(', ') ||
                    'Address unavailable'}
                </p>
              </div>
            </div>

            {selectedCharger.access?.bookingEligibility ===
              'confirmation_required' && (
                <p className="text-sm text-warning">
                  Access confirmation will be required
                  before making a reservation.
                </p>
              )}
          </div>
        )}

        {selectionError && (
          <div role="alert" className="status-message status-warning">
            <AlertTriangle size={18} aria-hidden="true" />
            <p className="text-sm">{selectionError}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="app-button-primary min-h-11 flex-1"
            disabled={
              !usableWindow ||
              !selectedCharger ||
              chargers.isLoading ||
              chargers.status === 'error'
            }
            onClick={handleReservation}
          >
            <CalendarCheck size={19} aria-hidden="true" />
            Continue to reservation
          </button>

          <button
            type="button"
            className="app-button min-h-11"
            onClick={() => navigate('/chargers')}
          >
            <MapPin size={19} aria-hidden="true" />
            Explore charging stations
          </button>
        </div>

        <p className="text-xs leading-relaxed text-muted">
          Current demonstration reservation availability
          is checked on the next page. GreenChargeUK
          reservations do not reserve physical charging points.
        </p>
      </section>

      <div
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-5'
            : 'grid grid-cols-1 gap-5 xl:grid-cols-2'
        }
      >
        <EnergyForecastChart mix={mix} />
        <EnergyMixChart mix={mix} />
      </div>

      <section className="app-card flex min-w-0 flex-col gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Info size={20} aria-hidden="true" />
          About smart charging
        </h2>

        <p className="text-sm leading-relaxed text-muted">
          Recommendations are calculated using the
          national UK electricity generation forecast.
          Actual electricity supply at individual
          charging stations may differ.
        </p>

        <p className="text-sm leading-relaxed text-muted">
          The recommended window maximises the forecast
          share of clean energy. It does not guarantee
          the lowest charging price or live station
          availability.
        </p>

        <p className="text-xs text-muted">
          Data source: UK Carbon Intensity API.
          All times are displayed using UK local time.
        </p>
      </section>
    </div>
  );
}

export default SmartChargingPage;
