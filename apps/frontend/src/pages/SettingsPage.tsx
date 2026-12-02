import { useAppTranslation as useDynamicAppTranslation } from '../i18n/useAppTranslation';
import { useAppTranslation as useGreenChargeTranslation } from '../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../i18n/TranslatedText';

import { useId, useState } from 'react';
import type { ReactNode } from 'react';

import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Globe2,
  Info,
  MapPin,
  Monitor,
  Palette,
  RotateCcw,
  Settings,
  Shield,
  Zap,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';

import { useSettings } from '../hooks/useSettings';
import { VehiclePreferences } from '../components/settings/VehiclePreferences';

import {
  LANGUAGE_OPTIONS,
  COUNTRY_OPTIONS,
  CHARGING_DURATIONS,
} from '../types/settings.types';

import type {
  ThemeMode,
  SupportedLanguage,
  DistanceUnitPreference,
  ColourVisionMode,
  FontScale,
  MotionPreference,
  ChargingDuration,
  ChargerViewMode,
  EnergyViewMode,
} from '../types/settings.types';

interface SettingsSectionProps {
  title: string;
  description: string;
  icon: LucideIcon;
  children: ReactNode;
}

interface SettingFieldProps {
  label: string;
  description?: string;
  children: ReactNode;
}

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SettingSelectProps<T extends string> {
  label: string;
  description?: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
}

interface SettingToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function SettingsSection({
  title,
  description,
  icon: Icon,
  children,
}: SettingsSectionProps) {
  const id = useId();

  return (
    <section
      className="app-card flex min-w-0 flex-col gap-5"
      aria-labelledby={id}
    >
      <div className="flex items-start gap-3">
        <div className="shrink-0 rounded-xl bg-primary/10 p-3 text-brand">
          <Icon size={24} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-semibold">
            {title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {description}
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        {children}
      </div>
    </section>
  );
}

function SettingField({
  label,
  description,
  children,
}: SettingFieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-3 border-t border-line pt-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-semibold">
          {label}
        </p>
        {description && (
          <p className="text-xs leading-relaxed text-muted">
            {description}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

function SettingSelect<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
}: SettingSelectProps<T>) {
  const dynamicAppT = useDynamicAppTranslation();

  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-2 border-t border-line pt-4">
      <label
        htmlFor={id}
        className="text-sm font-semibold"
      >
        {label}
      </label>
      {description && (
        <p
          id={`${id}-description`}
          className="text-xs leading-relaxed text-muted"
        >
          {description}
        </p>
      )}
      <select
        id={id}
        className="app-select w-full"
        value={value}
        aria-describedby={
          description ? `${id}-description` : undefined
        }
        onChange={(event) => {
          const selected = options.find(
            (option) => option.value === event.target.value,
          );
          if (selected) {
            onChange(selected.value);
          }
        }}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
          >
            {dynamicAppT(option.label)}
          </option>
        ))}
      </select>
    </div>
  );
}

