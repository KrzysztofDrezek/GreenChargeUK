import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useState } from 'react';

import {
  PieChart,
  Leaf,
  Info,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  formatDate,
  formatPercentage,
} from '../../utils/formatters';

import {
  ENERGY_FUEL_LABELS,
  ENERGY_FUEL_COLOURS,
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
// Lightweight Energy Mix Chart
// ============================================

interface EnergyMixChartProps {
  mix: EnergyQueryResult<EnergyMixResponse>;
}

interface DonutSegment {
  value: number;
  colour: string;
}

// ============================================
// CSS DONUT GRADIENT
// ============================================

function createDonutGradient(
  segments: readonly DonutSegment[],
): string {
  const validSegments = segments.filter(
    (segment) =>
      Number.isFinite(segment.value) &&
      segment.value > 0,
  );

  const total = validSegments.reduce(
    (sum, segment) => sum + segment.value,
    0,
  );

  if (total <= 0) {
    return 'var(--color-surface-secondary)';
  }

  let position = 0;

  const stops = validSegments.map(
    (segment, index) => {
      const start = position;

      position +=
        (segment.value / total) * 100;

      const end =
        index === validSegments.length - 1
          ? 100
          : position;

      return (
        `${segment.colour} ` +
        `${start}% ${end}%`
      );
    },
  );

  return `conic-gradient(${stops.join(', ')})`;
}

// ============================================
// ENERGY MIX COMPONENT
// ============================================

export function EnergyMixChart({
  mix,
}: EnergyMixChartProps) {
  const { settings } = useSettings();

  const language = settings.language;

  const [selectedDate, setSelectedDate] =
    useState<string | null>(null);

  const days = mix.data?.days ?? [];

  const selectedDay =
    days.find(
      (day) => day.date === selectedDate,
    ) ??
    days[0] ??
    null;

  const showChart =
    settings.energy.defaultView === 'chart' &&
    !settings.accessibility.simplifiedInterface &&
    settings.accessibility.fontScale < 150;

  // ==========================================
  // ENERGY SOURCES
  // ==========================================

  const sources =
    (selectedDay?.sources ?? [])
      .map((source) => ({
        fuel: source.fuel,

        name:
          ENERGY_FUEL_LABELS[source.fuel] ??
          source.fuel,

        value: source.percentage,

        isClean: source.isClean,

        colour:
          ENERGY_FUEL_COLOURS[source.fuel] ??
          'var(--color-muted)',
      }))
      .sort(
        (first, second) =>
          second.value - first.value,
      );

  const hasAvailableData =
    selectedDay !== null &&
    selectedDay.status !== 'unavailable' &&
    sources.some(
      (source) =>
        Number.isFinite(source.value) &&
        source.value > 0,
    );

  const donutBackground =
    createDonutGradient(sources);

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

  return (
    <article
      className="app-card energy-mix-card p-5"
      aria-busy={
        mix.isLoading || mix.isRefreshing
      }
    >
      {/* HEADER */}

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <PieChart
              size={23}
              className="text-brand"
              aria-hidden="true"
            />

            <h2 className="text-lg font-bold"><GreenChargeTranslatedText text={"Energy Mix"} fallback={"Energy Mix"} /></h2>
          </div>

          <p className="text-muted text-sm mt-2"><GreenChargeTranslatedText text={"Electricity generation by energy source."} fallback={"Electricity generation by energy source."} /></p>
        </div>

        {days.length > 0 && (
          <div className="energy-mix-date-selector">
            <label
              htmlFor="energy-mix-date"
              className="sr-only"
            ><GreenChargeTranslatedText text={"Select energy mix date"} fallback={"Select energy mix date"} /></label>

            <select
              id="energy-mix-date"
              className="app-select"
              value={selectedDay?.date ?? ''}
              onChange={(event) =>
                setSelectedDate(event.target.value)
              }
            >
              {days.map((day) => (
                <option
                  key={day.date}
                  value={day.date}
                >
                  {formatDate(
                    day.from,
                    language,
                  )}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {/* LOADING STATE */}

      {mix.isLoading && (
        <div
          className="energy-chart-empty"
          role="status"
        >
          <p className="text-muted"><GreenChargeTranslatedText text={"Loading energy mix..."} fallback={"Loading energy mix..."} /></p>
        </div>
      )}

      {/* UNAVAILABLE STATE */}

      {!mix.isLoading && !hasAvailableData && (
        <div className="energy-chart-empty">
          <p className="text-muted"><GreenChargeTranslatedText text={"Energy mix unavailable for the selected date."} fallback={"Energy mix unavailable for the selected date."} /></p>

          <button
            type="button"
            className="app-button mt-4"
            onClick={mix.refresh}
            disabled={mix.isRefreshing}
          ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
        </div>
      )}

      {/* LIGHTWEIGHT CSS DONUT */}

      {hasAvailableData && showChart && (
        <div
          className="flex justify-center items-center mt-6 mb-4"
          aria-hidden="true"
        >
          <div
            className="relative flex items-center justify-center rounded-full"
            style={{
              width: 'min(280px, 100%)',

              aspectRatio: '1 / 1',

              background: donutBackground,

              border:
                '1px solid var(--color-line)',
            }}
          >
            {/* INNER CIRCLE */}

            <div
              className="absolute rounded-full flex flex-col items-center justify-center text-center"
              style={{
                inset: '17%',

                background:
                  'var(--color-surface)',

                border:
                  '1px solid var(--color-line)',
              }}
            >
              <Leaf
                size={28}
                className="text-brand mb-2"
              />

              <strong
                className="text-brand font-bold tabular-nums"
                style={{
                  fontSize:
                    'clamp(1.25rem, 3vw, 2rem)',

                  lineHeight: 1.2,
                }}
              >
                {formatPercentage(
                  selectedDay?.cleanEnergyPercentage,
                  language,
                )}
              </strong>

              <span className="text-muted text-base font-medium mt-2"><GreenChargeTranslatedText text={"Clean energy"} fallback={"Clean energy"} /></span>
            </div>
          </div>
        </div>
      )}

      {/* TOTAL CLEAN ENERGY */}

      {hasAvailableData && (
        <div className="energy-mix-summary flex flex-wrap items-center justify-between gap-2 mt-4">
          <span className="text-base font-medium"><GreenChargeTranslatedText text={"Total clean energy"} fallback={"Total clean energy"} /></span>

          <strong className="text-brand text-xl tabular-nums">
            {formatPercentage(
              selectedDay?.cleanEnergyPercentage,
              language,
            )}
          </strong>
        </div>
      )}

      {/* ENERGY SOURCE TABLE */}

      {hasAvailableData && (
        <div className="energy-table-container mt-4">
          <table className="energy-data-table energy-mix-table w-full text-base">
            <caption className="sr-only"><GreenChargeTranslatedText text={"Electricity generation by source for"} fallback={"Electricity generation by source for "} />{formatDate(
                selectedDay?.from,
                language,
              )}
            </caption>

            <thead>
              <tr>
                <th scope="col"><GreenChargeTranslatedText text={"Energy source"} fallback={"Energy source"} /></th>

                <th scope="col"><GreenChargeTranslatedText text={"Share"} fallback={"Share"} /></th>

                <th scope="col"><GreenChargeTranslatedText text={"Clean"} fallback={"Clean"} /></th>
              </tr>
            </thead>

            <tbody>
              {sources.map((source) => (
                <tr key={source.fuel}>
                  <th scope="row">
                    <span className="flex items-center gap-2">
                      <span
                        className="energy-source-colour"
                        style={{
                          backgroundColor:
                            source.colour,

                          width: '14px',

                          height: '14px',

                          borderRadius: '3px',

                          flexShrink: 0,
                        }}
                        aria-hidden="true"
                      />

                      <span>
                        {source.name}
                      </span>
                    </span>
                  </th>

                  <td className="font-semibold tabular-nums">
                    {formatPercentage(
                      source.value,
                      language,
                    )}
                  </td>

                  <td>
                    {source.isClean ? (
                      <span className="text-brand font-medium"><GreenChargeTranslatedText text={"Yes"} fallback={"Yes"} /></span>
                    ) : (
                      <span className="text-muted"><GreenChargeTranslatedText text={"No"} fallback={"No"} /></span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* DATA COVERAGE */}

      {selectedDay && (
        <div className="energy-mix-coverage mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted text-sm"><GreenChargeTranslatedText text={"Data coverage"} fallback={"Data coverage"} /></span>

            <strong className="tabular-nums">
              {formatPercentage(
                selectedDay.coveragePercentage,
                language,
                0,
              )}
            </strong>
          </div>

          <p className="text-muted text-sm mt-2">
            {ENERGY_STATUS_LABELS[
              selectedDay.status
            ]}
          </p>
        </div>
      )}

      {/* PARTIAL FORECAST INFORMATION */}

      {selectedDay?.status === 'partial' && (
        <div
          className="status-message status-info mt-4"
          role="note"
        >
          <Info
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <div>
            <p className="font-semibold"><GreenChargeTranslatedText text={"Forecast availability"} fallback={"Forecast availability"} /></p>

            <p className="text-sm mt-1"><GreenChargeTranslatedText text={"The forecast for"} fallback={"The forecast for"} />{' '}
              {formatDate(
                selectedDay.from,
                language,
              )}
              {' '}<GreenChargeTranslatedText text={"is currently"} fallback={"is currently"} />{' '}
              {formatPercentage(
                selectedDay.coveragePercentage,
                language,
                0,
              )}
              {' '}<GreenChargeTranslatedText text={"complete. Energy shares are calculated using available intervals."} fallback={"complete. Energy shares are calculated using available intervals."} /></p>
          </div>
        </div>
      )}

      {/* REFRESH ERROR */}

      {mix.isError && mix.data && (
        <p className="status-message status-warning mt-4"><GreenChargeTranslatedText text={"Refresh failed. Previously loaded energy data is displayed."} fallback={"Refresh failed. Previously loaded energy data is displayed."} /></p>
      )}

      {/* SOURCE */}

      <p className="text-muted text-sm mt-4"><GreenChargeTranslatedText text={"Source: UK Carbon Intensity API."} fallback={"Source: UK Carbon Intensity API."} /></p>
    </article>
  );
}
