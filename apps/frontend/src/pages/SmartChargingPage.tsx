import { useAppTranslation as useGreenChargeTranslation } from '../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../i18n/TranslatedText';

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
  const greenChargeT = useGreenChargeTranslation();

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
              <Leaf size={16} aria-hidden="true" /><GreenChargeTranslatedText text={"Intelligent energy optimisation"} fallback={"Intelligent energy optimisation"} /></div>

            <h1
              id={headingId}
              className="text-2xl font-bold sm:text-3xl"
            ><GreenChargeTranslatedText text={"Smart Charging"} fallback={"Smart Charging"} /></h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base"><GreenChargeTranslatedText text={"Find the best time to charge your electric vehicle using available UK electricity generation forecasts."} fallback={"Find the best time to charge your electric vehicle using available UK electricity generation forecasts."} /></p>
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
          {busy ? greenChargeT("Updating forecasts…") : greenChargeT("Refresh forecasts")}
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
              <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Configure your charging session"} fallback={"Configure your charging session"} /></h2>

              <p className="mt-2 text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Select how many consecutive hours you want to charge your vehicle."} fallback={"Select how many consecutive hours you want to charge your vehicle."} /></p>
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

            <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"GreenChargeUK compares consecutive half-hour forecast periods across the next two days to identify the window with the highest average clean energy share."} fallback={"GreenChargeUK compares consecutive half-hour forecast periods across the next two days to identify the window with the highest average clean energy share."} /></p>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-secondary p-4">
            <h3 className="font-semibold"><GreenChargeTranslatedText text={"What counts as clean energy?"} fallback={"What counts as clean energy?"} /></h3>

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

            <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Clean energy categories follow the GreenChargeUK calculation methodology. This is not a guarantee of zero-emission electricity."} fallback={"Clean energy categories follow the GreenChargeUK calculation methodology. This is not a guarantee of zero-emission electricity."} /></p>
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
              <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Recommended charging window"} fallback={"Recommended charging window"} /></h2>

              <p className="mt-2 text-sm text-muted"><GreenChargeTranslatedText text={"Optimised for your selected charging duration."} fallback={"Optimised for your selected charging duration."} /></p>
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

              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Analysing clean energy forecasts…"} fallback={"Analysing clean energy forecasts…"} /></p>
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
                <p className="font-semibold"><GreenChargeTranslatedText text={"Unable to update the charging forecast"} fallback={"Unable to update the charging forecast"} /></p>

                <p className="text-sm">
                  {bestWindow.error?.message ??
                    greenChargeT("The energy forecast service is unavailable.")}
                </p>

                <button
                  type="button"
                  className="app-button min-h-11"
                  onClick={bestWindow.refresh}
                ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
              </div>
            </div>
          )}

          {window && (
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5">
                <p className="text-sm font-medium text-muted"><GreenChargeTranslatedText text={"Average clean energy"} fallback={"Average clean energy"} /></p>

                <p className="text-4xl font-bold text-brand tabular-nums">
                  {formatPercentage(
                    window.averageCleanEnergyPercentage,
                    language,
                    2,
                  )}
                </p>

                <div
                  role="img"
                  aria-label={greenChargeT("Clean energy: {{value0}}", { value0: String(formatPercentage(
                    window.averageCleanEnergyPercentage,
                    language,
                    2,
                  )) })}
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
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Charging starts"} fallback={"Charging starts"} /></dt>

                  <dd className="wrap-break-word font-semibold">
                    {formatDateTime(window.from, language)}
                  </dd>
                </div>

                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4">
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Charging ends"} fallback={"Charging ends"} /></dt>

                  <dd className="wrap-break-word font-semibold">
                    {formatDateTime(window.to, language)}
                  </dd>
                </div>

                <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Charging duration"} fallback={"Charging duration"} /></dt>

                  <dd className="font-semibold">
                    {window.durationHours}
                    {' '}
                    {window.durationHours === 1
                      ? greenChargeT("hour")
                      : greenChargeT("hours")}
                  </dd>
                </div>

                <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Evaluated charging windows"} fallback={"Evaluated charging windows"} /></dt>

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
                    ? greenChargeT("Complete forecast data is available for the recommendation.")
                    : greenChargeT("This recommendation may be incomplete or outdated. Refresh forecasts before booking.")}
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

                <p className="text-sm"><GreenChargeTranslatedText text={"No suitable consecutive charging window could be verified. Try a shorter duration or refresh forecasts."} fallback={"No suitable consecutive charging window could be verified. Try a shorter duration or refresh forecasts."} /></p>
              </div>
            )}

          {bestWindow.data?.fetchedAt && (
            <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Forecast retrieved:"} fallback={"Forecast retrieved:"} />{' '}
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
            <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Reserve your smart charging session"} fallback={"Reserve your smart charging session"} /></h2>

            <p className="mt-2 text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Select a charging station and transfer the recommended start time and duration directly to the reservation system."} fallback={"Select a charging station and transfer the recommended start time and duration directly to the reservation system."} /></p>
          </div>
        </div>

        {!usableWindow && (
          <div className="status-message status-warning">
            <Info size={18} aria-hidden="true" />

            <p className="text-sm"><GreenChargeTranslatedText text={"A current, complete charging recommendation is required before continuing."} fallback={"A current, complete charging recommendation is required before continuing."} /></p>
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
          ><GreenChargeTranslatedText text={"Search charging stations"} fallback={"Search charging stations"} /></label>

          <div className="flex flex-wrap gap-3">
            <input
              id={searchId}
              type="search"
              className="app-input min-w-0 flex-1"
              value={searchInput}
              placeholder={greenChargeT("Station, town or postcode")}
              onChange={(event) => {
                setSearchInput(event.target.value);
              }}
            />

            <button
              type="submit"
              className="app-button min-h-11"
              disabled={chargers.isLoading}
            >
              <Search size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Search"} fallback={"Search"} /></button>
          </div>
        </form>

        {chargers.isLoading && (
          <p role="status" className="text-sm text-muted"><GreenChargeTranslatedText text={"Searching charging stations…"} fallback={"Searching charging stations…"} /></p>
        )}

        {chargers.status === 'error' && (
          <div role="alert" className="status-message status-warning">
            <AlertTriangle size={18} aria-hidden="true" />

            <div className="flex flex-col gap-3">
              <p className="text-sm"><GreenChargeTranslatedText text={"Charging stations could not be retrieved."} fallback={"Charging stations could not be retrieved."} /></p>

              <button
                type="button"
                className="app-button min-h-11"
                onClick={chargers.refresh}
              ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
            </div>
          </div>
        )}

        {searchQuery &&
          chargers.status === 'success' &&
          stations.length === 0 && (
            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"No matching charging stations found. Try a different location."} fallback={"No matching charging stations found. Try a different location."} /></p>
          )}

        {stations.length > 0 && (
          <div className="flex min-w-0 flex-col gap-3">
            <label
              htmlFor={chargerId}
              className="text-sm font-semibold"
            ><GreenChargeTranslatedText text={"Select a charging station"} fallback={"Select a charging station"} /></label>

            <select
              id={chargerId}
              className="app-select w-full"
              value={selectedChargerId}
              onChange={(event) => {
                setSelectedChargerId(event.target.value);
                setSelectionError(null);
              }}
            >
              <option value=""><GreenChargeTranslatedText text={"Choose a station…"} fallback={"Choose a station…"} /></option>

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

            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Showing"} fallback={"Showing "} />{stations.length}<GreenChargeTranslatedText text={"matching stations. Refine your search to find a specific charger."} fallback={" matching stations. Refine your search to find a specific charger."} /></p>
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
                    greenChargeT("Address unavailable")}
                </p>
              </div>
            </div>

            {selectedCharger.access?.bookingEligibility ===
              'confirmation_required' && (
                <p className="text-sm text-warning"><GreenChargeTranslatedText text={"Access confirmation will be required before making a reservation."} fallback={"Access confirmation will be required before making a reservation."} /></p>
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
            <CalendarCheck size={19} aria-hidden="true" /><GreenChargeTranslatedText text={"Continue to reservation"} fallback={"Continue to reservation"} /></button>

          <button
            type="button"
            className="app-button min-h-11"
            onClick={() => navigate('/chargers')}
          >
            <MapPin size={19} aria-hidden="true" /><GreenChargeTranslatedText text={"Explore charging stations"} fallback={"Explore charging stations"} /></button>
        </div>

        <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Current demonstration reservation availability is checked on the next page. GreenChargeUK reservations do not reserve physical charging points."} fallback={"Current demonstration reservation availability is checked on the next page. GreenChargeUK reservations do not reserve physical charging points."} /></p>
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
          <Info size={20} aria-hidden="true" /><GreenChargeTranslatedText text={"About smart charging"} fallback={"About smart charging"} /></h2>

        <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Recommendations are calculated using the national UK electricity generation forecast. Actual electricity supply at individual charging stations may differ."} fallback={"Recommendations are calculated using the national UK electricity generation forecast. Actual electricity supply at individual charging stations may differ."} /></p>

        <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"The recommended window maximises the forecast share of clean energy. It does not guarantee the lowest charging price or live station availability."} fallback={"The recommended window maximises the forecast share of clean energy. It does not guarantee the lowest charging price or live station availability."} /></p>

        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Data source: UK Carbon Intensity API. All times are displayed using UK local time."} fallback={"Data source: UK Carbon Intensity API. All times are displayed using UK local time."} /></p>
      </section>
    </div>
  );
}

export default SmartChargingPage;
