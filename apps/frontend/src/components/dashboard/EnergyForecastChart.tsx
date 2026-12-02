import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  BarChart3,
  Table2,
  TrendingUp,
  Info,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  formatDate,
  formatPercentage,
} from '../../utils/formatters';

import {
  ENERGY_STATUS_LABELS,
} from '../../types/energy.types';

import type {
  EnergyMixResponse,
} from '../../types/energy.types';

import type {
  EnergyQueryResult,
} from '../../hooks/useEnergy';

// ============================================
// GREENCHARGE UK
// Lightweight Energy Forecast Chart
// ============================================

interface EnergyForecastChartProps {
  mix: EnergyQueryResult<EnergyMixResponse>;
}

// ============================================
// FORECAST COMPONENT
// ============================================

export function EnergyForecastChart({
  mix,
}: EnergyForecastChartProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    updateEnergyPreferences,
  } = useSettings();

  const language = settings.language;

  const view = settings.energy.defaultView;

  const largeText =
    settings.accessibility.fontScale >= 150;

  const showTable =
    view === 'table' ||
    settings.accessibility.simplifiedInterface ||
    largeText;

  // ==========================================
  // CHART DATA
  // ==========================================

  const chartData =
    (mix.data?.days ?? []).map((day) => {
      const clean =
        day.status === 'unavailable' ||
        day.cleanEnergyPercentage === null ||
        !Number.isFinite(day.cleanEnergyPercentage)
          ? null
          : Math.min(
              100,
              Math.max(0, day.cleanEnergyPercentage),
            );

      return {
        date: day.date,

        label: formatDate(
          day.from,
          language,
        ),

        cleanEnergy: clean,

        otherEnergy:
          clean === null
            ? null
            : 100 - clean,

        coverage: day.coveragePercentage,

        status: day.status,
      };
    });

  const hasAvailableData =
    chartData.some(
      (day) => day.cleanEnergy !== null,
    );

  const incompleteDays =
    chartData.filter(
      (day) => day.status !== 'complete',
    );

  const gridColumns =
    `repeat(${Math.max(1, chartData.length)}, minmax(0, 1fr))`;

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

  return (
    <article
      className="app-card energy-forecast-card p-5"
      aria-busy={
        mix.isLoading || mix.isRefreshing
      }
    >
      {/* HEADER */}

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp
              size={23}
              className="text-brand"
              aria-hidden="true"
            />

            <h2 className="text-lg font-bold"><GreenChargeTranslatedText text={"Three-day Energy Forecast"} fallback={"Three-day Energy Forecast"} /></h2>
          </div>

          <p className="text-muted text-sm mt-2"><GreenChargeTranslatedText text={"Average daily electricity generation mix across the United Kingdom."} fallback={"Average daily electricity generation mix across the United Kingdom."} /></p>
        </div>

        {/* VIEW CONTROLS */}

        {!settings.accessibility.simplifiedInterface &&
          !largeText && (
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label={greenChargeT("Energy forecast display")}
            >
              <button
                type="button"
                className={
                  view === 'chart'
                    ? 'app-button app-button-primary'
                    : 'app-button'
                }
                aria-pressed={view === 'chart'}
                onClick={() =>
                  updateEnergyPreferences({
                    defaultView: 'chart',
                  })
                }
              >
                <BarChart3
                  size={18}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Chart"} fallback={"Chart"} /></button>

              <button
                type="button"
                className={
                  view === 'table'
                    ? 'app-button app-button-primary'
                    : 'app-button'
                }
                aria-pressed={view === 'table'}
                onClick={() =>
                  updateEnergyPreferences({
                    defaultView: 'table',
                  })
                }
              >
                <Table2
                  size={18}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Table"} fallback={"Table"} /></button>
            </div>
          )}
      </header>

      {/* CENTRED CONTENT AREA */}

      <div className="forecast-card-content flex flex-1 flex-col justify-center min-w-0 gap-5 py-6">

        {/* LOADING STATE */}

        {mix.isLoading && (
          <div
            className="energy-chart-empty"
            role="status"
          >
            <p className="text-muted"><GreenChargeTranslatedText text={"Loading energy forecast..."} fallback={"Loading energy forecast..."} /></p>
          </div>
        )}

        {/* EMPTY STATE */}

        {!mix.isLoading && !hasAvailableData && (
          <div className="energy-chart-empty">
            <p className="text-muted"><GreenChargeTranslatedText text={"Energy forecast unavailable."} fallback={"Energy forecast unavailable."} /></p>

            <button
              type="button"
              className="app-button mt-4"
              onClick={mix.refresh}
              disabled={mix.isRefreshing}
            ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          </div>
        )}

        {/* LIGHTWEIGHT HTML/CSS CHART */}

        {hasAvailableData && !showTable && (
          <div
            className="forecast-visualisation min-w-0"
            aria-hidden="true"
          >
            <div
              className="grid gap-x-3 gap-y-4"
              style={{
                gridTemplateColumns:
                  'auto minmax(0, 1fr)',
              }}
            >

              {/* Y AXIS */}

              <div
                className="relative text-content text-sm font-medium tabular-nums"
                style={{
                  height: '280px',
                  minWidth: '2.75rem',
                }}
              >
                {[100, 75, 50, 25, 0].map(
                  (value) => (
                    <span
                      key={value}
                      className="absolute right-0"
                      style={{
                        top: `${100 - value}%`,
                        transform: 'translateY(-50%)',
                      }}
                    >
                      {value}%
                    </span>
                  ),
                )}
              </div>

              {/* CHART AREA */}

              <div
                className="relative min-w-0"
                style={{
                  height: '280px',
                }}
              >
                {/* GRID LINES */}

                <div className="absolute inset-0 pointer-events-none">
                  {[100, 75, 50, 25, 0].map(
                    (value) => (
                      <div
                        key={value}
                        className="absolute inset-x-0"
                        style={{
                          top: `${100 - value}%`,

                          borderTop:
                            '1px dashed var(--color-line)',
                        }}
                      />
                    ),
                  )}
                </div>

                {/* STACKED BARS */}

                <div
                  className="relative grid h-full gap-2"
                  style={{
                    gridTemplateColumns: gridColumns,
                  }}
                >
                  {chartData.map((day) => (
                    <div
                      key={day.date}
                      className="flex h-full items-end justify-center min-w-0"
                    >
                      {day.cleanEnergy !== null ? (
                        <div
                          className="relative flex flex-col w-full h-full overflow-hidden rounded-lg"
                          style={{
                            maxWidth: '100px',

                            border:
                              '1px solid var(--color-line)',
                          }}
                        >
                          {/* OTHER ENERGY */}

                          <div
                            className="shrink-0"
                            style={{
                              height:
                                `${day.otherEnergy ?? 0}%`,

                              backgroundColor:
                                'var(--energy-gas)',
                            }}
                          />

                          {/* CLEAN ENERGY */}

                          <div
                            className="shrink-0"
                            style={{
                              height:
                                `${day.cleanEnergy}%`,

                              backgroundColor:
                                'var(--energy-wind)',
                            }}
                          />

                          {/* PARTIAL DATA PATTERN */}

                          {day.status === 'partial' && (
                            <div
                              className="absolute inset-0 pointer-events-none"
                              style={{
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, transparent 0px, transparent 8px, rgb(255 255 255 / 30%) 8px, rgb(255 255 255 / 30%) 10px)',
                              }}
                            />
                          )}
                        </div>
                      ) : (
                        <span className="text-muted text-sm"><GreenChargeTranslatedText text={"N/A"} fallback={"N/A"} /></span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* EMPTY AXIS CELL */}

              <div />

              {/* X AXIS LABELS */}

              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: gridColumns,
                }}
              >
                {chartData.map((day) => (
                  <div
                    key={day.date}
                    className="flex flex-col items-center text-center gap-2 min-w-0"
                  >
                    <strong className="text-brand text-xl font-bold tabular-nums">
                      {formatPercentage(
                        day.cleanEnergy,
                        language,
                      )}
                    </strong>

                    <span className="text-content text-base font-semibold">
                      {greenChargeT(day.label)}
                    </span>

                    <span className="text-muted text-sm tabular-nums">
                      {formatPercentage(
                        day.coverage,
                        language,
                        0,
                      )}

                      {<GreenChargeTranslatedText text={"coverage"} fallback={" coverage"} />}
                    </span>

                    {day.status !== 'complete' && (
                      <span className="text-sm font-medium">
                        {day.status === 'partial'
                          ? greenChargeT("Partial forecast")
                          : greenChargeT("Unavailable")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* LEGEND */}

            <div className="flex flex-wrap items-center justify-center gap-5 mt-6">
              <div className="flex items-center gap-2 text-base font-medium">
                <span
                  className="rounded-sm shrink-0"
                  style={{
                    width: '16px',
                    height: '16px',

                    backgroundColor:
                      'var(--energy-wind)',
                  }}
                /><GreenChargeTranslatedText text={"Clean energy"} fallback={"Clean energy"} /></div>

              <div className="flex items-center gap-2 text-base font-medium">
                <span
                  className="rounded-sm shrink-0"
                  style={{
                    width: '16px',
                    height: '16px',

                    backgroundColor:
                      'var(--energy-gas)',
                  }}
                /><GreenChargeTranslatedText text={"Other energy"} fallback={"Other energy"} /></div>
            </div>
          </div>
        )}

        {/* ACCESSIBLE DATA TABLE */}

        {chartData.length > 0 && (
          <div
            className={
              showTable
                ? 'energy-table-container'
                : 'sr-only'
            }
          >
            <table className="energy-data-table w-full text-base">
              <caption className="sr-only"><GreenChargeTranslatedText text={"Three-day electricity generation forecast"} fallback={"Three-day electricity generation forecast"} /></caption>

              <thead>
                <tr>
                  <th scope="col"><GreenChargeTranslatedText text={"Date"} fallback={"Date"} /></th>

                  <th scope="col"><GreenChargeTranslatedText text={"Clean energy"} fallback={"Clean energy"} /></th>

                  <th scope="col"><GreenChargeTranslatedText text={"Other energy"} fallback={"Other energy"} /></th>

                  <th scope="col"><GreenChargeTranslatedText text={"Coverage"} fallback={"Coverage"} /></th>

                  <th scope="col"><GreenChargeTranslatedText text={"Data status"} fallback={"Data status"} /></th>
                </tr>
              </thead>

              <tbody>
                {chartData.map((day) => (
                  <tr key={day.date}>
                    <th scope="row">
                      {greenChargeT(day.label)}
                    </th>

                    <td className="font-semibold text-brand">
                      {formatPercentage(
                        day.cleanEnergy,
                        language,
                      )}
                    </td>

                    <td>
                      {formatPercentage(
                        day.otherEnergy,
                        language,
                      )}
                    </td>

                    <td>
                      {formatPercentage(
                        day.coverage,
                        language,
                        0,
                      )}
                    </td>

                    <td>
                      {ENERGY_STATUS_LABELS[day.status]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* FORECAST AVAILABILITY */}

      {incompleteDays.length > 0 && (
        <div
          className="status-message status-info mt-2"
          role="note"
        >
          <Info
            size={21}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Forecast availability"} fallback={"Forecast availability"} /></p>

            {incompleteDays.map((day) => (
              <p
                key={day.date}
                className="text-sm mt-1"
              >
                {greenChargeT(day.label)}
                {': '}

                {day.status === 'unavailable'
                  ? greenChargeT("Forecast currently unavailable.")
                  : (
                    <>
                      {formatPercentage(
                        day.coverage,
                        language,
                        0,
                      )}

                      {<GreenChargeTranslatedText text={"of forecast intervals available."} fallback={" of forecast intervals available."} />}
                    </>
                  )}
              </p>
            ))}

            <p className="text-sm mt-2"><GreenChargeTranslatedText text={"Forecasts may become more complete as the provider publishes updates. Energy shares are calculated using available intervals."} fallback={"Forecasts may become more complete as the provider publishes updates. Energy shares are calculated using available intervals."} /></p>
          </div>
        </div>
      )}

      {/* ACTUAL REFRESH ERROR */}

      {mix.isError && mix.data && (
        <p className="status-message status-warning mt-4"><GreenChargeTranslatedText text={"Refresh failed. Previously loaded forecast data is displayed."} fallback={"Refresh failed. Previously loaded forecast data is displayed."} /></p>
      )}

      {/* ENERGY CLASSIFICATION */}

      <p className="text-muted text-sm mt-4"><GreenChargeTranslatedText text={"Clean energy includes wind, solar, hydro, biomass and nuclear generation."} fallback={"Clean energy includes wind, solar, hydro, biomass and nuclear generation."} /></p>
    </article>
  );
}
