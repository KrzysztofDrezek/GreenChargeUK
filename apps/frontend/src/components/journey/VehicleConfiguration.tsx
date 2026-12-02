import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useId,
} from 'react';

import {
  Battery,
  BatteryCharging,
  CarFront,
  Gauge,
  Info,
  Plug,
  RotateCcw,
  ShieldCheck,
  Zap,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  JOURNEY_LIMITS,
  JOURNEY_DEFAULTS,
  JOURNEY_CONNECTOR_OPTIONS,
  createDefaultJourneyVehicle,
} from '../../types/journey.types';

import type {
  JourneyVehicle,
  JourneyValidationIssue,
} from '../../types/journey.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface VehicleConfigurationProps {
  vehicle: JourneyVehicle;

  onChange: (
    updates: Partial<JourneyVehicle>,
  ) => void;

  validationIssues?: readonly JourneyValidationIssue[];

  disabled?: boolean;

  compact?: boolean;
}

// ============================================
// DISTANCE CONVERSION
// ============================================

const KM_PER_MILE = 1.609344;

function toDisplayDistance(
  kilometres: number,
  unit: 'mi' | 'km',
): number {
  if (!Number.isFinite(kilometres)) {
    return Number.NaN;
  }

  return unit === 'mi'
    ? Math.round(kilometres / KM_PER_MILE * 10) / 10
    : Math.round(kilometres * 10) / 10;
}

function toKilometres(
  distance: number,
  unit: 'mi' | 'km',
): number {
  return unit === 'mi'
    ? distance * KM_PER_MILE
    : distance;
}

// ============================================
// NUMERIC FIELD
// ============================================

interface NumericFieldProps {
  label: string;

  value: number;

  minimum: number;

  maximum: number;

  step?: number;

  unit: string;

  description?: string;

  error?: string;

  disabled?: boolean;

  onChange: (value: number) => void;
}

