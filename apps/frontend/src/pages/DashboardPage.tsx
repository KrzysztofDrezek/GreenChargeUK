import { useAppTranslation as useGreenChargeTranslation } from '../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../i18n/TranslatedText';

import { Link } from 'react-router-dom';

import {
  RefreshCw,
  Leaf,
  MapPin,
  Zap,
  AlertCircle,
} from 'lucide-react';

import { useSettings } from '../hooks/useSettings';
import { useEnergy } from '../hooks/useEnergy';
import { useChargerFilters } from '../hooks/useChargers';

import {
  EnergySummaryCards,
} from '../components/dashboard/EnergySummaryCards';

import {
  EnergyForecastChart,
} from '../components/dashboard/EnergyForecastChart';

import {
  EnergyMixChart,
} from '../components/dashboard/EnergyMixChart';

import {
  ChargingDurationSelector,
} from '../components/dashboard/ChargingDurationSelector';

import {
  formatDateTime,
} from '../utils/formatters';

import '../styles/dashboard.css';

// ============================================
// GREENCHARGE UK
// Dashboard Page
// ============================================

export default function DashboardPage() {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    reducedMotion,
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

  // ==========================================
  // CHARGER CATALOGUE STATISTICS
  // ==========================================

  const chargerFilters =
    useChargerFilters(settings.country);

  const stationCount =
    chargerFilters.data?.stationCount ?? null;

  // ==========================================
  // REQUEST STATUS
  // ==========================================

  const isFetching =
    mix.isLoading ||
    mix.isRefreshing ||
    bestWindow.isLoading ||
    bestWindow.isRefreshing ||
    chargerFilters.isLoading ||
    chargerFilters.isRefreshing;

  const hasError =
    mix.isError ||
    bestWindow.isError ||
    chargerFilters.isError;

  function handleRefresh(): void {
    refreshAll();
    chargerFilters.refresh();
  }

  // ==========================================
  // DASHBOARD RENDER
  // ==========================================

  return (
    <section className="dashboard-page flex flex-col gap-6">

      {/* PAGE HEADER */}

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold"><GreenChargeTranslatedText text={"Dashboard"} fallback={"Dashboard"} /></h1>

          <p className="text-muted mt-2"><GreenChargeTranslatedText text={"Your guide to smarter and cleaner EV charging."} fallback={"Your guide to smarter and cleaner EV charging."} /></p>
        </div>

        <button
          type="button"
          className="app-button"
          onClick={handleRefresh}
          disabled={isFetching}
          aria-label={greenChargeT("Refresh dashboard data")}
        >
          <RefreshCw
            size={18}
            aria-hidden="true"
            className={
              isFetching && !reducedMotion
                ? 'animate-spin'
                : undefined
            }
          />

          {isFetching
            ? greenChargeT("Updating...")
            : greenChargeT("Refresh data")}
        </button>
      </header>

      {/* DASHBOARD HERO */}

      <div className="app-hero p-6">
        <div className="dashboard-hero-content">

          <div className="dashboard-hero-copy">
            <h2 className="text-2xl font-bold"><GreenChargeTranslatedText text={"Charge smarter. Drive greener."} fallback={"Charge smarter. Drive greener."} /></h2>

            <p className="mt-3 max-w-2xl"><GreenChargeTranslatedText text={"Discover EV charging stations across the United Kingdom and plan your next charge using the national electricity generation forecast."} fallback={"Discover EV charging stations across the United Kingdom and plan your next charge using the national electricity generation forecast."} /></p>

            <div className="flex flex-wrap gap-3 mt-5">
              <Link
                to="/chargers"
                className="app-button app-button-primary"
              >
                <MapPin
                  size={19}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Find chargers"} fallback={"Find chargers"} /></Link>

              <Link
                to="/smart-charging"
                className="app-button"
              >
                <Zap
                  size={19}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Smart charging"} fallback={"Smart charging"} /></Link>
            </div>
          </div>

          {!settings.accessibility.simplifiedInterface && (
            <div
              className="dashboard-hero-illustration decorative-element"
              aria-hidden="true"
            >
              <Leaf
                size={120}
                strokeWidth={1}
              />
            </div>
          )}
        </div>
      </div>

      {/* API ERRORS */}

      {hasError && (
        <div
          className="status-message status-warning"
          role="alert"
        >
          <AlertCircle
            size={22}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Some dashboard data could not be loaded."} fallback={"Some dashboard data could not be loaded."} /></p>

            {mix.error && (
              <p className="mt-1"><GreenChargeTranslatedText text={"Energy forecast:"} fallback={"Energy forecast:"} />{' '}
                {mix.error.message}
              </p>
            )}

            {bestWindow.error && (
              <p className="mt-1"><GreenChargeTranslatedText text={"Charging recommendation:"} fallback={"Charging recommendation:"} />{' '}
                {bestWindow.error.message}
              </p>
            )}

            {chargerFilters.error && (
              <p className="mt-1"><GreenChargeTranslatedText text={"Charging station catalogue:"} fallback={"Charging station catalogue:"} />{' '}
                {chargerFilters.error.message}
              </p>
            )}

            <p className="mt-2"><GreenChargeTranslatedText text={"Previously loaded results may still be displayed. Please try refreshing."} fallback={"Previously loaded results may still be displayed. Please try refreshing."} /></p>

            <button
              type="button"
              className="app-button mt-3"
              onClick={handleRefresh}
              disabled={isFetching}
            ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          </div>
        </div>
      )}

      {/* LOADING STATUS */}

      <div
        role="status"
        aria-live="polite"
        className="sr-only"
      >
        {isFetching
          ? greenChargeT("Loading dashboard data.")
          : hasError
            ? greenChargeT("Dashboard data loaded with errors.")
            : greenChargeT("Dashboard data updated.")}
      </div>

      {/* SUMMARY CARDS */}

      <EnergySummaryCards
        mix={mix}
        bestWindow={bestWindow}
        stationCount={stationCount}
        stationsLoading={
          chargerFilters.isLoading ||
          chargerFilters.isRefreshing
        }
        stationsError={chargerFilters.isError}
      />

      {/* CHARGING DURATION */}

      <ChargingDurationSelector
        duration={duration}
        isLoading={
          bestWindow.isLoading ||
          bestWindow.isRefreshing
        }
        onChange={(nextDuration) =>
          updateEnergyPreferences({
            defaultChargingDuration: nextDuration,
          })
        }
      />

      {/* ENERGY CHARTS */}

      <div className="dashboard-chart-grid">
        <EnergyForecastChart
          mix={mix}
        />

        <EnergyMixChart
          mix={mix}
        />
      </div>

      {/* DATA ATTRIBUTION */}

      <footer className="dashboard-attribution">
        <p><GreenChargeTranslatedText text={"Energy data:"} fallback={"Energy data:"} />{' '}
          <a
            href="https://carbonintensity.org.uk/"
            target="_blank"
            rel="noopener noreferrer"
          >
            UK Carbon Intensity API
          </a>
          .
        </p>

        <p><GreenChargeTranslatedText text={"Charging station data:"} fallback={"Charging station data:"} />{' '}
          <a
            href="https://openchargemap.org/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Charge Map
          </a>
          .
          {' '}<GreenChargeTranslatedText text={"Station information does not represent real-time charger availability."} fallback={"Station information does not represent real-time charger availability."} /></p>

        <p><GreenChargeTranslatedText text={"Charging recommendations are based on available electricity generation forecasts and may change as new forecast data becomes available."} fallback={"Charging recommendations are based on available electricity generation forecasts and may change as new forecast data becomes available."} /></p>

        {mix.data && (
          <p><GreenChargeTranslatedText text={"Energy data fetched:"} fallback={"Energy data fetched:"} />{' '}
            <time dateTime={mix.data.fetchedAt}>
              {formatDateTime(
                mix.data.fetchedAt,
                language,
              )}
            </time>
          </p>
        )}

        {bestWindow.data && (
          <p><GreenChargeTranslatedText text={"Charging recommendation fetched:"} fallback={"Charging recommendation fetched:"} />{' '}
            <time dateTime={bestWindow.data.fetchedAt}>
              {formatDateTime(
                bestWindow.data.fetchedAt,
                language,
              )}
            </time>
          </p>
        )}
      </footer>
    </section>
  );
}
