import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useState } from 'react';

import {
  SlidersHorizontal,
  RotateCcw,
  Search,
  Star,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  CHARGER_ACCESS_CATEGORIES,
  CHARGER_ACCESS_LABELS,
  CHARGER_ACCESS_COLOURS,
  CHARGER_ACCESS_SYMBOLS,
} from '../../types/charger.types';

import type {
  ChargerAccessCategory,
  ChargerFiltersResponse,
  ChargerSortBy,
  SortDirection,
} from '../../types/charger.types';

import {
  createDefaultChargerFilters,
  countActiveChargerFilters,
} from '../../utils/chargerFilters.utils';

import type {
  ChargerFilterValues,
} from '../../utils/chargerFilters.utils';

// ============================================
// GREENCHARGE UK
// Reusable Charger Filters
// ============================================

interface ChargerFiltersProps {
  values: ChargerFilterValues;
  options: ChargerFiltersResponse | null;
  onChange: (values: ChargerFilterValues) => void;
  isLoading?: boolean;
  disabled?: boolean;
  allowDistanceSorting?: boolean;
}

// ============================================
// FILTER COMPONENT
// ============================================

export default function ChargerFilters({
  values,
  options,
  onChange,
  isLoading = false,
  disabled = false,
  allowDistanceSorting = false,
}: ChargerFiltersProps) {
  const greenChargeT = useGreenChargeTranslation();

  const { settings } = useSettings();

  const [operatorSearch, setOperatorSearch] =
    useState('');

  const activeCount =
    countActiveChargerFilters(values);

  const preferredOperators =
    settings.chargers.preferredOperators;

  const availableOperators =
    [...(options?.operators ?? [])]
      .sort((first, second) =>
        first.operator.localeCompare(
          second.operator,
          settings.language,
        ),
      );

  const visibleOperators =
    availableOperators.filter((item) =>
      item.operator
        .toLowerCase()
        .includes(
          operatorSearch.trim().toLowerCase(),
        ),
    );

  // ==========================================
  // FILTER ACTIONS
  // ==========================================

  function update(
    changes: Partial<ChargerFilterValues>,
  ): void {
    onChange({
      ...values,
      ...changes,
    });
  }

  function toggleOperator(
    operator: string,
  ): void {
    update({
      operators:
        values.operators.includes(operator)
          ? values.operators.filter(
              (item) => item !== operator,
            )
          : [...values.operators, operator],
    });
  }

  function toggleAccessCategory(
    category: ChargerAccessCategory,
  ): void {
    update({
      accessCategories:
        values.accessCategories.includes(category)
          ? values.accessCategories.filter(
              (item) => item !== category,
            )
          : [...values.accessCategories, category],
    });
  }

  function selectPreferredOperators(): void {
    const preferred = new Set(
      preferredOperators.map((operator) =>
        operator.trim().toLowerCase(),
      ),
    );

    const matchingOperators =
      availableOperators
        .filter((item) =>
          preferred.has(
            item.operator.trim().toLowerCase(),
          ),
        )
        .map((item) => item.operator);

    if (matchingOperators.length === 0) {
      return;
    }

    update({
      operators: matchingOperators,
    });
  }

  function resetFilters(): void {
    setOperatorSearch('');

    onChange(
      createDefaultChargerFilters(),
    );
  }

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

  return (
    <section
      className="app-card p-5 flex flex-col gap-5"
      aria-busy={isLoading}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal
            size={22}
            className="text-brand"
            aria-hidden="true"
          />

          <h2 className="text-lg font-bold"><GreenChargeTranslatedText text={"Charger Filters"} fallback={"Charger Filters"} /></h2>

          {activeCount > 0 && (
            <span className="text-brand font-bold">
              ({activeCount})
            </span>
          )}
        </div>

        <button
          type="button"
          className="app-button"
          onClick={resetFilters}
          disabled={disabled}
        >
          <RotateCcw
            size={17}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Reset filters"} fallback={"Reset filters"} /></button>
      </header>

      {isLoading && !options && (
        <p
          className="text-muted"
          role="status"
        ><GreenChargeTranslatedText text={"Loading available filters..."} fallback={"Loading available filters..."} /></p>
      )}

      <fieldset
        disabled={disabled}
        className="flex flex-col gap-6 min-w-0"
      >
        {/* ACCESS CATEGORIES */}

        <fieldset className="flex flex-col gap-3 min-w-0">
          <legend className="font-semibold mb-3"><GreenChargeTranslatedText text={"Access category"} fallback={"Access category"} /></legend>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {CHARGER_ACCESS_CATEGORIES.map(
              (category) => {
                const selected =
                  values.accessCategories.includes(
                    category,
                  );

                const count =
                  options?.accessCategories.find(
                    (item) =>
                      item.category === category,
                  )?.stationCount;

                return (
                  <label
                    key={category}
                    className="flex items-center gap-3 rounded-lg border border-line p-3 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="size-5 accent-primary shrink-0"
                      checked={selected}
                      onChange={() =>
                        toggleAccessCategory(
                          category,
                        )
                      }
                    />

                    <span
                      className="shrink-0 text-lg"
                      aria-hidden="true"
                      style={{
                        color:
                          CHARGER_ACCESS_COLOURS[
                            category
                          ],
                      }}
                    >
                      {CHARGER_ACCESS_SYMBOLS[
                        category
                      ]}
                    </span>

                    <span className="flex-1 min-w-0">
                      {CHARGER_ACCESS_LABELS[
                        category
                      ]}
                    </span>

                    {count !== undefined && (
                      <span className="text-muted text-sm tabular-nums">
                        {count}
                      </span>
                    )}
                  </label>
                );
              },
            )}
          </div>

          <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Select one or more access categories. Leave all unselected to show every category."} fallback={"Select one or more access categories. Leave all unselected to show every category."} /></p>
        </fieldset>

        {/* CHARGING OPERATORS */}

        <fieldset className="flex flex-col gap-3 min-w-0">
          <legend className="font-semibold mb-3"><GreenChargeTranslatedText text={"Charging operators"} fallback={"Charging operators"} /></legend>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="app-button"
              onClick={() =>
                update({ operators: [] })
              }
              aria-pressed={
                values.operators.length === 0
              }
            ><GreenChargeTranslatedText text={"All operators"} fallback={"All operators"} /></button>

            {preferredOperators.length > 0 && (
              <button
                type="button"
                className="app-button"
                onClick={selectPreferredOperators}
                disabled={
                  isLoading ||
                  !availableOperators.some((item) =>
                    preferredOperators.some(
                      (operator) =>
                        operator.trim().toLowerCase() ===
                        item.operator.trim().toLowerCase(),
                    ),
                  )
                }
              >
                <Star
                  size={17}
                  className="text-brand"
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"My preferred operators"} fallback={"My preferred operators"} /></button>
            )}
          </div>

          <label className="flex items-center gap-2">
            <Search
              size={19}
              className="text-muted shrink-0"
              aria-hidden="true"
            />

            <span className="sr-only"><GreenChargeTranslatedText text={"Search charging operators"} fallback={"Search charging operators"} /></span>

            <input
              type="search"
              className="app-input w-full"
              placeholder={greenChargeT("Search operators...")}
              value={operatorSearch}
              onChange={(event) =>
                setOperatorSearch(
                  event.target.value,
                )
              }
            />
          </label>

          <div
            className="rounded-lg border border-line overflow-y-auto p-2"
            style={{
              maxHeight: '16rem',
            }}
            role="group"
            aria-label={greenChargeT("Available charging operators")}
          >
            {visibleOperators.map((item) => (
              <label
                key={item.operator}
                className="flex items-center gap-3 p-3 rounded-md cursor-pointer"
              >
                <input
                  type="checkbox"
                  className="size-5 accent-primary shrink-0"
                  checked={
                    values.operators.includes(
                      item.operator,
                    )
                  }
                  onChange={() =>
                    toggleOperator(item.operator)
                  }
                />

                <span className="flex-1 min-w-0 wrap-break-word">
                  {item.operator}
                </span>

                {preferredOperators.some(
                  (operator) =>
                    operator.trim().toLowerCase() ===
                    item.operator.trim().toLowerCase(),
                ) && (
                  <Star
                    size={15}
                    className="text-brand shrink-0"
                    fill="currentColor"
                    aria-label={greenChargeT("Preferred operator")}
                  />
                )}

                <span className="text-muted text-sm tabular-nums">
                  {item.stationCount}
                </span>
              </label>
            ))}

            {visibleOperators.length === 0 && (
              <p className="text-muted text-sm p-3">
                {isLoading
                  ? greenChargeT("Loading operators...")
                  : greenChargeT("No matching operators.")}
              </p>
            )}
          </div>

          <p
            className="text-muted text-sm"
            role="status"
          >
            {values.operators.length === 0
              ? greenChargeT("All operators included")
              : greenChargeT("{{value0}} operators selected", { value0: String(values.operators.length) })}
          </p>

          {values.operators.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {values.operators.map((operator) => (
                <button
                  key={operator}
                  type="button"
                  className="app-button"
                  aria-label={
                    greenChargeT("Remove {{value0}} filter", { value0: String(operator) })
                  }
                  onClick={() =>
                    toggleOperator(operator)
                  }
                >
                  {operator} ×
                </button>
              ))}
            </div>
          )}
        </fieldset>

        {/* CONNECTORS, POWER AND SORTING */}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">

          <label className="flex flex-col gap-2 min-w-0">
            <span className="font-semibold"><GreenChargeTranslatedText text={"Connector type"} fallback={"Connector type"} /></span>

            <select
              className="app-select w-full"
              value={values.connectorType}
              onChange={(event) =>
                update({
                  connectorType: event.target.value,
                })
              }
            >
              <option value=""><GreenChargeTranslatedText text={"All connector types"} fallback={"All connector types"} /></option>

              {options?.connectorTypes.map(
                (item) => (
                  <option
                    key={item.connectorType}
                    value={item.connectorType}
                  >
                    {item.connectorType}
                    {' '}
                    ({item.stationCount})
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="flex flex-col gap-2 min-w-0">
            <span className="font-semibold"><GreenChargeTranslatedText text={"Minimum charging power"} fallback={"Minimum charging power"} /></span>

            <select
              className="app-select w-full"
              value={values.minPowerKw ?? ''}
              onChange={(event) =>
                update({
                  minPowerKw:
                    event.target.value === ''
                      ? null
                      : Number(event.target.value),
                })
              }
            >
              <option value=""><GreenChargeTranslatedText text={"Any charging power"} fallback={"Any charging power"} /></option>

              {[7, 11, 22, 50, 100, 150, 250, 350]
                .map((power) => (
                  <option
                    key={power}
                    value={power}
                  >
                    {power} kW+
                  </option>
                ))}
            </select>
          </label>

          <label className="flex flex-col gap-2 min-w-0">
            <span className="font-semibold"><GreenChargeTranslatedText text={"Sort results"} fallback={"Sort results"} /></span>

            <select
              className="app-select w-full"
              value={
                `${values.sortBy}:${values.sortDirection}`
              }
              onChange={(event) => {
                const [sortBy, sortDirection] =
                  event.target.value.split(':');

                update({
                  sortBy: sortBy as ChargerSortBy,
                  sortDirection:
                    sortDirection as SortDirection,
                });
              }}
            >
              <option value="name:asc"><GreenChargeTranslatedText text={"Station name A–Z"} fallback={"Station name A–Z"} /></option>

              <option value="name:desc"><GreenChargeTranslatedText text={"Station name Z–A"} fallback={"Station name Z–A"} /></option>

              <option value="operator:asc"><GreenChargeTranslatedText text={"Operator A–Z"} fallback={"Operator A–Z"} /></option>

              <option value="operator:desc"><GreenChargeTranslatedText text={"Operator Z–A"} fallback={"Operator Z–A"} /></option>

              <option value="power:desc"><GreenChargeTranslatedText text={"Highest charging power"} fallback={"Highest charging power"} /></option>

              <option value="power:asc"><GreenChargeTranslatedText text={"Lowest charging power"} fallback={"Lowest charging power"} /></option>

              {allowDistanceSorting && (
                <option value="distance:asc"><GreenChargeTranslatedText text={"Nearest — straight-line distance"} fallback={"Nearest — straight-line distance"} /></option>
              )}
            </select>
          </label>
        </div>
      </fieldset>

      <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Filters can be combined. Access categories do not represent real-time availability."} fallback={"Filters can be combined. Access categories do not represent real-time availability."} /></p>
    </section>
  );
}
