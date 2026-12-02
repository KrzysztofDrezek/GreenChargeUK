import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useId,
  useState,
} from 'react';

import {
  Clock,
  Leaf,
  Scale,
  Star,
  SlidersHorizontal,
  Zap,
  Route,
  ShieldCheck,
  Info,
  Search,
  RotateCcw,
  Users,
  LockKeyhole,
  CalendarClock,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  JOURNEY_DEFAULTS,
  JOURNEY_OPTIMISATIONS,
  JOURNEY_OPTIMISATION_LABELS,
  JOURNEY_OPTIMISATION_DESCRIPTIONS,
  JOURNEY_CORRIDOR_OPTIONS,
  JOURNEY_DETOUR_OPTIONS,
  JOURNEY_POWER_OPTIONS,
  JOURNEY_GREEN_WAITING_OPTIONS,
  createDefaultJourneyPreferences,
} from '../../types/journey.types';

import type {
  JourneyPreferences as JourneyPreferencesValues,
  JourneyOptimisation,
  JourneyValidationIssue,
} from '../../types/journey.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface JourneyOperatorOption {
  operator: string;

  stationCount: number;
}

export interface JourneyPreferencesProps {
  preferences: JourneyPreferencesValues;

  maximumVehicleChargingPowerKw: number;

  operators?: readonly JourneyOperatorOption[];

  operatorsLoading?: boolean;

  operatorsError?: boolean;

  validationIssues?: readonly JourneyValidationIssue[];

  onChange: (
    updates: Partial<JourneyPreferencesValues>,
  ) => void;

  disabled?: boolean;

  compact?: boolean;
}

// ============================================
// CONFIGURATION
// ============================================

const KM_PER_MILE = 1.609344;

const MAXIMUM_PREFERRED_OPERATORS = 50;

const OPTIMISATION_ICONS = {
  fastest: Clock,

  greenest: Leaf,

  balanced: Scale,

  preferred_operators: Star,
} as const;

// ============================================
// SELECT FIELD
// ============================================

interface NumericSelectProps {
  label: string;

  value: number;

  options: readonly number[];

  formatOption: (value: number) => string;

  onChange: (value: number) => void;

  description?: string;

  error?: string;

  disabled?: boolean;
}

