import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useId, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CarFront,
  CheckCircle2,
  Info,
  RotateCcw,
  Save,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  loadVehiclePreferences,
  saveVehiclePreferences,
  resetVehiclePreferences,
  validateVehiclePreferences,
  hasSavedVehiclePreferences,
  VEHICLE_LIMITS,
} from '../../utils/vehicle.storage';

import type {
  VehiclePreferences as VehiclePreferencesData,
} from '../../utils/vehicle.storage';

type NumericField = Exclude<
  keyof VehiclePreferencesData,
  'vehicleName'
>;

type VehicleForm = Record<
  keyof VehiclePreferencesData,
  string
>;

interface VehicleField {
  key: NumericField;
  label: string;
  description: string;
  unit: string;
  step: number;
}

const VEHICLE_FIELDS: readonly VehicleField[] = [
  {
    key: 'batteryCapacityKwh',
    label: 'Battery capacity',
    description: 'Usable battery capacity of your vehicle.',
    unit: 'kWh',
    step: 0.1,
  },
  {
    key: 'consumptionKwhPer100Km',
    label: 'Average energy consumption',
    description: 'Expected electricity consumption while driving.',
    unit: 'kWh/100 km',
    step: 0.1,
  },
  {
    key: 'maximumChargingPowerKw',
    label: 'Maximum charging power',
    description: 'Maximum charging power supported by your vehicle.',
    unit: 'kW',
    step: 1,
  },
  {
    key: 'chargingEfficiencyPercentage',
    label: 'Charging efficiency',
    description: 'Percentage of supplied electricity stored in the battery.',
    unit: '%',
    step: 0.1,
  },
  {
    key: 'minimumArrivalSocPercentage',
    label: 'Minimum arrival battery level',
    description: 'Preferred battery reserve when reaching your destination.',
    unit: '%',
    step: 1,
  },
  {
    key: 'targetChargingSocPercentage',
    label: 'Target charging level',
    description: 'Preferred battery level after a charging stop.',
    unit: '%',
    step: 1,
  },
];

function toForm(
  preferences: VehiclePreferencesData,
): VehicleForm {
  return {
    vehicleName: preferences.vehicleName,
    batteryCapacityKwh:
      String(preferences.batteryCapacityKwh),
    consumptionKwhPer100Km:
      String(preferences.consumptionKwhPer100Km),
    maximumChargingPowerKw:
      String(preferences.maximumChargingPowerKw),
    chargingEfficiencyPercentage:
      String(preferences.chargingEfficiencyPercentage),
    minimumArrivalSocPercentage:
      String(preferences.minimumArrivalSocPercentage),
    targetChargingSocPercentage:
      String(preferences.targetChargingSocPercentage),
  };
}

function parseNumber(value: string): number {
  return value.trim() === ''
    ? Number.NaN
    : Number(value);
}

function fromForm(
  form: VehicleForm,
): VehiclePreferencesData {
  return {
    vehicleName: form.vehicleName.trim(),
    batteryCapacityKwh:
      parseNumber(form.batteryCapacityKwh),
    consumptionKwhPer100Km:
      parseNumber(form.consumptionKwhPer100Km),
    maximumChargingPowerKw:
      parseNumber(form.maximumChargingPowerKw),
    chargingEfficiencyPercentage:
      parseNumber(form.chargingEfficiencyPercentage),
    minimumArrivalSocPercentage:
      parseNumber(form.minimumArrivalSocPercentage),
    targetChargingSocPercentage:
      parseNumber(form.targetChargingSocPercentage),
  };
}