function NumericField({
  label,
  value,
  minimum,
  maximum,
  step = 1,
  unit,
  description,
  error,
  disabled = false,
  onChange,
}: NumericFieldProps) {
  const id = useId();

  const descriptionId = `${id}-description`;

  const errorId = `${id}-error`;

  const describedBy = [
    description ? descriptionId : null,

    error ? errorId : null,
  ].filter(Boolean).join(' ');

  return (
    <div className="min-w-0 space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-medium"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          className="app-input w-full"
          style={{
            paddingInlineEnd: '4.5rem',
          }}
          value={
            Number.isFinite(value)
              ? value
              : ''
          }
          min={minimum}
          max={maximum}
          step={step}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={
            describedBy || undefined
          }
          onChange={(event) =>
            onChange(
              event.currentTarget.valueAsNumber,
            )
          }
        />

        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted"
        >
          {unit}
        </span>
      </div>

      {description && (
        <p
          id={descriptionId}
          className="text-xs text-muted"
        >
          {description}
        </p>
      )}

      {error && (
        <p
          id={errorId}
          className="text-sm text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// ============================================
// BATTERY PERCENTAGE FIELD
// ============================================

interface BatteryPercentageFieldProps {
  label: string;

  value: number;

  minimum: number;

  maximum: number;

  description: string;

  error?: string;

  disabled?: boolean;

  onChange: (value: number) => void;
}

function BatteryPercentageField({
  label,
  value,
  minimum,
  maximum,
  description,
  error,
  disabled = false,
  onChange,
}: BatteryPercentageFieldProps) {
  const id = useId();

  const descriptionId = `${id}-description`;

  const errorId = `${id}-error`;

  const sliderValue =
    Number.isFinite(value)
      ? Math.min(
          maximum,

          Math.max(minimum, value),
        )
      : minimum;

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-secondary p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-sm font-medium"
        >
          {label}
        </label>

        <span className="text-lg font-bold tabular-nums">
          {
            Number.isFinite(value)
              ? `${value}%`
              : '—'
          }
        </span>
      </div>

      <input
        id={id}
        type="range"
        min={minimum}
        max={maximum}
        step={1}
        value={sliderValue}
        disabled={disabled}
        aria-valuetext={`${sliderValue}%`}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error
            ? `${descriptionId} ${errorId}`
            : descriptionId
        }
        className="block min-h-11 w-full cursor-pointer accent-primary disabled:cursor-not-allowed"
        onChange={(event) =>
          onChange(
            event.currentTarget.valueAsNumber,
          )
        }
      />

      <div
        className="flex justify-between text-xs text-muted"
        aria-hidden="true"
      >
        <span>{minimum}%</span>

        <span>{maximum}%</span>
      </div>

      <p
        id={descriptionId}
        className="text-xs text-muted"
      >
        {description}
      </p>

      {error && (
        <p
          id={errorId}
          className="text-sm text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// ============================================
// BATTERY PREVIEW
// ============================================

function clampPercentage(
  value: number,
): number {
  return Number.isFinite(value)
    ? Math.max(
        0,

        Math.min(100, value),
      )
    : 0;
}

interface BatteryPreviewProps {
  startingPercentage: number;

  reservePercentage: number;

  targetPercentage: number;
}

function BatteryPreview({
  startingPercentage,
  reservePercentage,
  targetPercentage,
}: BatteryPreviewProps) {
  const starting =
    clampPercentage(startingPercentage);

  const reserve =
    clampPercentage(reservePercentage);

  const target =
    clampPercentage(targetPercentage);

  const isBelowReserve =
    starting < reserve;

  return (
    <div className="space-y-3 rounded-xl border border-line p-4">
      <div className="flex items-center gap-2">
        <Battery
          size={20}
          aria-hidden="true"
        />

        <h3 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Battery configuration"} fallback={"Battery configuration"} /></h3>
      </div>

      <div
        role="img"
        aria-label={
          `Starting charge ${starting} percent. ` +
          `Minimum reserve ${reserve} percent. ` +
          `Charging target ${target} percent.`
        }
        className="relative h-9 overflow-hidden rounded-lg border border-line bg-surface-secondary"
      >
        <div
          className={
            isBelowReserve
              ? 'absolute inset-y-0 left-0 bg-warning'
              : 'absolute inset-y-0 left-0 bg-primary'
          }
          style={{
            width: `${starting}%`,
          }}
        />

        <div
          className="absolute inset-y-0 left-0 border-r-2 border-danger bg-danger/20"
          style={{
            width: `${reserve}%`,

            backgroundImage:
              'repeating-linear-gradient(135deg, transparent 0px, transparent 5px, currentColor 5px, currentColor 6px)',

            color: 'var(--color-danger)',
          }}
        />

        <div
          className="absolute inset-y-0 border-l-2 border-dashed border-content"
          style={{
            left: `${target}%`,

            transform:
              target === 100
                ? 'translateX(-2px)'
                : undefined,
          }}
        />
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3 w-3 rounded-sm bg-primary"
          /><GreenChargeTranslatedText text={"Starting charge:"} fallback={"Starting charge: "} />{starting}%
        </span>

        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3 w-3 rounded-sm border-2 border-danger"
          /><GreenChargeTranslatedText text={"Reserve:"} fallback={"Reserve: "} />{reserve}%
        </span>

        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3 w-3 border-l-2 border-dashed border-content"
          /><GreenChargeTranslatedText text={"Target:"} fallback={"Target: "} />{target}%
        </span>
      </div>

      {isBelowReserve && (
        <div className="status-message status-warning">
          <Info
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"Your starting battery level is below the selected minimum reserve. Charging may be required before starting the journey."} fallback={"Your starting battery level is below the selected minimum reserve. Charging may be required before starting the journey."} /></p>
        </div>
      )}
    </div>
  );
}

// ============================================
// MAIN VEHICLE COMPONENT
// ============================================

export function VehicleConfiguration({
  vehicle,
  onChange,
  validationIssues = [],
  disabled = false,
  compact = false,
}: VehicleConfigurationProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const distanceUnit =
    resolvedDistanceUnit;

  const locale =
    settings.language === 'pl'
      ? 'pl-PL'
      : settings.language === 'de'
        ? 'de-DE'
        : settings.language === 'fr'
          ? 'fr-FR'
          : settings.language === 'es'
            ? 'es-ES'
            : 'en-GB';

  const numberFormatter =
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    });

  const formatNumber = (
    value: number,
  ): string =>
    Number.isFinite(value)
      ? numberFormatter.format(value)
      : '—';

  const getError = (
    field: keyof JourneyVehicle,
  ): string | undefined =>
    validationIssues.find(
      (issue) =>
        issue.field === `vehicle.${field}`,
    )?.message;

  // ==========================================
  // ESTIMATED VEHICLE CONSUMPTION
  // ==========================================

  const validVehicleRange =
    Number.isFinite(vehicle.estimatedRangeKm) &&
    vehicle.estimatedRangeKm > 0;

  const validBatteryCapacity =
    Number.isFinite(vehicle.batteryCapacityKwh) &&
    vehicle.batteryCapacityKwh > 0;

  const consumptionPerKm =
    validVehicleRange && validBatteryCapacity
      ? vehicle.batteryCapacityKwh /
        vehicle.estimatedRangeKm
      : Number.NaN;

  const consumption =
    distanceUnit === 'mi'
      ? consumptionPerKm * KM_PER_MILE * 100
      : consumptionPerKm * 100;

  const usableStartingPercentage =
    Math.max(
      0,

      vehicle.startingSocPercentage -
        vehicle.minimumSocPercentage,
    );

  const startingRange =
    validVehicleRange
      ? vehicle.estimatedRangeKm *
        usableStartingPercentage / 100
      : Number.NaN;

  const startingEnergy =
    vehicle.batteryCapacityKwh *
    vehicle.startingSocPercentage / 100;

  const reserveEnergy =
    vehicle.batteryCapacityKwh *
    vehicle.minimumSocPercentage / 100;

  // ==========================================
  // CONNECTOR SELECTION
  // ==========================================

  const toggleConnector = (
    connector: string,
  ): void => {
    const isSelected =
      vehicle.connectorTypes.includes(
        connector,
      );

    if (isSelected) {
      onChange({
        connectorTypes:
          vehicle.connectorTypes.filter(
            (value) => value !== connector,
          ),
      });

      return;
    }

    if (
      vehicle.connectorTypes.length >=
      JOURNEY_LIMITS.maximumConnectorTypes
    ) {
      return;
    }

    onChange({
      connectorTypes: [
        ...vehicle.connectorTypes,

        connector,
      ],
    });
  };

  const connectorError =
    getError('connectorTypes');

  const connectorErrorId =
    `${headingId}-connectors-error`;

  const singleColumn =
    compact ||
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const fieldGridClass =
    singleColumn
      ? 'grid grid-cols-1 gap-4'
      : 'grid grid-cols-1 gap-4 sm:grid-cols-2';

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

  return (
    <section
      className="app-card min-w-0 space-y-6"
      aria-labelledby={headingId}
    >
      {/* HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <CarFront
              size={24}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-lg font-semibold"
            ><GreenChargeTranslatedText text={"Vehicle configuration"} fallback={"Vehicle configuration"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Configure your electric vehicle to estimate charging requirements along the journey."} fallback={"Configure your electric vehicle to estimate charging requirements along the journey."} /></p>
          </div>
        </div>

        <button
          type="button"
          className="app-button min-h-11"
          disabled={disabled}
          onClick={() =>
            onChange(
              createDefaultJourneyVehicle(),
            )
          }
        >
          <RotateCcw
            size={16}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Reset"} fallback={"Reset"} /></button>
      </div>

      {/* VEHICLE SPECIFICATIONS */}

      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-4"
      >
        <legend className="mb-3 flex items-center gap-2 font-semibold">
          <Gauge
            size={19}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Vehicle specifications"} fallback={"Vehicle specifications"} /></legend>

        <div className={fieldGridClass}>
          <NumericField
            label={greenChargeT("Battery capacity")}
            value={vehicle.batteryCapacityKwh}
            minimum={
              JOURNEY_LIMITS.minimumBatteryCapacityKwh
            }
            maximum={
              JOURNEY_LIMITS.maximumBatteryCapacityKwh
            }
            step={0.1}
            unit="kWh"
            description={greenChargeT("Usable battery capacity.")}
            error={getError('batteryCapacityKwh')}
            disabled={disabled}
            onChange={(batteryCapacityKwh) =>
              onChange({
                batteryCapacityKwh,
              })
            }
          />

          <NumericField
            label={greenChargeT("Estimated full-charge range")}
            value={
              toDisplayDistance(
                vehicle.estimatedRangeKm,

                distanceUnit,
              )
            }
            minimum={
              distanceUnit === 'mi'
                ? Math.ceil(
                    JOURNEY_LIMITS.minimumEstimatedRangeKm /
                      KM_PER_MILE * 10,
                  ) / 10
                : JOURNEY_LIMITS.minimumEstimatedRangeKm
            }
            maximum={
              distanceUnit === 'mi'
                ? Math.floor(
                    JOURNEY_LIMITS.maximumEstimatedRangeKm /
                      KM_PER_MILE * 10,
                  ) / 10
                : JOURNEY_LIMITS.maximumEstimatedRangeKm
            }
            step={0.1}
            unit={distanceUnit}
            description={greenChargeT("Use a realistic driving range rather than the advertised maximum.")}
            error={getError('estimatedRangeKm')}
            disabled={disabled}
            onChange={(range) =>
              onChange({
                estimatedRangeKm:
                  toKilometres(
                    range,

                    distanceUnit,
                  ),
              })
            }
          />

          <NumericField
            label={greenChargeT("Maximum charging power")}
            value={vehicle.maximumChargingPowerKw}
            minimum={
              JOURNEY_LIMITS.minimumVehicleChargingPowerKw
            }
            maximum={
              JOURNEY_LIMITS.maximumVehicleChargingPowerKw
            }
            unit="kW"
            description={greenChargeT("Maximum charging power supported by the vehicle.")}
            error={getError('maximumChargingPowerKw')}
            disabled={disabled}
            onChange={(maximumChargingPowerKw) =>
              onChange({
                maximumChargingPowerKw,
              })
            }
          />

          <NumericField
            label={greenChargeT("Charging efficiency")}
            value={
              vehicle.chargingEfficiencyPercentage ??
              JOURNEY_DEFAULTS.chargingEfficiencyPercentage
            }
            minimum={
              JOURNEY_LIMITS.minimumChargingEfficiencyPercentage
            }
            maximum={
              JOURNEY_LIMITS.maximumChargingEfficiencyPercentage
            }
            unit="%"
            description={greenChargeT("Accounts for estimated energy losses during charging.")}
            error={
              getError(
                'chargingEfficiencyPercentage',
              )
            }
            disabled={disabled}
            onChange={(chargingEfficiencyPercentage) =>
              onChange({
                chargingEfficiencyPercentage,
              })
            }
          />
        </div>
      </fieldset>

      {/* BATTERY SETTINGS */}

      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-4"
      >
        <legend className="mb-3 flex items-center gap-2 font-semibold">
          <BatteryCharging
            size={19}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Battery and charging preferences"} fallback={"Battery and charging preferences"} /></legend>

        <div
          className={
            singleColumn
              ? 'grid grid-cols-1 gap-3'
              : 'grid grid-cols-1 gap-3 lg:grid-cols-3'
          }
        >
          <BatteryPercentageField
            label={greenChargeT("Starting battery")}
            value={vehicle.startingSocPercentage}
            minimum={
              JOURNEY_LIMITS.minimumStartingSocPercentage
            }
            maximum={
              JOURNEY_LIMITS.maximumStartingSocPercentage
            }
            description={greenChargeT("Battery level when you begin the journey.")}
            error={getError('startingSocPercentage')}
            disabled={disabled}
            onChange={(startingSocPercentage) =>
              onChange({
                startingSocPercentage,
              })
            }
          />

          <BatteryPercentageField
            label={greenChargeT("Minimum reserve")}
            value={vehicle.minimumSocPercentage}
            minimum={
              JOURNEY_LIMITS.minimumReservePercentage
            }
            maximum={
              JOURNEY_LIMITS.maximumReservePercentage
            }
            description={greenChargeT("Minimum battery level the planner should maintain.")}
            error={getError('minimumSocPercentage')}
            disabled={disabled}
            onChange={(minimumSocPercentage) =>
              onChange({
                minimumSocPercentage,
              })
            }
          />

          <BatteryPercentageField
            label={greenChargeT("Charging target")}
            value={vehicle.targetSocPercentage}
            minimum={
              JOURNEY_LIMITS.minimumTargetSocPercentage
            }
            maximum={
              JOURNEY_LIMITS.maximumTargetSocPercentage
            }
            description={greenChargeT("Preferred battery level after each charging stop.")}
            error={getError('targetSocPercentage')}
            disabled={disabled}
            onChange={(targetSocPercentage) =>
              onChange({
                targetSocPercentage,
              })
            }
          />
        </div>

        <BatteryPreview
          startingPercentage={
            vehicle.startingSocPercentage
          }
          reservePercentage={
            vehicle.minimumSocPercentage
          }
          targetPercentage={
            vehicle.targetSocPercentage
          }
        />
      </fieldset>

      {/* COMPATIBLE CONNECTORS */}

      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-3"
        aria-describedby={
          connectorError
            ? connectorErrorId
            : undefined
        }
      >
        <legend className="mb-2 flex items-center gap-2 font-semibold">
          <Plug
            size={19}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Compatible connectors"} fallback={"Compatible connectors"} /></legend>

        <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Select all connector types supported by your vehicle. Only compatible charging stations will be considered."} fallback={"Select all connector types supported by your vehicle. Only compatible charging stations will be considered."} /></p>

        <div
          className={
            singleColumn
              ? 'grid grid-cols-1 gap-2'
              : 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'
          }
        >
          {JOURNEY_CONNECTOR_OPTIONS.map(
            (connector) => {
              const selected =
                vehicle.connectorTypes.includes(
                  connector.value,
                );

              return (
                <label
                  key={connector.value}
                  className={[
                    'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border p-3',

                    selected
                      ? 'border-primary bg-primary/10'
                      : 'border-line bg-surface-secondary',

                    disabled
                      ? 'cursor-not-allowed opacity-60'
                      : '',
                  ].join(' ')}
                >
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-primary"
                    checked={selected}
                    disabled={disabled}
                    onChange={() =>
                      toggleConnector(
                        connector.value,
                      )
                    }
                  />

                  <span className="min-w-0 wrap-break-word text-sm font-medium">
                    {greenChargeT(connector.label)}
                  </span>
                </label>
              );
            },
          )}
        </div>

        {connectorError && (
          <p
            id={connectorErrorId}
            className="text-sm text-danger"
          >
            {connectorError}
          </p>
        )}

        <p className="text-xs text-muted">
          {vehicle.connectorTypes.length}
          {' '}<GreenChargeTranslatedText text={"connector types selected"} fallback={"connector types selected"} /></p>
      </fieldset>

      {/* ESTIMATED VEHICLE METRICS */}

      <div className="space-y-4 rounded-xl border border-line bg-surface-secondary p-4">
        <div className="flex items-center gap-2">
          <Zap
            size={20}
            className="text-brand"
            aria-hidden="true"
          />

          <h3 className="font-semibold"><GreenChargeTranslatedText text={"Estimated vehicle performance"} fallback={"Estimated vehicle performance"} /></h3>
        </div>

        <dl className={fieldGridClass}>
          <div>
            <dt className="text-sm text-muted"><GreenChargeTranslatedText text={"Range before reaching reserve"} fallback={"Range before reaching reserve"} /></dt>

            <dd className="mt-1 text-xl font-bold tabular-nums">
              {
                formatNumber(
                  toDisplayDistance(
                    startingRange,

                    distanceUnit,
                  ),
                )
              }
              {' '}
              {distanceUnit}
            </dd>
          </div>

          <div>
            <dt className="text-sm text-muted"><GreenChargeTranslatedText text={"Estimated energy consumption"} fallback={"Estimated energy consumption"} /></dt>

            <dd className="mt-1 text-xl font-bold tabular-nums">
              {formatNumber(consumption)}
              {' '}
              <span className="text-sm font-medium">
                kWh/100 {distanceUnit}
              </span>
            </dd>
          </div>

          <div>
            <dt className="text-sm text-muted"><GreenChargeTranslatedText text={"Starting battery energy"} fallback={"Starting battery energy"} /></dt>

            <dd className="mt-1 text-lg font-semibold tabular-nums">
              {formatNumber(startingEnergy)}
              {' '}
              kWh
            </dd>
          </div>

          <div>
            <dt className="text-sm text-muted"><GreenChargeTranslatedText text={"Reserved battery energy"} fallback={"Reserved battery energy"} /></dt>

            <dd className="mt-1 text-lg font-semibold tabular-nums">
              {formatNumber(reserveEnergy)}
              {' '}
              kWh
            </dd>
          </div>
        </dl>

        <div className="flex items-start gap-2 text-xs text-muted">
          <ShieldCheck
            size={17}
            className="shrink-0"
            aria-hidden="true"
          />

          <p><GreenChargeTranslatedText text={"These estimates use the configured battery capacity and driving range. Actual consumption depends on speed, weather, temperature, terrain and driving behaviour."} fallback={"These estimates use the configured battery capacity and driving range. Actual consumption depends on speed, weather, temperature, terrain and driving behaviour."} /></p>
        </div>
      </div>
    </section>
  );
}

export default VehicleConfiguration;