function NumericSelect({
  label,
  value,
  options,
  formatOption,
  onChange,
  description,
  error,
  disabled = false,
}: NumericSelectProps) {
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

      <select
        id={id}
        className="app-select w-full min-w-0"
        value={value}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={
          describedBy || undefined
        }
        onChange={(event) =>
          onChange(
            Number(
              event.currentTarget.value,
            ),
          )
        }
      >
        {options.map((option) => (
          <option
            key={option}
            value={option}
          >
            {formatOption(option)}
          </option>
        ))}
      </select>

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
// BOOLEAN PREFERENCE
// ============================================

interface PreferenceCheckboxProps {
  title: string;

  description: string;

  checked: boolean;

  onChange: (checked: boolean) => void;

  disabled?: boolean;
}

function PreferenceCheckbox({
  title,
  description,
  checked,
  onChange,
  disabled = false,
}: PreferenceCheckboxProps) {
  const id = useId();

  const descriptionId =
    `${id}-description`;

  return (
    <div
      className={[
        'rounded-xl border p-3',

        checked
          ? 'border-primary bg-primary/10'
          : 'border-line bg-surface-secondary',

        disabled
          ? 'opacity-60'
          : '',
      ].join(' ')}
    >
      <label
        htmlFor={id}
        className="flex min-h-11 cursor-pointer items-center gap-3"
      >
        <input
          id={id}
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-primary"
          checked={checked}
          disabled={disabled}
          aria-describedby={descriptionId}
          onChange={(event) =>
            onChange(
              event.currentTarget.checked,
            )
          }
        />

        <span className="text-sm font-medium">
          {title}
        </span>
      </label>

      <p
        id={descriptionId}
        className="text-xs text-muted"
      >
        {description}
      </p>
    </div>
  );
}

// ============================================
// OPTIMISATION SELECTOR
// ============================================

interface OptimisationSelectorProps {
  value: JourneyOptimisation;

  onChange: (
    value: JourneyOptimisation,
  ) => void;

  disabled: boolean;

  singleColumn: boolean;
}

function OptimisationSelector({
  value,
  onChange,
  disabled,
  singleColumn,
}: OptimisationSelectorProps) {
  const groupName = useId();

  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 space-y-3"
    >
      <legend className="mb-2 font-semibold"><GreenChargeTranslatedText text={"Journey optimisation"} fallback={"Journey optimisation"} /></legend>

      <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Choose which factors should receive priority when planning your journey."} fallback={"Choose which factors should receive priority when planning your journey."} /></p>

      <div
        className={
          singleColumn
            ? 'grid grid-cols-1 gap-3'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
        }
      >
        {JOURNEY_OPTIMISATIONS.map(
          (optimisation) => {
            const Icon =
              OPTIMISATION_ICONS[optimisation];

            const selected =
              value === optimisation;

            return (
              <label
                key={optimisation}
                className={[
                  'flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-4',

                  selected
                    ? 'border-primary bg-primary/10'
                    : 'border-line bg-surface-secondary',

                  disabled
                    ? 'cursor-not-allowed opacity-60'
                    : '',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name={groupName}
                  value={optimisation}
                  checked={selected}
                  disabled={disabled}
                  className="mt-1 h-5 w-5 shrink-0 accent-primary"
                  onChange={() =>
                    onChange(optimisation)
                  }
                />

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Icon
                      size={20}
                      className={
                        selected
                          ? 'text-brand'
                          : 'text-muted'
                      }
                      aria-hidden="true"
                    />

                    <span className="font-semibold">
                      {
                        JOURNEY_OPTIMISATION_LABELS[
                          optimisation
                        ]
                      }
                    </span>
                  </div>

                  <p className="text-xs text-muted">
                    {
                      JOURNEY_OPTIMISATION_DESCRIPTIONS[
                        optimisation
                      ]
                    }
                  </p>
                </div>
              </label>
            );
          },
        )}
      </div>
    </fieldset>
  );
}

// ============================================
// PREFERRED OPERATORS
// ============================================

interface OperatorSelectorProps {
  operators: readonly JourneyOperatorOption[];

  selectedOperators: readonly string[];

  onChange: (operators: string[]) => void;

  loading: boolean;

  error: boolean;

  disabled: boolean;

  validationError?: string;
}

function OperatorSelector({
  operators,
  selectedOperators,
  onChange,
  loading,
  error,
  disabled,
  validationError,
}: OperatorSelectorProps) {
  const greenChargeT = useGreenChargeTranslation();

  const id = useId();

  const [search, setSearch] = useState('');

  const [showAll, setShowAll] =
    useState(false);

  const normalise = (
    value: string,
  ): string =>
    value.trim().toLocaleLowerCase('en-GB');

  const selectedSet = new Set(
    selectedOperators.map(normalise),
  );

  const searchTerm =
    normalise(search);

  const mergedOperators = new Map<
    string,
    JourneyOperatorOption
  >();

  for (const option of operators) {
    const key =
      normalise(option.operator);

    if (key) {
      mergedOperators.set(key, option);
    }
  }

  // Preserve selected operators even when
  // the current catalogue is unavailable.

  for (const operator of selectedOperators) {
    const key = normalise(operator);

    if (
      key &&
      !mergedOperators.has(key)
    ) {
      mergedOperators.set(key, {
        operator,

        stationCount: 0,
      });
    }
  }

  const filteredOperators = [
    ...mergedOperators.values(),
  ]
    .filter((option) =>
      normalise(option.operator)
        .includes(searchTerm),
    )
    .sort((first, second) => {
      const firstSelected =
        selectedSet.has(
          normalise(first.operator),
        );

      const secondSelected =
        selectedSet.has(
          normalise(second.operator),
        );

      if (
        firstSelected !== secondSelected
      ) {
        return firstSelected ? -1 : 1;
      }

      return first.operator.localeCompare(
        second.operator,

        'en-GB',
      );
    });

  const visibleOperators =
    showAll
      ? filteredOperators
      : filteredOperators.slice(0, 12);

  const toggleOperator = (
    operator: string,
  ): void => {
    const key = normalise(operator);

    if (selectedSet.has(key)) {
      onChange(
        selectedOperators.filter(
          (value) =>
            normalise(value) !== key,
        ),
      );

      return;
    }

    if (
      selectedOperators.length >=
      MAXIMUM_PREFERRED_OPERATORS
    ) {
      return;
    }

    onChange([
      ...selectedOperators,

      operator,
    ]);
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold"><GreenChargeTranslatedText text={"Preferred charging operators"} fallback={"Preferred charging operators"} /></h3>

        <span className="text-sm text-muted">
          {selectedOperators.length}
          {' '}<GreenChargeTranslatedText text={"selected"} fallback={"selected"} /></span>
      </div>

      <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Select charging networks you prefer to use. Available operators are based on the charging station catalogue."} fallback={"Select charging networks you prefer to use. Available operators are based on the charging station catalogue."} /></p>

      {selectedOperators.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedOperators.map(
            (operator) => (
              <button
                key={operator}
                type="button"
                className="app-button min-h-11 max-w-full border-primary bg-primary/10"
                disabled={disabled}
                aria-label={
                  greenChargeT("Remove preferred operator {{value0}}", { value0: String(operator) })
                }
                onClick={() =>
                  toggleOperator(operator)
                }
              >
                <Star
                  size={15}
                  className="shrink-0 text-brand"
                  aria-hidden="true"
                />

                <span className="min-w-0 wrap-break-word">
                  {operator}
                </span>

                <span aria-hidden="true">
                  ×
                </span>
              </button>
            ),
          )}

          <button
            type="button"
            className="app-button min-h-11"
            disabled={disabled}
            onClick={() =>
              onChange([])
            }
          ><GreenChargeTranslatedText text={"Clear selection"} fallback={"Clear selection"} /></button>
        </div>
      )}

      <div className="space-y-2">
        <label
          htmlFor={id}
          className="block text-sm font-medium"
        ><GreenChargeTranslatedText text={"Search operators"} fallback={"Search operators"} /></label>

        <div className="relative">
          <Search
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />

          <input
            id={id}
            type="search"
            className="app-input w-full"
            style={{
              paddingInlineStart: '2.5rem',
            }}
            placeholder={greenChargeT("Search charging networks")}
            value={search}
            disabled={disabled}
            onChange={(event) => {
              setSearch(
                event.currentTarget.value,
              );

              setShowAll(false);
            }}
          />
        </div>
      </div>

      {loading && (
        <p
          role="status"
          className="text-sm text-muted"
        ><GreenChargeTranslatedText text={"Loading charging operators…"} fallback={"Loading charging operators…"} /></p>
      )}

      {error && (
        <div className="status-message status-warning">
          <Info
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"The operator catalogue could not be loaded. Existing selections remain available."} fallback={"The operator catalogue could not be loaded. Existing selections remain available."} /></p>
        </div>
      )}

      {visibleOperators.length > 0 && (
        <fieldset
          disabled={disabled}
          className="min-w-0 space-y-2"
        >
          <legend className="sr-only"><GreenChargeTranslatedText text={"Available charging operators"} fallback={"Available charging operators"} /></legend>

          {visibleOperators.map(
            (option) => {
              const selected =
                selectedSet.has(
                  normalise(option.operator),
                );

              return (
                <label
                  key={option.operator}
                  className={[
                    'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3',

                    selected
                      ? 'border-primary bg-primary/10'
                      : 'border-line bg-surface',
                  ].join(' ')}
                >
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-primary"
                    checked={selected}
                    disabled={
                      disabled ||
                      (
                        !selected &&
                        selectedOperators.length >=
                          MAXIMUM_PREFERRED_OPERATORS
                      )
                    }
                    onChange={() =>
                      toggleOperator(
                        option.operator,
                      )
                    }
                  />

                  <span className="min-w-0 flex-1 wrap-break-word text-sm">
                    {option.operator}
                  </span>

                  {option.stationCount > 0 && (
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {option.stationCount}
                      {' '}<GreenChargeTranslatedText text={"stations"} fallback={"stations"} /></span>
                  )}
                </label>
              );
            },
          )}
        </fieldset>
      )}

      {!loading &&
        !error &&
        visibleOperators.length === 0 && (
          <p className="text-sm text-muted"><GreenChargeTranslatedText text={"No matching operators found."} fallback={"No matching operators found."} /></p>
        )}

      {filteredOperators.length > 12 && (
        <button
          type="button"
          className="app-button min-h-11 w-full justify-center"
          disabled={disabled}
          aria-expanded={showAll}
          onClick={() =>
            setShowAll(
              (previous) => !previous,
            )
          }
        >
          {showAll
            ? greenChargeT("Show fewer operators")
            : greenChargeT("Show all {{value0}} operators", { value0: String(filteredOperators.length) })}
        </button>
      )}

      {selectedOperators.length >=
        MAXIMUM_PREFERRED_OPERATORS && (
          <p className="text-sm text-muted"><GreenChargeTranslatedText text={"The maximum number of preferred operators has been reached."} fallback={"The maximum number of preferred operators has been reached."} /></p>
        )}

      {validationError && (
        <p
          role="alert"
          className="text-sm text-danger"
        >
          {validationError}
        </p>
      )}
    </div>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function JourneyPreferences({
  preferences,
  maximumVehicleChargingPowerKw,
  operators = [],
  operatorsLoading = false,
  operatorsError = false,
  validationIssues = [],
  onChange,
  disabled = false,
  compact = false,
}: JourneyPreferencesProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const [
    advancedOpen,
    setAdvancedOpen,
  ] = useState(false);

  const advancedId =
    `${headingId}-advanced`;

  const preferredOperators =
    preferences.preferredOperators ?? [];

  const preferredOperatorsOnly =
    preferences.preferredOperatorsOnly ??
    JOURNEY_DEFAULTS.preferredOperatorsOnly;

  const minimumPower =
    preferences.minimumChargingPowerKw ??
    JOURNEY_DEFAULTS.minimumChargingPowerKw;

  const corridorRadius =
    preferences.corridorRadiusKm ??
    JOURNEY_DEFAULTS.corridorRadiusKm;

  const maximumDetour =
    preferences.maximumDetourMinutes ??
    JOURNEY_DEFAULTS.maximumDetourMinutes;

  const maximumGreenWaiting =
    preferences.maximumGreenWaitingMinutes ??
    JOURNEY_DEFAULTS.maximumGreenWaitingMinutes;

  const singleColumn =
    compact ||
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const fieldGridClass =
    singleColumn
      ? 'grid grid-cols-1 gap-4'
      : 'grid grid-cols-1 gap-4 sm:grid-cols-2';

  // ==========================================
  // FIELD VALIDATION
  // ==========================================

  const getError = (
    field: keyof JourneyPreferencesValues,
  ): string | undefined =>
    validationIssues.find(
      (issue) =>
        issue.field ===
          `preferences.${field}`,
    )?.message;

  const hasAdvancedErrors =
    validationIssues.some(
      (issue) =>
        [
          'preferences.corridorRadiusKm',

          'preferences.maximumDetourMinutes',

          'preferences.minimumChargingPowerKw',

          'preferences.maximumGreenWaitingMinutes',
        ].includes(issue.field),
    );

  const showAdvanced =
    advancedOpen || hasAdvancedErrors;

  // ==========================================
  // POWER OPTIONS
  // ==========================================

  const vehiclePowerLimit =
    Number.isFinite(
      maximumVehicleChargingPowerKw,
    )
      ? Math.max(
          0,

          maximumVehicleChargingPowerKw,
        )
      : 0;

  const chargingPowerOptions = [
    ...new Set([
      ...JOURNEY_POWER_OPTIONS.filter(
        (power) =>
          power <= vehiclePowerLimit,
      ),

      vehiclePowerLimit,

      minimumPower,
    ].filter(Number.isFinite)),
  ].sort(
    (first, second) => first - second,
  );

  // ==========================================
  // DISTANCE FORMATTING
  // ==========================================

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

  const formatCorridor = (
    kilometres: number,
  ): string => {
    const distance =
      resolvedDistanceUnit === 'mi'
        ? kilometres / KM_PER_MILE
        : kilometres;

    return (
      `${numberFormatter.format(distance)} ` +
      resolvedDistanceUnit
    );
  };

  const formatMinutes = (
    minutes: number,
  ): string =>
    minutes === 0
      ? '0 minutes'
      : `${minutes} min`;

  // ==========================================
  // PREFERRED OPERATOR UPDATES
  // ==========================================

  const handleOperatorsChange = (
    nextOperators: string[],
  ): void => {
    onChange({
      preferredOperators: nextOperators,

      preferredOperatorsOnly:
        nextOperators.length > 0 &&
        preferredOperatorsOnly,
    });
  };

  // ==========================================
  // RESET PREFERENCES
  // ==========================================

  const handleReset = (): void => {
    const defaults =
      createDefaultJourneyPreferences(
        settings.chargers.preferredOperators,
      );

    const defaultPower =
      defaults.minimumChargingPowerKw ??
      JOURNEY_DEFAULTS.minimumChargingPowerKw;

    onChange({
      ...defaults,

      minimumChargingPowerKw:
        Math.min(
          defaultPower,

          vehiclePowerLimit,
        ),
    });

    setAdvancedOpen(false);
  };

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
            <SlidersHorizontal
              size={24}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-lg font-semibold"
            ><GreenChargeTranslatedText text={"Journey preferences"} fallback={"Journey preferences"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Control how charging stops and charging times are selected."} fallback={"Control how charging stops and charging times are selected."} /></p>
          </div>
        </div>

        <button
          type="button"
          className="app-button min-h-11"
          disabled={disabled}
          onClick={handleReset}
        >
          <RotateCcw
            size={16}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Reset"} fallback={"Reset"} /></button>
      </div>

      {/* OPTIMISATION */}

      <OptimisationSelector
        value={preferences.optimisation}
        onChange={(optimisation) =>
          onChange({
            optimisation,
          })
        }
        disabled={disabled}
        singleColumn={singleColumn}
      />

      {getError('optimisation') && (
        <p
          role="alert"
          className="text-sm text-danger"
        >
          {getError('optimisation')}
        </p>
      )}

      {preferences.optimisation !==
        'fastest' &&
        preferences.optimisation !==
          'preferred_operators' && (
          <div className="status-message status-info">
            <Leaf
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="text-sm"><GreenChargeTranslatedText text={"Energy optimisation uses available clean energy forecasts. When forecasts are unavailable, the planner may use another optimisation strategy."} fallback={"Energy optimisation uses available clean energy forecasts. When forecasts are unavailable, the planner may use another optimisation strategy."} /></p>
          </div>
        )}

      {/* OPERATORS */}

      <div className="min-w-0 space-y-4 rounded-xl border border-line p-4">
        <OperatorSelector
          operators={operators}
          selectedOperators={
            preferredOperators
          }
          onChange={handleOperatorsChange}
          loading={operatorsLoading}
          error={operatorsError}
          disabled={disabled}
          validationError={
            getError('preferredOperators')
          }
        />

        <PreferenceCheckbox
          title={greenChargeT("Use preferred operators only")}
          description={greenChargeT("Exclude charging stations operated by other networks. This may make some journeys impossible.")}
          checked={preferredOperatorsOnly}
          disabled={
            disabled ||
            preferredOperators.length === 0
          }
          onChange={(checked) =>
            onChange({
              preferredOperatorsOnly:
                checked,
            })
          }
        />

        {preferences.optimisation ===
          'preferred_operators' &&
          preferredOperators.length === 0 && (
            <div className="status-message status-warning">
              <Info
                size={18}
                className="shrink-0"
                aria-hidden="true"
              />

              <p className="text-sm"><GreenChargeTranslatedText text={"No preferred operators have been selected. Choose at least one network to benefit from this optimisation mode."} fallback={"No preferred operators have been selected. Choose at least one network to benefit from this optimisation mode."} /></p>
            </div>
          )}
      </div>

      {/* CHARGER ACCESS */}

      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-3"
      >
        <legend className="mb-2 flex items-center gap-2 font-semibold">
          <ShieldCheck
            size={20}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Charging station access"} fallback={"Charging station access"} /></legend>

        <div className="flex items-start gap-3 rounded-xl border border-primary bg-primary/10 p-3">
          <Zap
            size={20}
            className="mt-1 shrink-0 text-brand"
            aria-hidden="true"
          />

          <div>
            <p className="text-sm font-semibold"><GreenChargeTranslatedText text={"Public charging stations"} fallback={"Public charging stations"} /></p>

            <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"Included by default when compatible with your vehicle and other selected preferences."} fallback={"Included by default when compatible with your vehicle and other selected preferences."} /></p>
          </div>
        </div>

        <div className={fieldGridClass}>
          <PreferenceCheckbox
            title={greenChargeT("Allow membership chargers")}
            description={greenChargeT("Include stations that require a membership, subscription or charging network account.")}
            checked={
              preferences.allowMembershipChargers ??
              false
            }
            disabled={disabled}
            onChange={(checked) =>
              onChange({
                allowMembershipChargers:
                  checked,
              })
            }
          />

          <PreferenceCheckbox
            title={greenChargeT("Allow prior-arrangement chargers")}
            description={greenChargeT("Include stations that may require advance permission or arrangements with the operator.")}
            checked={
              preferences.allowPriorArrangementChargers ??
              false
            }
            disabled={disabled}
            onChange={(checked) =>
              onChange({
                allowPriorArrangementChargers:
                  checked,
              })
            }
          />

          <PreferenceCheckbox
            title={greenChargeT("Allow restricted chargers")}
            description={greenChargeT("Include restricted stations only if you have permission to use them.")}
            checked={
              preferences.allowRestrictedChargers ??
              false
            }
            disabled={disabled}
            onChange={(checked) =>
              onChange({
                allowRestrictedChargers:
                  checked,
              })
            }
          />
        </div>

        {(
          preferences.allowMembershipChargers ||
          preferences.allowPriorArrangementChargers ||
          preferences.allowRestrictedChargers
        ) && (
          <div className="status-message status-warning">
            <LockKeyhole
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="text-sm"><GreenChargeTranslatedText text={"Enabling restricted access does not grant permission to use a charging station. Confirm access directly with the operator before travelling."} fallback={"Enabling restricted access does not grant permission to use a charging station. Confirm access directly with the operator before travelling."} /></p>
          </div>
        )}

        <div className="flex items-start gap-2 text-xs text-muted">
          <Users
            size={17}
            className="shrink-0"
            aria-hidden="true"
          />

          <p><GreenChargeTranslatedText text={"Stations with unknown access requirements are excluded from automatic journey planning."} fallback={"Stations with unknown access requirements are excluded from automatic journey planning."} /></p>
        </div>
      </fieldset>

      {/* ADVANCED CONFIGURATION */}

      <div className="min-w-0 rounded-xl border border-line">
        <button
          type="button"
          className="flex min-h-11 w-full flex-wrap items-center justify-between gap-3 p-4 text-left"
          aria-expanded={showAdvanced}
          aria-controls={advancedId}
          onClick={() =>
            setAdvancedOpen(
              (previous) => !previous,
            )
          }
        >
          <span className="flex items-center gap-2 font-semibold">
            <SlidersHorizontal
              size={19}
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Advanced routing options"} fallback={"Advanced routing options"} /></span>

          <span className="text-sm text-muted">
            {hasAdvancedErrors
              ? greenChargeT("Review required")
              : showAdvanced
                ? greenChargeT("Hide")
                : greenChargeT("Show")}
          </span>
        </button>

        {showAdvanced && (
          <div
            id={advancedId}
            className="min-w-0 space-y-4 border-t border-line p-4"
          >
            <fieldset
              disabled={disabled}
              className="min-w-0"
            >
              <legend className="sr-only"><GreenChargeTranslatedText text={"Routing limits"} fallback={"Routing limits"} /></legend>

              <div className={fieldGridClass}>
                <NumericSelect
                  label={greenChargeT("Charger search corridor")}
                  value={corridorRadius}
                  options={[
                    ...new Set([
                      ...JOURNEY_CORRIDOR_OPTIONS,

                      corridorRadius,
                    ]),
                  ].sort(
                    (first, second) =>
                      first - second,
                  )}
                  formatOption={formatCorridor}
                  description={greenChargeT("Maximum geographic distance from the original route when searching for charging stations.")}
                  error={
                    getError('corridorRadiusKm')
                  }
                  disabled={disabled}
                  onChange={(corridorRadiusKm) =>
                    onChange({
                      corridorRadiusKm,
                    })
                  }
                />

                <NumericSelect
                  label={greenChargeT("Maximum detour time")}
                  value={maximumDetour}
                  options={[
                    ...new Set([
                      ...JOURNEY_DETOUR_OPTIONS,

                      maximumDetour,
                    ]),
                  ].sort(
                    (first, second) =>
                      first - second,
                  )}
                  formatOption={formatMinutes}
                  description={greenChargeT("Maximum permitted additional driving time for each charging stop when the detour can be verified.")}
                  error={
                    getError('maximumDetourMinutes')
                  }
                  disabled={disabled}
                  onChange={(maximumDetourMinutes) =>
                    onChange({
                      maximumDetourMinutes,
                    })
                  }
                />

                <NumericSelect
                  label={greenChargeT("Minimum charging power")}
                  value={minimumPower}
                  options={chargingPowerOptions}
                  formatOption={(power) =>
                    power === 0
                      ? 'No minimum'
                      : `${numberFormatter.format(power)} kW`
                  }
                  description={greenChargeT("Minimum effective charging power required from a compatible station.")}
                  error={
                    getError(
                      'minimumChargingPowerKw',
                    )
                  }
                  disabled={disabled}
                  onChange={(minimumChargingPowerKw) =>
                    onChange({
                      minimumChargingPowerKw,
                    })
                  }
                />

                <NumericSelect
                  label={greenChargeT("Maximum green energy waiting time")}
                  value={maximumGreenWaiting}
                  options={[
                    ...new Set([
                      ...JOURNEY_GREEN_WAITING_OPTIONS,

                      maximumGreenWaiting,
                    ]),
                  ].sort(
                    (first, second) =>
                      first - second,
                  )}
                  formatOption={(minutes) =>
                    minutes === 0
                      ? 'No waiting'
                      : formatMinutes(minutes)
                  }
                  description={greenChargeT("Maximum optional waiting time per stop for a cleaner charging period.")}
                  error={
                    getError(
                      'maximumGreenWaitingMinutes',
                    )
                  }
                  disabled={
                    disabled ||
                    preferences.optimisation ===
                      'fastest'
                  }
                  onChange={(maximumGreenWaitingMinutes) =>
                    onChange({
                      maximumGreenWaitingMinutes,
                    })
                  }
                />
              </div>
            </fieldset>

            <div className="status-message status-info">
              <Route
                size={18}
                className="shrink-0"
                aria-hidden="true"
              />

              <p className="text-sm"><GreenChargeTranslatedText text={"A wider search corridor can increase the number of compatible charging stations. The planner uses verified road distances where available."} fallback={"A wider search corridor can increase the number of compatible charging stations. The planner uses verified road distances where available."} /></p>
            </div>
          </div>
        )}
      </div>

      {/* CURRENT CONFIGURATION SUMMARY */}

      <div className="space-y-3 rounded-xl border border-line bg-surface-secondary p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <CalendarClock
            size={19}
            className="text-brand"
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Current planning strategy"} fallback={"Current planning strategy"} /></h3>

        <dl className={fieldGridClass}>
          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Optimisation"} fallback={"Optimisation"} /></dt>

            <dd className="mt-1 text-sm font-semibold">
              {
                JOURNEY_OPTIMISATION_LABELS[
                  preferences.optimisation
                ]
              }
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Preferred operators"} fallback={"Preferred operators"} /></dt>

            <dd className="mt-1 text-sm font-semibold">
              {preferredOperators.length === 0
                ? greenChargeT("Any compatible operator")
                : greenChargeT("{{value0}} selected", { value0: String(preferredOperators.length) })}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Search corridor"} fallback={"Search corridor"} /></dt>

            <dd className="mt-1 text-sm font-semibold">
              {formatCorridor(corridorRadius)}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Maximum detour per stop"} fallback={"Maximum detour per stop"} /></dt>

            <dd className="mt-1 text-sm font-semibold">
              {formatMinutes(maximumDetour)}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Minimum charging power"} fallback={"Minimum charging power"} /></dt>

            <dd className="mt-1 text-sm font-semibold">
              {minimumPower === 0
                ? greenChargeT("No minimum")
                : greenChargeT("{{value0}} kW", { value0: String(minimumPower) })}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-muted"><GreenChargeTranslatedText text={"Optional energy waiting time"} fallback={"Optional energy waiting time"} /></dt>

            <dd className="mt-1 text-sm font-semibold">
              {
                formatMinutes(
                  preferences.optimisation ===
                    'fastest'
                    ? 0
                    : maximumGreenWaiting,
                )
              }
            </dd>
          </div>
        </dl>
      </div>

      {/* DISCLAIMER */}

      <div className="flex items-start gap-2 text-xs text-muted">
        <Info
          size={17}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"Charging station access, power, reported prices and availability may change. The planner does not verify live station occupancy or create real operator reservations."} fallback={"Charging station access, power, reported prices and availability may change. The planner does not verify live station occupancy or create real operator reservations."} /></p>
      </div>
    </section>
  );
}

export default JourneyPreferences;