export function VehiclePreferences() {
  const greenChargeT = useGreenChargeTranslation();

  const id = useId();
  const { settings } = useSettings();

  const [form, setForm] = useState<VehicleForm>(
    () => toForm(loadVehiclePreferences()),
  );

  const [savedForm, setSavedForm] = useState<VehicleForm>(
    () => toForm(loadVehiclePreferences()),
  );

  const [hasSaved, setHasSaved] = useState(
    hasSavedVehiclePreferences,
  );

  const [confirmReset, setConfirmReset] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const preferences = fromForm(form);
  const issues = validateVehiclePreferences(preferences);

  const dirty =
    JSON.stringify(form) !== JSON.stringify(savedForm);

  const singleColumn =
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  const valid = issues.length === 0;

  const estimatedRangeKm = valid
    ? preferences.batteryCapacityKwh /
      preferences.consumptionKwhPer100Km * 100
    : null;

  const estimatedRange =
    estimatedRangeKm === null
      ? null
      : settings.distanceUnit === 'km'
        ? estimatedRangeKm
        : estimatedRangeKm / 1.609344;

  const rangeUnit =
    settings.distanceUnit === 'km' ? 'km' : 'mi';

  const locale =
    {
      en: 'en-GB',
      pl: 'pl-PL',
      de: 'de-DE',
      fr: 'fr-FR',
      es: 'es-ES',
    }[settings.language];

  function updateField(
    field: keyof VehicleForm,
    value: string,
  ): void {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
    setSuccess('');
    setError('');
    setConfirmReset(false);
  }

  function handleSave(): void {
    setError('');
    setSuccess('');

    if (!valid) {
      setError('Correct the vehicle configuration before saving.');
      return;
    }

    const result = saveVehiclePreferences(preferences);

    if (!result.success) {
      setError(result.error);
      return;
    }

    const nextForm = toForm(result.preferences);

    setForm(nextForm);
    setSavedForm(nextForm);
    setHasSaved(true);
    setConfirmReset(false);
    setSuccess('Vehicle preferences saved successfully.');
  }

  function handleReset(): void {
    const result = resetVehiclePreferences();

    setError('');
    setSuccess('');

    if (!result.success) {
      setError(result.error);
      return;
    }

    const nextForm = toForm(result.preferences);

    setForm(nextForm);
    setSavedForm(nextForm);
    setHasSaved(false);
    setConfirmReset(false);
    setSuccess('Default vehicle preferences restored.');
  }

  function discardChanges(): void {
    setForm({ ...savedForm });
    setError('');
    setSuccess('');
    setConfirmReset(false);
  }

  return (
    <section
      className="app-card flex min-w-0 flex-col gap-5"
      aria-labelledby={`${id}-heading`}
    >
      <div className="flex items-start gap-3">
        <div className="shrink-0 rounded-xl bg-primary/10 p-3 text-brand">
          <CarFront size={24} aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <h2
            id={`${id}-heading`}
            className="text-lg font-semibold"
          ><GreenChargeTranslatedText text={"Electric vehicle preferences"} fallback={"Electric vehicle preferences"} /></h2>

          <p className="mt-2 text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Save your vehicle configuration for journey planning and charging emissions calculations."} fallback={"Save your vehicle configuration for journey planning and charging emissions calculations."} /></p>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface-secondary p-4">
        <p className="text-sm font-semibold"><GreenChargeTranslatedText text={"Configuration status"} fallback={"Configuration status"} /></p>
        <p className="mt-2 text-sm text-muted">
          {dirty
            ? greenChargeT("Unsaved changes")
            : hasSaved
              ? greenChargeT("Custom vehicle preferences saved")
              : greenChargeT("Using demonstration default values")}
        </p>
      </div>

      <form
        noValidate
        className="flex min-w-0 flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          handleSave();
        }}
      >
        <div className="flex flex-col gap-2">
          <label
            htmlFor={`${id}-vehicle-name`}
            className="text-sm font-semibold"
          ><GreenChargeTranslatedText text={"Vehicle name (optional)"} fallback={"Vehicle name (optional)"} /></label>
          <input
            id={`${id}-vehicle-name`}
            type="text"
            className="app-input w-full"
            maxLength={VEHICLE_LIMITS.maximumVehicleNameLength}
            placeholder={greenChargeT("My electric vehicle")}
            value={form.vehicleName}
            onChange={(event) => {
              updateField('vehicleName', event.target.value);
            }}
          />
        </div>

        <div
          className={
            singleColumn
              ? 'grid grid-cols-1 gap-4'
              : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
          }
        >
          {VEHICLE_FIELDS.map((field) => {
            const limits = VEHICLE_LIMITS[field.key];
            const inputId = `${id}-${field.key}`;
            const value = parseNumber(form[field.key]);

            const invalid =
              !Number.isFinite(value) ||
              value < limits.min ||
              value > limits.max;

            return (
              <div
                key={field.key}
                className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4"
              >
                <label
                  htmlFor={inputId}
                  className="text-sm font-semibold"
                >
                  {greenChargeT(field.label)} ({field.unit})
                </label>

                <p
                  id={`${inputId}-description`}
                  className="text-xs leading-relaxed text-muted"
                >
                  {greenChargeT(field.description)}
                  {' '}<GreenChargeTranslatedText text={"Range:"} fallback={"Range: "} />{limits.min}–{limits.max}.
                </p>

                <input
                  id={inputId}
                  type="number"
                  inputMode="decimal"
                  className="app-input w-full"
                  min={limits.min}
                  max={limits.max}
                  step={field.step}
                  value={form[field.key]}
                  aria-invalid={invalid}
                  aria-describedby={`${inputId}-description`}
                  onChange={(event) => {
                    updateField(field.key, event.target.value);
                  }}
                />
              </div>
            );
          })}
        </div>

        {estimatedRange !== null && (
          <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5">
            <div className="flex items-center gap-2 text-brand">
              <BatteryCharging
                size={22}
                aria-hidden="true"
              />
              <h3 className="font-semibold"><GreenChargeTranslatedText text={"Estimated full-battery range"} fallback={"Estimated full-battery range"} /></h3>
            </div>

            <p className="text-3xl font-bold text-brand tabular-nums">
              {new Intl.NumberFormat(locale, {
                maximumFractionDigits: 0,
              }).format(estimatedRange)}
              {' '}
              {rangeUnit}
            </p>

            <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Theoretical range calculated from battery capacity and average energy consumption. Actual range depends on driving conditions, speed, temperature and vehicle efficiency."} fallback={"Theoretical range calculated from battery capacity and average energy consumption. Actual range depends on driving conditions, speed, temperature and vehicle efficiency."} /></p>
          </div>
        )}

        {issues.length > 0 && (
          <div
            role="alert"
            className="status-message status-warning"
          >
            <AlertTriangle
              size={20}
              className="shrink-0"
              aria-hidden="true"
            />

            <div className="flex min-w-0 flex-col gap-2">
              <p className="font-semibold"><GreenChargeTranslatedText text={"Check your vehicle configuration"} fallback={"Check your vehicle configuration"} /></p>

              {issues.map((issue) => (
                <p key={issue} className="text-sm">
                  {issue}
                </p>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="status-message status-danger"
          >
            <AlertTriangle size={20} aria-hidden="true" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="status-message status-success"
          >
            <CheckCircle2 size={20} aria-hidden="true" />
            <p className="text-sm">{success}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            className="app-button-primary min-h-11"
            disabled={!valid || (!dirty && hasSaved)}
          >
            <Save size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Save vehicle preferences"} fallback={"Save vehicle preferences"} /></button>

          {dirty && (
            <button
              type="button"
              className="app-button min-h-11"
              onClick={discardChanges}
            ><GreenChargeTranslatedText text={"Discard changes"} fallback={"Discard changes"} /></button>
          )}

          <button
            type="button"
            className="app-button min-h-11"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Restore default vehicle"} fallback={"Restore default vehicle"} /></button>
        </div>
      </form>

      {confirmReset && (
        <div className="status-message status-warning">
          <AlertTriangle
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="flex min-w-0 flex-col gap-3">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Restore default vehicle configuration?"} fallback={"Restore default vehicle configuration?"} /></p>
            <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"Your saved vehicle preferences and unsaved changes will be replaced with demonstration default values."} fallback={"Your saved vehicle preferences and unsaved changes will be replaced with demonstration default values."} /></p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="app-button-primary"
                onClick={handleReset}
              ><GreenChargeTranslatedText text={"Confirm reset"} fallback={"Confirm reset"} /></button>
              <button
                type="button"
                className="app-button"
                onClick={() => setConfirmReset(false)}
              ><GreenChargeTranslatedText text={"Cancel"} fallback={"Cancel"} /></button>
            </div>
          </div>
        </div>
      )}

      <div className="status-message status-info">
        <Info
          size={20}
          className="shrink-0"
          aria-hidden="true"
        />
        <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"Vehicle preferences are stored only in this browser. Changing them does not modify existing saved journeys or reservations."} fallback={"Vehicle preferences are stored only in this browser. Changing them does not modify existing saved journeys or reservations."} /></p>
      </div>
    </section>
  );
}

export default VehiclePreferences;