function SettingToggle({
  label,
  description,
  checked,
  onChange,
}: SettingToggleProps) {
  const id = useId();

  return (
    <label
      htmlFor={id}
      className="flex min-h-11 min-w-0 cursor-pointer items-start justify-between gap-4 border-t border-line pt-4"
    >
      <span className="flex min-w-0 flex-col gap-2">
        <span className="text-sm font-semibold">
          {label}
        </span>
        {description && (
          <span
            id={`${id}-description`}
            className="text-xs leading-relaxed text-muted"
          >
            {description}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        aria-describedby={
          description ? `${id}-description` : undefined
        }
        className="mt-1 size-6 shrink-0 cursor-pointer accent-primary"
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
    </label>
  );
}

const THEME_OPTIONS: readonly SelectOption<ThemeMode>[] = [
  { value: 'light', label: 'Light mode' },
  { value: 'dark', label: 'Dark mode' },
  { value: 'system', label: 'Follow system preference' },
];

const DISTANCE_OPTIONS:
  readonly SelectOption<DistanceUnitPreference>[] = [
    { value: 'auto', label: 'Automatic — country default' },
    { value: 'mi', label: 'Miles (mi)' },
    { value: 'km', label: 'Kilometres (km)' },
  ];

const COLOUR_VISION_OPTIONS:
  readonly SelectOption<ColourVisionMode>[] = [
    { value: 'standard', label: 'Standard colours' },
    { value: 'protanopia', label: 'Protanopia' },
    { value: 'deuteranopia', label: 'Deuteranopia' },
    { value: 'tritanopia', label: 'Tritanopia' },
    { value: 'monochrome', label: 'Monochrome' },
  ];

const MOTION_OPTIONS:
  readonly SelectOption<MotionPreference>[] = [
    { value: 'system', label: 'Follow system preference' },
    { value: 'reduced', label: 'Reduced motion' },
    { value: 'standard', label: 'Standard motion' },
  ];

const CHARGER_VIEW_OPTIONS:
  readonly SelectOption<ChargerViewMode>[] = [
    { value: 'map', label: 'Interactive map' },
    { value: 'list', label: 'Station list' },
  ];

const ENERGY_VIEW_OPTIONS:
  readonly SelectOption<EnergyViewMode>[] = [
    { value: 'chart', label: 'Charts' },
    { value: 'table', label: 'Accessible tables' },
  ];

const FONT_OPTIONS: readonly FontScale[] = [
  100, 125, 150, 200,
];

export function SettingsPage() {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const {
    settings,
    resolvedTheme,
    resolvedDistanceUnit,
    storageStatus,
    setTheme,
    setLanguage,
    setDistanceUnit,
    updateAccessibility,
    updateChargerPreferences,
    updateEnergyPreferences,
    resetAccessibility,
    resetSettings,
  } = useSettings();

  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmAccessibilityReset, setConfirmAccessibilityReset] =
    useState(false);
  const [operatorInput, setOperatorInput] = useState('');
  const [operatorError, setOperatorError] = useState('');
  const [message, setMessage] = useState('');

  const accessibility = settings.accessibility;
  const chargerPreferences = settings.chargers;
  const energyPreferences = settings.energy;

  const singleColumn =
    accessibility.simplifiedInterface ||
    accessibility.fontScale >= 150;

  const languageOptions:
    SelectOption<SupportedLanguage>[] =
      LANGUAGE_OPTIONS.map((language) => ({
        value: language.code,
        label: language.nativeName,
      }));

  const preferredOperators =
    chargerPreferences.preferredOperators;

  const country = COUNTRY_OPTIONS.find(
    (option) => option.code === settings.country,
  );

  function addOperator(): void {
    const operator = operatorInput.trim();

    if (operator.length < 2 || operator.length > 100) {
      setOperatorError(
        'Enter an operator name between 2 and 100 characters.',
      );
      return;
    }

    if (
      preferredOperators.some(
        (existing) =>
          existing.toLowerCase() === operator.toLowerCase(),
      )
    ) {
      setOperatorError(
        'This operator is already in your preferences.',
      );
      return;
    }

    updateChargerPreferences({
      preferredOperators: [
        ...preferredOperators,
        operator,
      ],
    });

    setOperatorInput('');
    setOperatorError('');
  }

  function removeOperator(operator: string): void {
    updateChargerPreferences({
      preferredOperators: preferredOperators.filter(
        (existing) => existing !== operator,
      ),
    });
  }

  function restoreDefaults(): void {
    resetSettings();
    setConfirmReset(false);
    setConfirmAccessibilityReset(false);
    setOperatorInput('');
    setOperatorError('');
    setMessage('Application preferences have been reset.');
  }

  function restoreAccessibility(): void {
    resetAccessibility();
    setConfirmAccessibilityReset(false);
    setMessage('Accessibility preferences have been reset.');
  }

  return (
    <div
      className="min-w-0 space-y-6"
      aria-labelledby={headingId}
    >
      <section className="app-hero flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1
              id={headingId}
              className="text-2xl font-bold sm:text-3xl"
            ><GreenChargeTranslatedText text={"Settings"} fallback={"Settings"} /></h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Personalise GreenChargeUK to suit your accessibility needs, charging preferences and preferred application experience."} fallback={"Personalise GreenChargeUK to suit your accessibility needs, charging preferences and preferred application experience."} /></p>
          </div>
          <div className="rounded-2xl border border-primary/20 bg-primary/10 p-5 text-brand">
            <Settings size={42} aria-hidden="true" />
          </div>
        </div>

        <div
          role="status"
          className={`status-message ${
            storageStatus === 'available'
              ? 'status-success'
              : 'status-warning'
          }`}
        >
          {storageStatus === 'available' ? (
            <CheckCircle2
              size={20}
              className="shrink-0"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              size={20}
              className="shrink-0"
              aria-hidden="true"
            />
          )}
          <p className="text-sm leading-relaxed">
            {storageStatus === 'available'
              ? greenChargeT("Preferences are saved automatically in this browser.")
              : greenChargeT("Local storage is unavailable. Preferences may be lost when you close the application.")}
          </p>
        </div>
      </section>

      {message && (
        <div role="status" className="status-message status-info">
          <Info size={20} aria-hidden="true" />
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-sm">{message}</p>
            <button
              type="button"
              className="app-button self-start"
              onClick={() => setMessage('')}
            ><GreenChargeTranslatedText text={"Dismiss"} fallback={"Dismiss"} /></button>
          </div>
        </div>
      )}

      <div
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-5'
            : 'grid grid-cols-1 gap-5 xl:grid-cols-2'
        }
      >
        <SettingsSection
          title={greenChargeT("Appearance")}
          description={greenChargeT("Choose how GreenChargeUK looks on your device.")}
          icon={Palette}
        >
          <SettingSelect
            label={greenChargeT("Application theme")}
            value={settings.theme}
            options={THEME_OPTIONS}
            onChange={setTheme}
          />
          <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-secondary p-4">
            <Monitor
              size={22}
              className="text-brand"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold"><GreenChargeTranslatedText text={"Active theme"} fallback={"Active theme"} /></p>
              <p className="text-sm text-muted">
                {resolvedTheme === 'dark'
                  ? greenChargeT("Dark mode")
                  : greenChargeT("Light mode")}
              </p>
            </div>
          </div>
          <SettingSelect
            label={greenChargeT("Motion preference")}
            description={greenChargeT("Reduce animations and interface transitions.")}
            value={accessibility.motionPreference}
            options={MOTION_OPTIONS}
            onChange={(motionPreference) => {
              updateAccessibility({ motionPreference });
            }}
          />
        </SettingsSection>

        <SettingsSection
          title={greenChargeT("Language and region")}
          description={greenChargeT("Configure language and regional display preferences.")}
          icon={Globe2}
        >
          <SettingSelect
            label={greenChargeT("Application language")}
            value={settings.language}
            options={languageOptions}
            onChange={setLanguage}
          />
          <SettingField
            label={greenChargeT("Supported country")}
            description={greenChargeT("The demonstration currently provides UK charging station and electricity forecast data.")}
          >
            <div className="rounded-lg border border-line bg-surface-secondary p-3 text-sm font-semibold">
              {country?.name ?? greenChargeT("United Kingdom")}
            </div>
          </SettingField>
          <SettingSelect
            label={greenChargeT("Distance units")}
            description={greenChargeT("Choose how road distances are displayed.")}
            value={settings.distanceUnit}
            options={DISTANCE_OPTIONS}
            onChange={setDistanceUnit}
          />
          <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Active distance unit:"} fallback={"Active distance unit:"} />{' '}
            {resolvedDistanceUnit === 'mi'
              ? greenChargeT("Miles")
              : greenChargeT("Kilometres")}
            {' · '}<GreenChargeTranslatedText text={"Time zone: Europe/London"} fallback={"Time zone: Europe/London"} />{' · '}<GreenChargeTranslatedText text={"Currency: GBP"} fallback={"Currency: GBP"} /></p>
        </SettingsSection>

        <SettingsSection
          title={greenChargeT("Visual accessibility")}
          description={greenChargeT("Adjust colours, contrast and text size.")}
          icon={Accessibility}
        >
          <SettingSelect
            label={greenChargeT("Colour vision preference")}
            description={greenChargeT("Adapt interface colours to your visual needs.")}
            value={accessibility.colourVision}
            options={COLOUR_VISION_OPTIONS}
            onChange={(colourVision) => {
              updateAccessibility({ colourVision });
            }}
          />
          <SettingField
            label={greenChargeT("Text size")}
            description={greenChargeT("Increase application text size without removing essential functionality.")}
          >
            <div
              role="group"
              aria-label={greenChargeT("Text size")}
              className="flex flex-wrap gap-2"
            >
              {FONT_OPTIONS.map((fontScale) => (
                <button
                  key={fontScale}
                  type="button"
                  aria-pressed={
                    accessibility.fontScale === fontScale
                  }
                  className={`app-button min-h-11 flex-1 ${
                    accessibility.fontScale === fontScale
                      ? 'border-primary bg-primary/10 text-brand'
                      : ''
                  }`}
                  onClick={() => {
                    updateAccessibility({ fontScale });
                  }}
                >
                  {fontScale}%
                </button>
              ))}
            </div>
          </SettingField>
          <SettingToggle
            label={greenChargeT("High contrast")}
            description={greenChargeT("Increase the contrast of interface elements and boundaries.")}
            checked={accessibility.highContrast}
            onChange={(highContrast) => {
              updateAccessibility({ highContrast });
            }}
          />
          <SettingToggle
            label={greenChargeT("Enhanced text spacing")}
            description={greenChargeT("Increase spacing to improve readability.")}
            checked={accessibility.enhancedTextSpacing}
            onChange={(enhancedTextSpacing) => {
              updateAccessibility({ enhancedTextSpacing });
            }}
          />
          <SettingToggle
            label={greenChargeT("Additional text labels")}
            description={greenChargeT("Show supplementary text labels where available.")}
            checked={accessibility.showTextLabels}
            onChange={(showTextLabels) => {
              updateAccessibility({ showTextLabels });
            }}
          />
          <SettingToggle
            label={greenChargeT("Simplified interface")}
            description={greenChargeT("Reduce decorative elements and prioritise simpler layouts.")}
            checked={accessibility.simplifiedInterface}
            onChange={(simplifiedInterface) => {
              updateAccessibility({ simplifiedInterface });
            }}
          />
          {confirmAccessibilityReset ? (
            <div className="status-message status-warning">
              <AlertTriangle size={20} aria-hidden="true" />
              <div className="flex min-w-0 flex-col gap-3">
                <p className="text-sm"><GreenChargeTranslatedText text={"Restore default accessibility preferences?"} fallback={"Restore default accessibility preferences?"} /></p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="app-button-primary"
                    onClick={restoreAccessibility}
                  ><GreenChargeTranslatedText text={"Restore defaults"} fallback={"Restore defaults"} /></button>
                  <button
                    type="button"
                    className="app-button"
                    onClick={() => {
                      setConfirmAccessibilityReset(false);
                    }}
                  ><GreenChargeTranslatedText text={"Cancel"} fallback={"Cancel"} /></button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="app-button self-start"
              onClick={() => {
                setConfirmAccessibilityReset(true);
              }}
            >
              <RotateCcw size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Reset accessibility preferences"} fallback={"Reset accessibility preferences"} /></button>
          )}
        </SettingsSection>

        <SettingsSection
          title={greenChargeT("Charging preferences")}
          description={greenChargeT("Set your preferred charging duration and data presentation.")}
          icon={Zap}
        >
          <SettingField
            label={greenChargeT("Default charging duration")}
            description={greenChargeT("Used when opening energy optimisation tools.")}
          >
            <div
              role="group"
              aria-label={greenChargeT("Default charging duration")}
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
            >
              {CHARGING_DURATIONS.map(
                (duration: ChargingDuration) => (
                  <button
                    key={duration}
                    type="button"
                    className={`app-button min-h-11 ${
                      energyPreferences.defaultChargingDuration === duration
                        ? 'border-primary bg-primary/10 text-brand'
                        : ''
                    }`}
                    aria-pressed={
                      energyPreferences.defaultChargingDuration === duration
                    }
                    onClick={() => {
                      updateEnergyPreferences({
                        defaultChargingDuration: duration,
                      });
                    }}
                  >
                    <Clock size={16} aria-hidden="true" />
                    {duration}
                    {' '}
                    {duration === 1 ? greenChargeT("hour") : greenChargeT("hours")}
                  </button>
                ),
              )}
            </div>
          </SettingField>
          <SettingSelect
            label={greenChargeT("Energy data presentation")}
            value={energyPreferences.defaultView}
            options={ENERGY_VIEW_OPTIONS}
            onChange={(defaultView) => {
              updateEnergyPreferences({ defaultView });
            }}
          />
          <SettingSelect
            label={greenChargeT("Default charging station view")}
            value={chargerPreferences.defaultView}
            options={CHARGER_VIEW_OPTIONS}
            onChange={(defaultView) => {
              updateChargerPreferences({ defaultView });
            }}
          />
          <div className="status-message status-info">
            <Info size={20} aria-hidden="true" />
            <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"Charging recommendations maximise the forecast clean energy share. Electricity prices and live charging station occupancy are not guaranteed."} fallback={"Charging recommendations maximise the forecast clean energy share. Electricity prices and live charging station occupancy are not guaranteed."} /></p>
          </div>
        </SettingsSection>
      </div>
        <VehiclePreferences />

      <SettingsSection
        title={greenChargeT("Preferred charging operators")}
        description={greenChargeT("Manage preferred charging networks and membership-related preferences.")}
        icon={MapPin}
      >
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            addOperator();
          }}
        >
          <label
            htmlFor={`${headingId}-operator`}
            className="text-sm font-semibold"
          ><GreenChargeTranslatedText text={"Charging operator name"} fallback={"Charging operator name"} /></label>
          <div className="flex flex-wrap gap-3">
            <input
              id={`${headingId}-operator`}
              className="app-input min-w-0 flex-1"
              type="text"
              maxLength={100}
              placeholder={greenChargeT("e.g. bp pulse")}
              value={operatorInput}
              onChange={(event) => {
                setOperatorInput(event.target.value);
                setOperatorError('');
              }}
            />
            <button
              type="submit"
              className="app-button-primary"
              disabled={!operatorInput.trim()}
            ><GreenChargeTranslatedText text={"Add operator"} fallback={"Add operator"} /></button>
          </div>
          {operatorError && (
            <p role="alert" className="text-sm text-danger">
              {operatorError}
            </p>
          )}
        </form>

        {preferredOperators.length === 0 ? (
          <p className="text-sm text-muted"><GreenChargeTranslatedText text={"No preferred charging operators have been added."} fallback={"No preferred charging operators have been added."} /></p>
        ) : (
          <ul className="flex flex-col gap-2">
            {preferredOperators.map((operator) => (
              <li
                key={operator}
                className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-secondary p-3"
              >
                <span className="min-w-0 wrap-break-word text-sm font-semibold">
                  {operator}
                </span>
                <button
                  type="button"
                  className="app-button min-h-11"
                  aria-label={greenChargeT("Remove {{value0}}", { value0: String(operator) })}
                  onClick={() => removeOperator(operator)}
                ><GreenChargeTranslatedText text={"Remove"} fallback={"Remove"} /></button>
              </li>
            ))}
          </ul>
        )}

        <SettingToggle
          label={greenChargeT("Prioritise preferred operators")}
          description={greenChargeT("Use your saved operator preferences in supported charging station searches.")}
          checked={
            chargerPreferences.prioritisePreferredOperators
          }
          onChange={(prioritisePreferredOperators) => {
            updateChargerPreferences({
              prioritisePreferredOperators,
            });
          }}
        />

        <p className="text-xs leading-relaxed text-muted"><GreenChargeTranslatedText text={"Operator preferences do not create or verify a charging network membership or authorisation."} fallback={"Operator preferences do not create or verify a charging network membership or authorisation."} /></p>
      </SettingsSection>

      <SettingsSection
        title={greenChargeT("Privacy and local storage")}
        description={greenChargeT("Understand how your application data is stored.")}
        icon={Shield}
      >
        <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-secondary p-4">
          <Database
            size={23}
            className="shrink-0 text-brand"
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-col gap-3">
            <h3 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Browser-based preferences"} fallback={"Browser-based preferences"} /></h3>
            <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Application preferences and saved journeys are stored locally in your browser. They are not automatically synchronised between devices."} fallback={"Application preferences and saved journeys are stored locally in your browser. They are not automatically synchronised between devices."} /></p>
            <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Demonstration reservations use a locally stored anonymous identifier. Clearing browser storage may permanently remove your access to previously created reservations."} fallback={"Demonstration reservations use a locally stored anonymous identifier. Clearing browser storage may permanently remove your access to previously created reservations."} /></p>
            <p className="text-sm leading-relaxed text-muted"><GreenChargeTranslatedText text={"Location information is used when requested for station discovery and route calculation. The application does not continuously track your location."} fallback={"Location information is used when requested for station discovery and route calculation. The application does not continuously track your location."} /></p>
          </div>
        </div>

        <div className="status-message status-info">
          <Info size={20} aria-hidden="true" />
          <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"Resetting application preferences does not intentionally delete saved journeys or your anonymous reservation identifier."} fallback={"Resetting application preferences does not intentionally delete saved journeys or your anonymous reservation identifier."} /></p>
        </div>
      </SettingsSection>

      <SettingsSection
        title={greenChargeT("Restore default settings")}
        description={greenChargeT("Reset appearance, language, accessibility and charging preferences.")}
        icon={RotateCcw}
      >
        {confirmReset ? (
          <div role="alert" className="status-message status-warning">
            <AlertTriangle
              size={22}
              className="shrink-0"
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col gap-3">
              <p className="font-semibold"><GreenChargeTranslatedText text={"Reset all application preferences?"} fallback={"Reset all application preferences?"} /></p>
              <p className="text-sm leading-relaxed"><GreenChargeTranslatedText text={"Your application preferences will be replaced with the GreenChargeUK default settings. Saved vehicle preferences, journeys and reservations will remain unchanged."} fallback={"Your application preferences will be replaced with the GreenChargeUK default settings. Saved vehicle preferences, journeys and reservations will remain unchanged."} /></p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="app-button-primary"
                  onClick={restoreDefaults}
                ><GreenChargeTranslatedText text={"Confirm reset"} fallback={"Confirm reset"} /></button>
                <button
                  type="button"
                  className="app-button"
                  onClick={() => setConfirmReset(false)}
                ><GreenChargeTranslatedText text={"Cancel"} fallback={"Cancel"} /></button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="app-button self-start"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Reset all preferences"} fallback={"Reset all preferences"} /></button>
        )}
      </SettingsSection>
    </div>
  );
}

export default SettingsPage;
