import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { Link } from 'react-router-dom';

import {
  Leaf,
  CalendarDays,
  Zap,
  MapPin,
  Cloud,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { useSettings } from '../../hooks/useSettings';

import {
  formatPercentage,
  formatDate,
  formatChargingWindow,
  formatNumber,
} from '../../utils/formatters';

import {
  calculateDailyEmissions,
} from '../../utils/emissions.utils';

import type {
  EnergyMixResponse,
  BestChargingWindowResponse,
} from '../../types/energy.types';

import type {
  EnergyQueryResult,
} from '../../hooks/useEnergy';

interface EnergySummaryCardsProps {
  mix: EnergyQueryResult<EnergyMixResponse>;
  bestWindow: EnergyQueryResult<BestChargingWindowResponse>;
  stationCount?: number | null;
  stationsLoading?: boolean;
  stationsError?: boolean;
}

interface SummaryCardProps {
  title: string;
  icon: LucideIcon;
  value: string;
  description: string;
  loading?: boolean;
  highlighted?: boolean;
  children?: ReactNode;
}

function SummaryCard({
  title,
  icon: Icon,
  value,
  description,
  loading = false,
  highlighted = true,
  children,
}: SummaryCardProps) {
  return (
    <article
      className="app-card dashboard-summary-card min-w-0 p-5"
      aria-busy={loading}
    >
      <div className="summary-card-heading flex items-center gap-2">
        <span className="summary-card-icon shrink-0">
          <Icon
            size={23}
            strokeWidth={1.9}
            className="text-brand"
            aria-hidden="true"
          />
        </span>

        <h2 className="wrap-break-word font-semibold">
          {title}
        </h2>
      </div>

      <p
        className={
          `summary-card-value mt-4 wrap-break-word text-3xl font-bold ${
            highlighted ? 'text-brand' : ''
          }`
        }
      >
        {value}
      </p>

      <p className="text-muted text-sm mt-2 leading-relaxed">
        {description}
      </p>

      {children && (
        <div className="summary-card-details mt-2">
          {children}
        </div>
      )}
    </article>
  );
}

export function EnergySummaryCards({
  mix,
  bestWindow,
  stationCount = null,
  stationsLoading = false,
  stationsError = false,
}: EnergySummaryCardsProps) {
  const greenChargeT = useGreenChargeTranslation();

  const { settings } = useSettings();

  const language = settings.language;

  const today =
    mix.data?.days[0] ?? null;

  const cleanestDay =
    mix.data?.days.find(
      (day) =>
        day.date === mix.data?.cleanestDay,
    ) ?? null;

  const recommendedWindow =
    bestWindow.data?.bestWindow ?? null;

  const duration =
    bestWindow.data?.durationHours ??
    settings.energy.defaultChargingDuration;

  const emissionsEstimate = today
    ? calculateDailyEmissions(today, 1)
    : null;

  const carbonIntensity =
    emissionsEstimate?.carbonIntensityGramsPerKwh ??
    null;

  const energyLoading =
    mix.isLoading || mix.isRefreshing;

  const todayDescription =
    mix.isLoading
      ? 'Loading energy data...'
      : mix.isError && !today
        ? 'Unable to load energy data'
        : !today || today.status === 'unavailable'
          ? 'Energy data unavailable'
          : 'Average daily clean energy share';

  const cleanestDayDescription =
    cleanestDay
      ? formatDate(cleanestDay.from, language)
      : mix.isLoading
        ? 'Loading forecast...'
        : 'No recommendation available';

  const bestWindowDescription =
    recommendedWindow
      ? formatDate(
          recommendedWindow.from,
          language,
        )
      : bestWindow.isLoading
        ? 'Calculating recommendation...'
        : 'No charging window available';

  const stationDescription =
    stationsLoading
      ? 'Loading charging stations...'
      : stationsError
        ? 'Unable to load station catalogue'
        : stationCount === null
          ? 'Station catalogue not connected yet'
          : 'Charging stations in the catalogue';

  const carbonIntensityDescription =
    mix.isLoading
      ? 'Loading electricity generation data...'
      : mix.isError && !today
        ? 'Unable to load electricity generation data'
        : carbonIntensity === null
          ? 'Carbon intensity estimate unavailable'
          : 'Estimated daily CO₂ intensity';

  return (
    <div
      className="dashboard-grid"
      aria-label={greenChargeT("Energy and charging overview")}
    >
      <SummaryCard
        title={greenChargeT("Clean Energy Today")}
        icon={Leaf}
        value={formatPercentage(
          today?.cleanEnergyPercentage,
          language,
        )}
        description={todayDescription}
        loading={energyLoading}
      >
        {today?.status === 'partial' && (
          <p className="text-sm"><GreenChargeTranslatedText text={"Partial data"} fallback={"Partial data"} />{' — '}
            {formatPercentage(
              today.coveragePercentage,
              language,
              0,
            )}
            {<GreenChargeTranslatedText text={"coverage"} fallback={" coverage"} />}
          </p>
        )}

        {mix.isError && today && (
          <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Previously loaded data"} fallback={"Previously loaded data"} /></p>
        )}
      </SummaryCard>

      <SummaryCard
        title={greenChargeT("Cleanest Day")}
        icon={CalendarDays}
        value={formatPercentage(
          cleanestDay?.cleanEnergyPercentage,
          language,
        )}
        description={cleanestDayDescription}
        loading={energyLoading}
      >
        {mix.data?.status === 'partial' && (
          <p className="text-sm"><GreenChargeTranslatedText text={"Based on partial forecast data"} fallback={"Based on partial forecast data"} /></p>
        )}

        {mix.isError && cleanestDay && (
          <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Previously loaded forecast"} fallback={"Previously loaded forecast"} /></p>
        )}
      </SummaryCard>

      <SummaryCard
        title={greenChargeT("Best Charging Window")}
        icon={Zap}
        value={formatPercentage(
          recommendedWindow
            ?.averageCleanEnergyPercentage,
          language,
        )}
        description={bestWindowDescription}
        loading={
          bestWindow.isLoading ||
          bestWindow.isRefreshing
        }
      >
        {recommendedWindow && (
          <>
            <p className="font-semibold">
              {formatChargingWindow(
                recommendedWindow.from,
                recommendedWindow.to,
                language,
              )}
            </p>

            <p className="text-muted text-sm mt-1">
              {formatNumber(duration, language)}
              {' '}
              {duration === 1 ? greenChargeT("hour") : greenChargeT("hours")}
              {<GreenChargeTranslatedText text={"charging session"} fallback={" charging session"} />}
            </p>
          </>
        )}

        {bestWindow.data?.status === 'partial' && (
          <p className="text-sm mt-2"><GreenChargeTranslatedText text={"Based on partial forecast data"} fallback={"Based on partial forecast data"} /></p>
        )}

        {bestWindow.isError && recommendedWindow && (
          <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Previously loaded recommendation"} fallback={"Previously loaded recommendation"} /></p>
        )}
      </SummaryCard>

      <SummaryCard
        title={greenChargeT("UK Charging Stations")}
        icon={MapPin}
        value={formatNumber(
          stationCount,
          language,
        )}
        description={stationDescription}
        loading={stationsLoading}
        highlighted={stationCount !== null}
      >
        <Link
          to="/chargers"
          className="text-brand font-semibold inline-block"
        ><GreenChargeTranslatedText text={"Explore stations"} fallback={"Explore stations"} /></Link>
      </SummaryCard>

      <SummaryCard
        title={greenChargeT("Estimated Carbon Intensity")}
        icon={Cloud}
        value={
          carbonIntensity === null
            ? 'Unavailable'
            : formatNumber(
                carbonIntensity,
                language,
                2,
              )
        }
        description={carbonIntensityDescription}
        loading={energyLoading}
        highlighted={carbonIntensity !== null}
      >
        <div className="flex min-w-0 flex-col gap-2">
          {carbonIntensity !== null && (
            <>
              <p className="font-semibold">
                gCO₂/kWh
              </p>

              <p className="text-muted text-xs leading-relaxed"><GreenChargeTranslatedText text={"Calculated using the daily electricity generation mix and fixed emission factors."} fallback={"Calculated using the daily electricity generation mix and fixed emission factors."} /></p>

              {today && (
                <p className="text-muted text-xs">
                  {formatDate(today.from, language)}
                </p>
              )}
            </>
          )}

          {emissionsEstimate?.status === 'partial' && (
            <p className="text-warning text-sm"><GreenChargeTranslatedText text={"Partial forecast"} fallback={"Partial forecast"} />{emissionsEstimate.coveragePercentage !== null && (
                <>
                  {' — '}
                  {formatPercentage(
                    emissionsEstimate.coveragePercentage,
                    language,
                    0,
                  )}
                  {<GreenChargeTranslatedText text={"coverage"} fallback={" coverage"} />}
                </>
              )}
            </p>
          )}

          {mix.isError && carbonIntensity !== null && (
            <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Previously loaded forecast"} fallback={"Previously loaded forecast"} /></p>
          )}

          {mix.isRefreshing &&
            !mix.isError &&
            carbonIntensity !== null && (
              <p className="text-muted text-xs"><GreenChargeTranslatedText text={"Updating forecast..."} fallback={"Updating forecast..."} /></p>
            )}

          {emissionsEstimate?.status === 'unavailable' &&
            !energyLoading && (
              <p className="text-muted text-xs leading-relaxed"><GreenChargeTranslatedText text={"A usable electricity generation mix is required to estimate emissions."} fallback={"A usable electricity generation mix is required to estimate emissions."} /></p>
            )}

          <Link
            to="/energy"
            className="text-brand font-semibold inline-flex min-h-11 items-center self-start"
          ><GreenChargeTranslatedText text={"Explore energy and emissions"} fallback={"Explore energy and emissions"} /></Link>
        </div>
      </SummaryCard>
    </div>
  );
}
