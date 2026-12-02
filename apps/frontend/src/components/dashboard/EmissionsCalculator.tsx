import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';
import { useId, useState } from 'react';

import {
  AlertTriangle,
  BatteryCharging,
  Calculator,
  CalendarDays,
  Cloud,
  Info,
  Leaf,
  RotateCcw,
  Zap,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';
import { loadVehiclePreferences } from '../../utils/vehicle.storage';

import {
  calculateChargingEnergy,
  calculateDailyEmissions,
  compareDailyEmissions,
  findLowestEmissionDay,
  validateChargingEnergyInput,
  EMISSION_FACTORS,
  EMISSIONS_METHODOLOGY,
} from '../../utils/emissions.utils';

import {
  formatFullDate,
  formatNumber,
  formatPercentage,
} from '../../utils/formatters';

import type {
  DailyEnergyMix,
} from '../../types/energy.types';

interface EmissionsCalculatorProps {
  days: readonly DailyEnergyMix[];
  isLoading?: boolean;
  isStale?: boolean;
}

function getInitialValues() {
  const vehicle = loadVehiclePreferences();
  return {
    capacity: String(vehicle.batteryCapacityKwh),
    startingSoc: '20',
    targetSoc: String(vehicle.targetChargingSocPercentage),
    efficiency: String(vehicle.chargingEfficiencyPercentage),
  };
}

const FUEL_LABELS = {
  biomass: 'Biomass',
  coal: 'Coal',
  imports: 'Imports',
  gas: 'Gas',
  nuclear: 'Nuclear',
  other: 'Other',
  hydro: 'Hydroelectric',
  solar: 'Solar',
  wind: 'Wind',
} as const;

export function EmissionsCalculator({
  days,
  isLoading = false,
  isStale = false,
}: EmissionsCalculatorProps) {
  const greenChargeT = useGreenChargeTranslation();

  const id = useId();
  const { settings } = useSettings();
  const language = settings.language;

  const [initialValues] = useState(getInitialValues);
  const [selectedDate, setSelectedDate] = useState('');
  const [capacity, setCapacity] = useState(
    initialValues.capacity,
  );
  const [startingSoc, setStartingSoc] = useState(
    initialValues.startingSoc,
  );
  const [targetSoc, setTargetSoc] = useState(
    initialValues.targetSoc,
  );
  const [efficiency, setEfficiency] = useState(
    initialValues.efficiency,
  );

  const [showFactors, setShowFactors] = useState(false);

  const selectedDay =
    days.find((day) => day.date === selectedDate) ??
    days.find((day) => day.availableIntervals > 0) ??
    days[0] ??
    null;

  const input = {
    batteryCapacityKwh:
      capacity.trim() === '' ? NaN : Number(capacity),
    startingSocPercentage:
      startingSoc.trim() === '' ? NaN : Number(startingSoc),
    targetSocPercentage:
      targetSoc.trim() === '' ? NaN : Number(targetSoc),
    chargingEfficiencyPercentage:
      efficiency.trim() === '' ? NaN : Number(efficiency),
  };

  const issues = validateChargingEnergyInput(input);
  const energy = calculateChargingEnergy(input);

  const estimate =
    selectedDay && energy
      ? calculateDailyEmissions(
          selectedDay,
          energy.gridEnergyKwh,
        )
      : null;

  const comparisons = energy
    ? compareDailyEmissions(days, energy.gridEnergyKwh)
    : [];

  const lowestEmissionDay =
    findLowestEmissionDay(comparisons);

  const hasEstimate =
    estimate !== null &&
    estimate.status !== 'unavailable' &&
    estimate.totalEmissionsKg !== null;

  const singleColumn =
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  const twoColumnClass = singleColumn
    ? 'grid grid-cols-1 gap-4'
    : 'grid grid-cols-1 gap-4 sm:grid-cols-2';

  function number(value: number | null): string {
    return value === null
      ? 'Unavailable'
      : formatNumber(value, language, 2);
  }

  function percentage(value: number | null): string {
    return value === null
      ? 'Unavailable'
      : formatPercentage(value, language, 2);
  }

  function reset(): void {
    const defaults = getInitialValues();
    setCapacity(defaults.capacity);
    setStartingSoc(defaults.startingSoc);
    setTargetSoc(defaults.targetSoc);
    setEfficiency(defaults.efficiency);
    setSelectedDate('');
  }

  return (
    <section
      className="app-card flex min-w-0 flex-col gap-6"
      aria-labelledby={`${id}-heading`}
      aria-busy={isLoading}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="shrink-0 rounded-xl bg-primary/10 p-3 text-brand">
            <Calculator size={24} aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <h2
              id={`${id}-heading`}
              className="text-lg font-semibold"
            ><GreenChargeTranslatedText text={"EV charging emissions calculator"} fallback={"EV charging emissions calculator"} /></h2>

            <p className="mt-2 text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Estimate electricity-related CO₂ emissions using the daily UK electricity generation forecast and your vehicle charging requirements."} fallback={"Estimate electricity-related CO₂ emissions using the daily UK electricity generation forecast and your vehicle charging requirements."} /></p>
          </div>
        </div>

        <button
          type="button"
          className="app-button min-h-11"
          onClick={reset}
        >
          <RotateCcw size={17} aria-hidden="true" /><GreenChargeTranslatedText text={"Reset calculator"} fallback={"Reset calculator"} /></button>
      </div>

      <div className="status-message status-info">
        <Info
          size={20}
          className="shrink-0"
          aria-hidden="true"
        />

        <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"This calculator uses daily average electricity generation percentages and predefined emission factors. Results are estimates, not measured emissions for a specific charging session."} fallback={"This calculator uses daily average electricity generation percentages and predefined emission factors. Results are estimates, not measured emissions for a specific charging session."} /></p>
      </div>

      {isStale && (
        <div role="alert" className="status-message status-warning">
          <AlertTriangle size={19} aria-hidden="true" />
          <p className="text-sm"><GreenChargeTranslatedText text={"Previously retrieved forecast data is being used. The estimate may be outdated."} fallback={"Previously retrieved forecast data is being used. The estimate may be outdated."} /></p>
        </div>
      )}

      <div
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-5'
            : 'grid grid-cols-1 gap-5 xl:grid-cols-2'
        }
      >
        <div className="flex min-w-0 flex-col gap-5 rounded-xl border border-line bg-surface-secondary p-4 sm:p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <BatteryCharging
              size={21}
              className="text-brand"
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Charging configuration"} fallback={"Charging configuration"} /></h3>

          <div className="flex flex-col gap-2">
            <label
              htmlFor={`${id}-date`}
              className="text-sm font-semibold"
            ><GreenChargeTranslatedText text={"Electricity forecast date"} fallback={"Electricity forecast date"} /></label>

            <select
              id={`${id}-date`}
              className="app-select w-full"
              value={selectedDay?.date ?? ''}
              disabled={days.length === 0}
              onChange={(event) => {
                setSelectedDate(event.target.value);
              }}
            >
              {days.length === 0 && (
                <option value="">
                  {isLoading
                    ? greenChargeT("Loading forecast…")
                    : greenChargeT("No forecast available")}
                </option>
              )}

              {days.map((day) => (
                <option key={day.date} value={day.date}>
                  {formatFullDate(day.date, language)}
                  {day.status === 'partial'
                    ? greenChargeT("— Partial forecast")
                    : day.status === 'unavailable'
                      ? greenChargeT("— Unavailable")
                      : ''}
                </option>
              ))}
            </select>
          </div>

          <div className={twoColumnClass}>
            <div className="flex min-w-0 flex-col gap-2">
              <label
                htmlFor={`${id}-capacity`}
                className="text-sm font-semibold"
              ><GreenChargeTranslatedText text={"Battery capacity (kWh)"} fallback={"Battery capacity (kWh)"} /></label>

              <input
                id={`${id}-capacity`}
                className="app-input w-full"
                type="number"
                inputMode="decimal"
                min={1}
                max={500}
                step={0.1}
                value={capacity}
                onChange={(event) => {
                  setCapacity(event.target.value);
                }}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <label
                htmlFor={`${id}-efficiency`}
                className="text-sm font-semibold"
              ><GreenChargeTranslatedText text={"Charging efficiency (%)"} fallback={"Charging efficiency (%)"} /></label>

              <input
                id={`${id}-efficiency`}
                className="app-input w-full"
                type="number"
                inputMode="decimal"
                min={1}
                max={100}
                step={0.1}
                value={efficiency}
                onChange={(event) => {
                  setEfficiency(event.target.value);
                }}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <label
                htmlFor={`${id}-starting`}
                className="text-sm font-semibold"
              ><GreenChargeTranslatedText text={"Starting battery level (%)"} fallback={"Starting battery level (%)"} /></label>

              <input
                id={`${id}-starting`}
                className="app-input w-full"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={1}
                value={startingSoc}
                onChange={(event) => {
                  setStartingSoc(event.target.value);
                }}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <label
                htmlFor={`${id}-target`}
                className="text-sm font-semibold"
              ><GreenChargeTranslatedText text={"Target battery level (%)"} fallback={"Target battery level (%)"} /></label>

              <input
                id={`${id}-target`}
                className="app-input w-full"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={1}
                value={targetSoc}
                onChange={(event) => {
                  setTargetSoc(event.target.value);
                }}
              />
            </div>
          </div>

          {issues.length > 0 && (
            <div role="alert" className="status-message status-warning">
              <AlertTriangle
                size={20}
                className="shrink-0"
                aria-hidden="true"
              />

              <div className="flex min-w-0 flex-col gap-2">
                {issues.map((issue) => (
                  <p key={issue} className="text-sm">
                    {issue}
                  </p>
                ))}
              </div>
            </div>
          )}

          <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Charging efficiency accounts for electricity lost during charging. Battery capacity, target level and efficiency are initialised from vehicle preferences. Changes here do not modify your saved vehicle profile."} fallback={"Charging efficiency accounts for electricity lost during charging. Battery capacity, target level and efficiency are initialised from vehicle preferences. Changes here do not modify your saved vehicle profile."} /></p>

          {energy && (
            <dl className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-sm text-muted"><GreenChargeTranslatedText text={"Energy added to battery"} fallback={"Energy added to battery"} /></dt>

                <dd className="font-semibold tabular-nums">
                  {number(energy.batteryEnergyKwh)} kWh
                </dd>
              </div>

              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-sm text-muted"><GreenChargeTranslatedText text={"Charging losses"} fallback={"Charging losses"} /></dt>

                <dd className="font-semibold tabular-nums">
                  {number(energy.chargingLossKwh)} kWh
                </dd>
              </div>

              <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-3">
                <dt className="font-semibold"><GreenChargeTranslatedText text={"Electricity drawn from grid"} fallback={"Electricity drawn from grid"} /></dt>

                <dd className="font-bold text-brand tabular-nums">
                  {number(energy.gridEnergyKwh)} kWh
                </dd>
              </div>
            </dl>
          )}
        </div>

        <div
          className="flex min-w-0 flex-col gap-5 rounded-xl border border-line p-4 sm:p-5"
          aria-live="polite"
          aria-atomic="true"
        >
          <h3 className="flex items-center gap-2 font-semibold">
            <Cloud
              size={21}
              className="text-brand"
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Estimated charging emissions"} fallback={"Estimated charging emissions"} /></h3>

          {estimate && hasEstimate ? (
            <>
              <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5">
                <p className="text-sm font-medium text-muted"><GreenChargeTranslatedText text={"Total estimated emissions"} fallback={"Total estimated emissions"} /></p>

                <p className="wrap-break-word text-3xl font-bold text-brand tabular-nums sm:text-4xl">
                  {number(estimate.totalEmissionsKg)}
                  {' '}
                  <span className="text-lg">kg CO₂</span>
                </p>

                <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Based on the daily forecast electricity mix for the selected date."} fallback={"Based on the daily forecast electricity mix for the selected date."} /></p>
              </div>

              <dl className={twoColumnClass}>
                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4">
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Carbon intensity"} fallback={"Carbon intensity"} /></dt>

                  <dd className="font-semibold tabular-nums">
                    {number(
                      estimate.carbonIntensityGramsPerKwh,
                    )} gCO₂/kWh
                  </dd>
                </div>

                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4">
                  <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Forecast coverage"} fallback={"Forecast coverage"} /></dt>

                  <dd className="font-semibold tabular-nums">
                    {percentage(estimate.coveragePercentage)}
                  </dd>
                </div>

                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <dt className="flex items-center gap-2 text-xs text-muted">
                    <Leaf size={15} aria-hidden="true" /><GreenChargeTranslatedText text={"Clean energy"} fallback={"Clean energy"} /></dt>

                  <dd className="font-semibold tabular-nums">
                    {number(estimate.cleanEnergyKwh)} kWh
                  </dd>
                </div>

                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line p-4">
                  <dt className="flex items-center gap-2 text-xs text-muted">
                    <Zap size={15} aria-hidden="true" /><GreenChargeTranslatedText text={"Other energy"} fallback={"Other energy"} /></dt>

                  <dd className="font-semibold tabular-nums">
                    {number(estimate.otherEnergyKwh)} kWh
                  </dd>
                </div>
              </dl>

              <p className="text-sm font-medium">
                {estimate.status === 'complete'
                  ? greenChargeT("Based on complete daily forecast data")
                  : greenChargeT("Based on partial daily forecast data")}
              </p>
            </>
          ) : (
            <div className="status-message status-warning">
              <Info size={20} aria-hidden="true" />

              <p className="text-sm">
                {isLoading
                  ? greenChargeT("Waiting for electricity forecast data.")
                  : !energy
                    ? greenChargeT("Enter valid charging parameters to calculate emissions.")
                    : greenChargeT("An emissions estimate is unavailable for the selected date.")}
              </p>
            </div>
          )}

          {estimate && estimate.warnings.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4">
              <p className="text-sm font-semibold"><GreenChargeTranslatedText text={"Estimation notes"} fallback={"Estimation notes"} /></p>

              {estimate.warnings.map((warning) => (
                <p
                  key={warning}
                  className="text-xs leading-relaxed text-muted"
                >
                  {warning}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {estimate && hasEstimate && (
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h3 className="font-semibold"><GreenChargeTranslatedText text={"Emissions by electricity source"} fallback={"Emissions by electricity source"} /></h3>

            <p className="mt-2 text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Electricity consumption and estimated emissions allocated proportionally across the selected daily generation mix."} fallback={"Electricity consumption and estimated emissions allocated proportionally across the selected daily generation mix."} /></p>
          </div>

          <div
            className="overflow-x-auto rounded-xl border border-line"
            tabIndex={0}
            role="region"
            aria-label={greenChargeT("Emissions breakdown table")}
          >
            <table className="w-full border-collapse text-sm">
              <thead className="bg-surface-secondary">
                <tr>
                  <th scope="col" className="p-3 text-left"><GreenChargeTranslatedText text={"Source"} fallback={"Source"} /></th>
                  <th scope="col" className="p-3 text-right"><GreenChargeTranslatedText text={"Mix (%)"} fallback={"Mix (%)"} /></th>
                  <th scope="col" className="p-3 text-right"><GreenChargeTranslatedText text={"Energy (kWh)"} fallback={"Energy (kWh)"} /></th>
                  <th scope="col" className="p-3 text-right"><GreenChargeTranslatedText text={"Factor (g/kWh)"} fallback={"Factor (g/kWh)"} /></th>
                  <th scope="col" className="p-3 text-right">
                    CO₂ (kg)
                  </th>
                </tr>
              </thead>

              <tbody>
                {estimate.breakdown.map((source) => (
                  <tr
                    key={source.fuel}
                    className="border-t border-line"
                  >
                    <th
                      scope="row"
                      className="p-3 text-left font-medium"
                    >
                      <span className="flex items-center gap-2">
                        {source.isClean && (
                          <Leaf
                            size={15}
                            className="shrink-0 text-brand"
                            aria-hidden="true"
                          />
                        )}
                        {FUEL_LABELS[source.fuel]}
                      </span>
                    </th>

                    <td className="p-3 text-right tabular-nums">
                      {percentage(source.percentage)}
                    </td>

                    <td className="p-3 text-right tabular-nums">
                      {number(source.energyKwh)}
                    </td>

                    <td className="p-3 text-right tabular-nums">
                      {number(source.emissionFactorGramsPerKwh)}
                    </td>

                    <td className="p-3 text-right font-medium tabular-nums">
                      {number(source.emissionsKg)}
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot className="border-t border-line bg-surface-secondary font-semibold">
                <tr>
                  <th scope="row" className="p-3 text-left"><GreenChargeTranslatedText text={"Total"} fallback={"Total"} /></th>

                  <td className="p-3 text-right">
                    100%
                  </td>

                  <td className="p-3 text-right tabular-nums">
                    {number(estimate.gridEnergyKwh)}
                  </td>

                  <td className="p-3 text-right tabular-nums">
                    {number(estimate.carbonIntensityGramsPerKwh)}
                  </td>

                  <td className="p-3 text-right text-brand tabular-nums">
                    {number(estimate.totalEmissionsKg)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Contribution to total emissions"} fallback={"Contribution to total emissions"} /></h4>

            {estimate.totalEmissionsGrams === 0 && (
              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"The selected mix produces zero estimated operational emissions under this model."} fallback={"The selected mix produces zero estimated operational emissions under this model."} /></p>
            )}

            {estimate.breakdown
              .filter((source) => source.emissionsGrams > 0)
              .map((source) => (
                <div
                  key={source.fuel}
                  className="flex min-w-0 flex-col gap-2"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-sm">
                      {FUEL_LABELS[source.fuel]}
                    </span>

                    <span className="text-sm font-semibold tabular-nums">
                      {number(source.emissionsKg)} kg
                      {' — '}
                      {percentage(
                        source.emissionsContributionPercentage,
                      )}
                    </span>
                  </div>

                  <div
                    className="h-3 overflow-hidden rounded-full bg-surface-secondary"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${source.emissionsContributionPercentage}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {comparisons.length > 0 && (
        <div className="flex flex-col gap-4 border-t border-line pt-5">
          <div>
            <h3 className="flex items-center gap-2 font-semibold">
              <CalendarDays
                size={20}
                className="text-brand"
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Compare forecast days"} fallback={"Compare forecast days"} /></h3>

            <p className="mt-2 text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Compare estimated emissions for the same electricity consumption on each day. Complete forecasts are prioritised."} fallback={"Compare estimated emissions for the same electricity consumption on each day. Complete forecasts are prioritised."} /></p>
          </div>

          <div
            className={
              singleColumn
                ? 'grid grid-cols-1 gap-3'
                : 'grid grid-cols-1 gap-3 lg:grid-cols-3'
            }
          >
            {comparisons.map((item) => {
              const isLowest =
                item.date === lowestEmissionDay?.date;

              const isSelected =
                item.date === selectedDay?.date;

              return (
                <button
                  key={item.date}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDate(item.date)}
                  className={[
                    'flex min-w-0 flex-col items-start gap-3 rounded-xl border p-4 text-left',
                    'focus-visible:outline-2 focus-visible:outline-offset-2',
                    isSelected
                      ? 'border-primary bg-primary/5'
                      : 'border-line bg-surface-secondary',
                  ].join(' ')}
                >
                  <span className="text-sm font-semibold">
                    {formatFullDate(item.date, language)}
                  </span>

                  <span className="text-xl font-bold tabular-nums">
                    {item.totalEmissionsKg === null
                      ? greenChargeT("Unavailable")
                      : greenChargeT("{{value0}} kg CO₂", { value0: String(number(item.totalEmissionsKg)) })}
                  </span>

                  <span className="text-xs text-muted">
                    {item.carbonIntensityGramsPerKwh === null
                      ? greenChargeT("No intensity estimate")
                      : greenChargeT("{{value0}} gCO₂/kWh", { value0: String(number(item.carbonIntensityGramsPerKwh)) })}
                  </span>

                  <span className="text-xs text-muted">
                    {item.status === 'complete'
                      ? greenChargeT("Complete forecast")
                      : item.status === 'partial'
                        ? greenChargeT("Partial forecast")
                        : greenChargeT("Forecast unavailable")}
                  </span>

                  {isLowest && (
                    <span className="flex items-center gap-2 text-xs font-semibold text-brand">
                      <Leaf size={15} aria-hidden="true" /><GreenChargeTranslatedText text={"Lowest estimate among preferred forecasts"} fallback={"Lowest estimate among preferred forecasts"} /></span>
                  )}

                  {isSelected && (
                    <span className="text-xs font-semibold"><GreenChargeTranslatedText text={"Selected day"} fallback={"Selected day"} /></span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 border-t border-line pt-5">
        <button
          type="button"
          className="app-button min-h-11 self-start"
          aria-expanded={showFactors}
          aria-controls={`${id}-factors`}
          onClick={() => setShowFactors(!showFactors)}
        >
          <Info size={18} aria-hidden="true" />
          {showFactors
            ? greenChargeT("Hide emission factors")
            : greenChargeT("View emission factors and methodology")}
        </button>

        <div
          id={`${id}-factors`}
          hidden={!showFactors}
          className="rounded-xl border border-line bg-surface-secondary p-4"
        >
          <div className="flex flex-col gap-4">
            <h3 className="font-semibold"><GreenChargeTranslatedText text={"Fixed emission factors"} fallback={"Fixed emission factors"} /></h3>

            <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Each electricity source is assigned a fixed carbon emission factor in grams of CO₂ per kilowatt-hour of electricity."} fallback={"Each electricity source is assigned a fixed carbon emission factor in grams of CO₂ per kilowatt-hour of electricity."} /></p>

            <dl className="flex flex-col gap-3">
              {Object.entries(EMISSION_FACTORS).map(
                ([fuel, factor]) => (
                  <div
                    key={fuel}
                    className="flex flex-wrap justify-between gap-2 border-b border-line pb-2"
                  >
                    <dt className="text-sm">
                      {FUEL_LABELS[
                        fuel as keyof typeof FUEL_LABELS
                      ]}
                    </dt>

                    <dd className="text-sm font-semibold tabular-nums">
                      {number(factor)} gCO₂/kWh
                    </dd>
                  </div>
                ),
              )}
            </dl>

            <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Imported electricity and other generation sources use a simplified fixed factor of 300 gCO₂/kWh."} fallback={"Imported electricity and other generation sources use a simplified fixed factor of 300 gCO₂/kWh."} /></p>

            <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Zero-valued factors represent the operational generation assumptions of this model, not zero lifecycle emissions."} fallback={"Zero-valued factors represent the operational generation assumptions of this model, not zero lifecycle emissions."} /></p>

            <div className="rounded-lg border border-line bg-surface p-3">
              <p className="text-sm font-semibold"><GreenChargeTranslatedText text={"Calculation formula"} fallback={"Calculation formula"} /></p>

              <p className="mt-2 wrap-break-word text-sm"><GreenChargeTranslatedText text={"CO₂ (kg) = Σ (grid energy × source share ÷ 100 × emission factor) ÷ 1000"} fallback={"CO₂ (kg) = Σ (grid energy × source share ÷ 100 × emission factor) ÷ 1000"} /></p>
            </div>

            <p className="text-xs leading-relaxed text-muted">
              {EMISSIONS_METHODOLOGY.disclaimer}
            </p>

            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Model version:"} fallback={"Model version: "} />{EMISSIONS_METHODOLOGY.version}
            </p>

            <a
              href={EMISSIONS_METHODOLOGY.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start text-sm font-medium text-brand underline"
            ><GreenChargeTranslatedText text={"UK Carbon Intensity methodology"} fallback={"UK Carbon Intensity methodology"} /></a>
          </div>
        </div>
      </div>
    </section>
  );
}

export default EmissionsCalculator;
