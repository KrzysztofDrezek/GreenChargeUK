import { useAppTranslation as useGreenChargeTranslation } from '../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../i18n/TranslatedText';
import { useId } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Database,
  Factory,
  Globe2,
  Info,
  Leaf,
  LoaderCircle,
  RefreshCw,
  Wind,
  Zap,
} from 'lucide-react';

import { useSettings } from '../hooks/useSettings';
import { useEnergy } from '../hooks/useEnergy';

import { EnergyForecastChart } from '../components/dashboard/EnergyForecastChart';
import { EnergyMixChart } from '../components/dashboard/EnergyMixChart';
import { EmissionsCalculator } from '../components/dashboard/EmissionsCalculator';

import {
  formatDateTime,
  formatFullDate,
  formatNumber,
  formatPercentage,
} from '../utils/formatters';

import type {
  DailyEnergyMix,
} from '../types/energy.types';

const CLEAN_FUEL_NAMES = [
  'Wind',
  'Solar',
  'Hydroelectric',
  'Nuclear',
  'Biomass',
];

const OTHER_FUEL_NAMES = [
  'Gas',
  'Coal',
  'Imports',
  'Other',
];

const FUEL_LABELS: Record<string, string> = {
  biomass: 'Biomass',
  coal: 'Coal',
  imports: 'Imports',
  gas: 'Gas',
  nuclear: 'Nuclear',
  other: 'Other',
  hydro: 'Hydroelectric',
  solar: 'Solar',
  wind: 'Wind',
};

function calculateAverageCleanEnergy(
  days: readonly DailyEnergyMix[],
): number | null {
  let weightedTotal = 0;
  let totalIntervals = 0;

  for (const day of days) {
    if (
      day.cleanEnergyPercentage === null ||
      !Number.isFinite(day.cleanEnergyPercentage) ||
      day.availableIntervals <= 0
    ) {
      continue;
    }

    weightedTotal +=
      day.cleanEnergyPercentage *
      day.availableIntervals;

    totalIntervals += day.availableIntervals;
  }

  return totalIntervals > 0
    ? weightedTotal / totalIntervals
    : null;
}

function getForecastCoverage(
  days: readonly DailyEnergyMix[],
): number | null {
  const expected = days.reduce(
    (total, day) => total + day.expectedIntervals,
    0,
  );

  const available = days.reduce(
    (total, day) => total + day.availableIntervals,
    0,
  );

  return expected > 0
    ? Math.min(100, available / expected * 100)
    : null;
}

function getDailyStatus(status: DailyEnergyMix['status']) {
  switch (status) {
    case 'complete':
      return {
        label: 'Complete forecast',
        className: 'text-success',
      };

    case 'partial':
      return {
        label: 'Partial forecast',
        className: 'text-warning',
      };

    default:
      return {
        label: 'Forecast unavailable',
        className: 'text-muted',
      };
  }
}

