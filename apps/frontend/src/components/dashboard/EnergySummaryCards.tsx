
import { Link } from 'react-router-dom';

import {
  Leaf,
  CalendarDays,
  Zap,
  MapPin,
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

import type {
  EnergyMixResponse,
  BestChargingWindowResponse,
} from '../../types/energy.types';

import type {
  EnergyQueryResult,
} from '../../hooks/useEnergy';

// ============================================
// GREENCHARGE UK
// Energy Summary Cards
// ============================================

interface EnergySummaryCardsProps {
  mix: EnergyQueryResult<EnergyMixResponse>;

  bestWindow:
    EnergyQueryResult<BestChargingWindowResponse>;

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

// ============================================
// REUSABLE SUMMARY CARD
// ============================================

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
      className="app-card dashboard-summary-card p-5"
      aria-busy={loading}
    >
      <div className="summary-card-heading flex items-center gap-2">
        <span className="summary-card-icon">
          <Icon
            size={23}
            strokeWidth={1.9}
            className="text-brand"
            aria-hidden="true"
          />
        </span>

        <h2 className="font-semibold">
          {title}
        </h2>
      </div>

      <p
        className={
          `summary-card-value text-3xl font-bold mt-4 ${
            highlighted ? 'text-brand' : ''
          }`
        }
      >
        {value}
      </p>

      <p className="text-muted text-sm mt-2">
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

// ============================================
// ENERGY SUMMARY COMPONENT
// ============================================

export function EnergySummaryCards({
  mix,
  bestWindow,
  stationCount = null,
  stationsLoading = false,
  stationsError = false,
}: EnergySummaryCardsProps) {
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

  // ==========================================
  // DISPLAY STATUS
  // ==========================================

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

  // ==========================================
  // SUMMARY CARDS
  // ==========================================

  return (
    <div
      className="dashboard-grid"
      aria-label="Energy and charging overview"
    >
      {/* CLEAN ENERGY TODAY */}

      <SummaryCard
        title="Clean Energy Today"
        icon={Leaf}
        value={formatPercentage(
          today?.cleanEnergyPercentage,
          language,
        )}
        description={todayDescription}
        loading={
          mix.isLoading || mix.isRefreshing
        }
      >
        {today?.status === 'partial' && (
          <p className="text-sm">
            Partial data
            {' — '}
            {formatPercentage(
              today.coveragePercentage,
              language,
              0,
            )}
            {' coverage'}
          </p>
        )}

        {mix.isError && today && (
          <p className="text-muted text-sm">
            Previously loaded data
          </p>
        )}
      </SummaryCard>

      {/* CLEANEST DAY */}

      <SummaryCard
        title="Cleanest Day"
        icon={CalendarDays}
        value={formatPercentage(
          cleanestDay?.cleanEnergyPercentage,
          language,
        )}
        description={cleanestDayDescription}
        loading={
          mix.isLoading || mix.isRefreshing
        }
      >
        {mix.data?.status === 'partial' && (
          <p className="text-sm">
            Based on partial forecast data
          </p>
        )}

        {mix.isError && cleanestDay && (
          <p className="text-muted text-sm">
            Previously loaded forecast
          </p>
        )}
      </SummaryCard>

      {/* BEST CHARGING WINDOW */}

      <SummaryCard
        title="Best Charging Window"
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
              {duration === 1 ? 'hour' : 'hours'}
              {' charging session'}
            </p>
          </>
        )}

        {bestWindow.data?.status === 'partial' && (
          <p className="text-sm mt-2">
            Based on partial forecast data
          </p>
        )}

        {bestWindow.isError && recommendedWindow && (
          <p className="text-muted text-sm">
            Previously loaded recommendation
          </p>
        )}
      </SummaryCard>

      {/* UK CHARGING STATIONS */}

      <SummaryCard
        title="UK Charging Stations"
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
        >
          Explore stations
        </Link>
      </SummaryCard>
    </div>
  );
}