export function EnergyPage() {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();
  const navigate = useNavigate();

  const {
    settings,
    updateEnergyPreferences,
  } = useSettings();

  const language = settings.language;

  const { mix } = useEnergy(
    settings.energy.defaultChargingDuration,
  );

  const days = mix.data?.days ?? [];

  const average = calculateAverageCleanEnergy(days);
  const coverage = getForecastCoverage(days);

  const cleanestDay = days.find(
    (day) => day.date === mix.data?.cleanestDay,
  );

  const availableDays = days.filter(
    (day) => day.availableIntervals > 0,
  ).length;

  const busy = mix.isLoading || mix.isRefreshing;

  const singleColumn =
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  function percentage(value: number | null): string {
    return value === null
      ? 'Unavailable'
      : formatPercentage(value, language, 2);
  }

  return (
    <div
      className="min-w-0 space-y-6"
      aria-labelledby={headingId}
    >
      <section className="app-hero flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-3 inline-flex items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-xs font-medium">
              <Globe2 size={16} aria-hidden="true" /><GreenChargeTranslatedText text={"UK electricity generation"} fallback={"UK electricity generation"} /></div>

            <h1
              id={headingId}
              className="text-2xl font-bold sm:text-3xl"
            ><GreenChargeTranslatedText text={"Energy &amp; Emissions"} fallback={"Energy & Emissions"} /></h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base"><GreenChargeTranslatedText text={"Explore the UK electricity generation mix, forecast clean energy availability and understand the environmental context of electric vehicle charging."} fallback={"Explore the UK electricity generation mix, forecast clean energy availability and understand the environmental context of electric vehicle charging."} /></p>
          </div>

          <div className="rounded-2xl border border-primary/20 bg-primary/10 p-5 text-brand">
            <Wind size={46} aria-hidden="true" />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="app-button min-h-11"
            disabled={busy}
            onClick={mix.refresh}
          >
            <RefreshCw
              size={18}
              className={busy ? 'animate-spin' : ''}
              aria-hidden="true"
            />
            {busy ? greenChargeT("Updating forecasts…") : greenChargeT("Refresh forecasts")}
          </button>

          <button
            type="button"
            className="app-button-primary min-h-11"
            onClick={() => navigate('/smart-charging')}
          >
            <Zap size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Find the cleanest charging time"} fallback={"Find the cleanest charging time"} /></button>
        </div>
      </section>

      {mix.isLoading && days.length === 0 && (
        <div
          role="status"
          className="app-card flex min-h-40 flex-col items-center justify-center gap-3"
        >
          <LoaderCircle
            size={32}
            className="animate-spin text-brand"
            aria-hidden="true"
          />

          <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Retrieving electricity generation forecasts…"} fallback={"Retrieving electricity generation forecasts…"} /></p>
        </div>
      )}

      {mix.isError && (
        <div role="alert" className="status-message status-warning">
          <AlertTriangle
            size={22}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="flex min-w-0 flex-col gap-3">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Energy forecast could not be updated"} fallback={"Energy forecast could not be updated"} /></p>

            <p className="text-sm">
              {mix.error?.message ??
                greenChargeT("The energy forecast service is unavailable.")}
            </p>

            {days.length > 0 && (
              <p className="text-xs"><GreenChargeTranslatedText text={"Previously retrieved forecast data is displayed below and may be outdated."} fallback={"Previously retrieved forecast data is displayed below and may be outdated."} /></p>
            )}

            <button
              type="button"
              className="app-button min-h-11"
              onClick={mix.refresh}
            ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          </div>
        </div>
      )}

      <section
        aria-label={greenChargeT("Energy forecast overview")}
        aria-busy={busy}
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-4'
            : 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'
        }
      >
        <div className="app-card flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-2 text-brand">
            <Leaf size={23} aria-hidden="true" />
            <h2 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Average clean energy"} fallback={"Average clean energy"} /></h2>
          </div>

          <p className="wrap-break-word text-2xl font-bold tabular-nums">
            {percentage(average)}
          </p>

          <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Weighted average across available half-hour forecast intervals."} fallback={"Weighted average across available half-hour forecast intervals."} /></p>
        </div>

        <div className="app-card flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-2 text-brand">
            <CalendarDays size={23} aria-hidden="true" />
            <h2 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Cleanest forecast day"} fallback={"Cleanest forecast day"} /></h2>
          </div>

          <p className="wrap-break-word text-lg font-bold">
            {cleanestDay
              ? formatFullDate(cleanestDay.date, language)
              : greenChargeT("Unavailable")}
          </p>

          <p className="text-sm font-semibold text-brand">
            {percentage(
              cleanestDay?.cleanEnergyPercentage ?? null,
            )}
          </p>
        </div>

        <div className="app-card flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-2 text-brand">
            <Database size={23} aria-hidden="true" />
            <h2 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Forecast coverage"} fallback={"Forecast coverage"} /></h2>
          </div>

          <p className="text-2xl font-bold tabular-nums">
            {percentage(coverage)}
          </p>

          <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Available forecast intervals compared with the expected number of intervals."} fallback={"Available forecast intervals compared with the expected number of intervals."} /></p>
        </div>

        <div className="app-card flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-2 text-brand">
            <BarChart3 size={23} aria-hidden="true" />
            <h2 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Available forecast days"} fallback={"Available forecast days"} /></h2>
          </div>

          <p className="text-2xl font-bold tabular-nums">
            {formatNumber(availableDays, language)}
            {' / '}
            {formatNumber(days.length || 3, language)}
          </p>

          <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Days containing usable electricity generation forecast data."} fallback={"Days containing usable electricity generation forecast data."} /></p>
        </div>
      </section>

      {mix.data && mix.data.status !== 'complete' && (
        <div className="status-message status-warning">
          <AlertTriangle
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"Some forecast intervals are unavailable. Energy percentages are based only on available data and may not represent the complete forecast period."} fallback={"Some forecast intervals are unavailable. Energy percentages are based only on available data and may not represent the complete forecast period."} /></p>
        </div>
      )}

      <section className="app-card flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Forecast presentation"} fallback={"Forecast presentation"} /></h2>

            <p className="mt-2 text-sm text-muted"><GreenChargeTranslatedText text={"Choose your preferred energy data view."} fallback={"Choose your preferred energy data view."} /></p>
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={greenChargeT("Energy presentation preference")}
          >
            <button
              type="button"
              className={[
                'app-button min-h-11',
                settings.energy.defaultView === 'chart'
                  ? 'border-primary bg-primary/10 text-brand'
                  : '',
              ].join(' ')}
              aria-pressed={
                settings.energy.defaultView === 'chart'
              }
              onClick={() => updateEnergyPreferences({
                defaultView: 'chart',
              })}
            ><GreenChargeTranslatedText text={"Charts"} fallback={"Charts"} /></button>

            <button
              type="button"
              className={[
                'app-button min-h-11',
                settings.energy.defaultView === 'table'
                  ? 'border-primary bg-primary/10 text-brand'
                  : '',
              ].join(' ')}
              aria-pressed={
                settings.energy.defaultView === 'table'
              }
              onClick={() => updateEnergyPreferences({
                defaultView: 'table',
              })}
            ><GreenChargeTranslatedText text={"Tables"} fallback={"Tables"} /></button>
          </div>
        </div>

        {singleColumn && (
          <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Your accessibility preferences may prioritise simplified data presentation."} fallback={"Your accessibility preferences may prioritise simplified data presentation."} /></p>
        )}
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

      <EmissionsCalculator
        days={days}
        isLoading={busy}
        isStale={mix.isError || mix.isRefreshing}
      />

      <section className="app-card flex min-w-0 flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Daily energy breakdown"} fallback={"Daily energy breakdown"} /></h2>

          <p className="mt-2 text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Detailed forecast data for each available day, including electricity generation sources and forecast completeness."} fallback={"Detailed forecast data for each available day, including electricity generation sources and forecast completeness."} /></p>
        </div>

        {days.length === 0 && !busy && (
          <div className="status-message status-info">
            <Info size={20} aria-hidden="true" />

            <p className="text-sm"><GreenChargeTranslatedText text={"Daily energy breakdown is unavailable."} fallback={"Daily energy breakdown is unavailable."} /></p>
          </div>
        )}

        <div
          className={
            singleColumn
              ? 'grid grid-cols-1 gap-4'
              : 'grid grid-cols-1 gap-4 lg:grid-cols-3'
          }
        >
          {days.map((day) => {
            const dailyStatus = getDailyStatus(day.status);

            return (
              <article
                key={day.date}
                className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-surface-secondary p-4"
              >
                <div className="flex min-w-0 flex-col gap-2">
                  <h3 className="wrap-break-word font-semibold">
                    {formatFullDate(day.date, language)}
                  </h3>

                  <p className={`text-xs font-medium ${dailyStatus.className}`}>
                    {greenChargeT(dailyStatus.label)}
                  </p>

                  {day.date === cleanestDay?.date && (
                    <span className="inline-flex items-center gap-2 self-start rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-brand">
                      <Leaf size={15} aria-hidden="true" /><GreenChargeTranslatedText text={"Cleanest forecast day"} fallback={"Cleanest forecast day"} /></span>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Clean energy"} fallback={"Clean energy"} /></p>

                  <p className="text-2xl font-bold text-brand tabular-nums">
                    {percentage(day.cleanEnergyPercentage)}
                  </p>
                </div>

                <dl className="grid grid-cols-1 gap-3">
                  <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2">
                    <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Available intervals"} fallback={"Available intervals"} /></dt>

                    <dd className="text-sm font-semibold">
                      {day.availableIntervals}
                      {' / '}
                      {day.expectedIntervals}
                    </dd>
                  </div>

                  <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2">
                    <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Missing intervals"} fallback={"Missing intervals"} /></dt>

                    <dd className="text-sm font-semibold">
                      {day.missingIntervals}
                    </dd>
                  </div>

                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Data coverage"} fallback={"Data coverage"} /></dt>

                    <dd className="text-sm font-semibold">
                      {percentage(day.coveragePercentage)}
                    </dd>
                  </div>
                </dl>

                {day.availableIntervals > 0 &&
                  day.sources.length > 0 && (
                    <div className="flex min-w-0 flex-col gap-3 border-t border-line pt-4">
                      <h4 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Electricity generation sources"} fallback={"Electricity generation sources"} /></h4>

                      {day.sources.map((source) => (
                        <div
                          key={source.fuel}
                          className="flex min-w-0 flex-col gap-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-xs">
                              {source.isClean ? (
                                <Leaf
                                  size={14}
                                  className="shrink-0 text-brand"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Factory
                                  size={14}
                                  className="shrink-0 text-muted"
                                  aria-hidden="true"
                                />
                              )}

                              {FUEL_LABELS[source.fuel] ??
                                source.fuel}
                            </span>

                            <span className="text-xs font-semibold tabular-nums">
                              {percentage(source.percentage)}
                            </span>
                          </div>

                          <div
                            aria-hidden="true"
                            className="h-2 overflow-hidden rounded-full bg-surface"
                          >
                            <div
                              className={[
                                'h-full rounded-full',
                                source.isClean
                                  ? 'bg-primary'
                                  : 'bg-muted',
                              ].join(' ')}
                              style={{
                                width: `${Math.max(
                                  0,
                                  Math.min(100, source.percentage),
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      </section>

      <div
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-5'
            : 'grid grid-cols-1 gap-5 xl:grid-cols-2'
        }
      >
        <section className="app-card flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-3">
            <Leaf
              size={25}
              className="text-brand"
              aria-hidden="true"
            />

            <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Clean energy classification"} fallback={"Clean energy classification"} /></h2>
          </div>

          <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"GreenChargeUK uses the following generation sources when calculating the clean energy percentage."} fallback={"GreenChargeUK uses the following generation sources when calculating the clean energy percentage."} /></p>

          <div className="grid grid-cols-1 gap-2">
            {CLEAN_FUEL_NAMES.map((fuel) => (
              <div
                key={fuel}
                className="flex items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3"
              >
                <CheckCircle2
                  size={18}
                  className="shrink-0 text-brand"
                  aria-hidden="true"
                />
                <span className="text-sm">{fuel}</span>
              </div>
            ))}
          </div>

          <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"This classification follows the project methodology. Clean energy does not necessarily mean zero lifecycle emissions."} fallback={"This classification follows the project methodology. Clean energy does not necessarily mean zero lifecycle emissions."} /></p>
        </section>

        <section className="app-card flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-3">
            <Factory
              size={25}
              className="text-muted"
              aria-hidden="true"
            />

            <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Other generation sources"} fallback={"Other generation sources"} /></h2>
          </div>

          <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"These sources are excluded from the clean energy calculation."} fallback={"These sources are excluded from the clean energy calculation."} /></p>

          <div className="grid grid-cols-1 gap-2">
            {OTHER_FUEL_NAMES.map((fuel) => (
              <div
                key={fuel}
                className="flex items-center gap-3 rounded-lg border border-line bg-surface-secondary p-3"
              >
                <Info
                  size={18}
                  className="shrink-0 text-muted"
                  aria-hidden="true"
                />
                <span className="text-sm">{fuel}</span>
              </div>
            ))}
          </div>

          <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Imported electricity may include both low-carbon and fossil-fuel generation. Its detailed origin is not established by this forecast classification."} fallback={"Imported electricity may include both low-carbon and fossil-fuel generation. Its detailed origin is not established by this forecast classification."} /></p>
        </section>
      </div>

      <section className="app-card flex min-w-0 flex-col gap-4">
        <div className="flex items-center gap-3">
          <Globe2
            size={25}
            className="text-brand"
            aria-hidden="true"
          />

          <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Understanding charging emissions"} fallback={"Understanding charging emissions"} /></h2>
        </div>

        <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Charging an electric vehicle during periods with a higher proportion of low-carbon electricity may reduce the emissions associated with its electricity consumption."} fallback={"Charging an electric vehicle during periods with a higher proportion of low-carbon electricity may reduce the emissions associated with its electricity consumption."} /></p>

        <div className="status-message status-info">
          <Info
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="flex min-w-0 flex-col gap-2">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Clean energy share is not a direct CO₂ measurement"} fallback={"Clean energy share is not a direct CO₂ measurement"} /></p>

            <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"GreenChargeUK estimates electricity-related CO₂ emissions using the daily forecast generation mix and predefined emission factors. These indicative estimates do not represent measured emissions, verified carbon savings or a complete vehicle lifecycle carbon footprint."} fallback={"GreenChargeUK estimates electricity-related CO₂ emissions using the daily forecast generation mix and predefined emission factors. These indicative estimates do not represent measured emissions, verified carbon savings or a complete vehicle lifecycle carbon footprint."} /></p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="app-button-primary min-h-11"
            onClick={() => navigate('/smart-charging')}
          >
            <Zap size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Plan cleaner charging"} fallback={"Plan cleaner charging"} /></button>

          <button
            type="button"
            className="app-button min-h-11"
            onClick={() => navigate('/journey-planner')}
          ><GreenChargeTranslatedText text={"Plan an EV journey"} fallback={"Plan an EV journey"} /><ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="app-card flex min-w-0 flex-col gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Database size={20} aria-hidden="true" /><GreenChargeTranslatedText text={"Data source and methodology"} fallback={"Data source and methodology"} /></h2>

        <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Electricity generation forecasts are supplied by the UK Carbon Intensity API. Daily generation percentages are calculated using available half-hour forecast intervals."} fallback={"Electricity generation forecasts are supplied by the UK Carbon Intensity API. Daily generation percentages are calculated using available half-hour forecast intervals."} /></p>

        <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"The forecast is national and does not establish the exact electricity mix supplied at an individual charging station."} fallback={"The forecast is national and does not establish the exact electricity mix supplied at an individual charging station."} /></p>

        {mix.data?.fetchedAt && (
          <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Forecast retrieved:"} fallback={"Forecast retrieved:"} />{' '}
            {formatDateTime(
              mix.data.fetchedAt,
              language,
            )}
          </p>
        )}

        <a
          href="https://carbonintensity.org.uk/"
          target="_blank"
          rel="noopener noreferrer"
          className="self-start text-sm font-medium text-brand underline"
        >
          UK Carbon Intensity API
        </a>
      </section>
    </div>
  );
}

export default EnergyPage;
