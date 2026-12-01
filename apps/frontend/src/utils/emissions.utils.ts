
import type {
  DailyEnergyMix,
  EnergySource,
} from '../types/energy.types';

export type EmissionFuel = EnergySource['fuel'];

export const EMISSION_FACTORS: Readonly<
  Record<EmissionFuel, number>
> = Object.freeze({
  biomass: 120,
  coal: 937,
  imports: 300,
  gas: 394,
  nuclear: 0,
  other: 300,
  hydro: 0,
  solar: 0,
  wind: 0,
});

export const EMISSIONS_METHODOLOGY = {
  version: '1.0.0',
  name: 'Weighted daily electricity generation mix',
  unit: 'gCO2/kWh',
  importsFactor: 300,
  otherFactor: 300,
  percentageTolerance: 1,
  sourceUrl: 'https://carbonintensity.org.uk/',
  disclaimer:
    'Estimated emissions based on daily forecast electricity generation mix and fixed emission factors. Results are indicative and do not represent measured emissions or lifecycle carbon footprints.',
} as const;

export const EMISSIONS_LIMITS = {
  minimumBatteryCapacityKwh: 1,
  maximumBatteryCapacityKwh: 500,
  minimumEfficiencyPercentage: 1,
  maximumEfficiencyPercentage: 100,
  minimumSocPercentage: 0,
  maximumSocPercentage: 100,
  maximumGridEnergyKwh: 50_000,
} as const;

export type EmissionsStatus =
  | 'complete'
  | 'partial'
  | 'unavailable';

export interface ChargingEnergyInput {
  batteryCapacityKwh: number;
  startingSocPercentage: number;
  targetSocPercentage: number;
  chargingEfficiencyPercentage: number;
}

export interface ChargingEnergyResult {
  batteryEnergyKwh: number;
  gridEnergyKwh: number;
  chargingLossKwh: number;
  socIncreasePercentage: number;
}

export interface EmissionSourceResult {
  fuel: EmissionFuel;
  percentage: number;
  emissionFactorGramsPerKwh: number;
  energyKwh: number;
  emissionsGrams: number;
  emissionsKg: number;
  emissionsContributionPercentage: number;
  isClean: boolean;
}

export interface EmissionsEstimate {
  status: EmissionsStatus;
  gridEnergyKwh: number;
  carbonIntensityGramsPerKwh: number | null;
  totalEmissionsGrams: number | null;
  totalEmissionsKg: number | null;
  cleanEnergyKwh: number | null;
  otherEnergyKwh: number | null;
  sourcePercentageTotal: number;
  coveragePercentage: number | null;
  normalised: boolean;
  breakdown: EmissionSourceResult[];
  methodologyVersion: string;
  warnings: string[];
}

export interface DailyEmissionsEstimate
  extends EmissionsEstimate {
  date: string;
}

function isInRange(
  value: number,
  minimum: number,
  maximum: number,
): boolean {
  return (
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function hasEmissionFactor(
  fuel: string,
): fuel is EmissionFuel {
  return Object.prototype.hasOwnProperty.call(
    EMISSION_FACTORS,
    fuel,
  );
}

export function getEmissionFactor(
  fuel: string,
): number | null {
  return hasEmissionFactor(fuel)
    ? EMISSION_FACTORS[fuel]
    : null;
}

export function validateChargingEnergyInput(
  input: ChargingEnergyInput,
): string[] {
  const issues: string[] = [];

  if (
    !isInRange(
      input.batteryCapacityKwh,
      EMISSIONS_LIMITS.minimumBatteryCapacityKwh,
      EMISSIONS_LIMITS.maximumBatteryCapacityKwh,
    )
  ) {
    issues.push(
      'Battery capacity must be between 1 and 500 kWh.',
    );
  }

  if (
    !isInRange(input.startingSocPercentage, 0, 100)
  ) {
    issues.push(
      'Starting battery level must be between 0 and 100%.',
    );
  }

  if (
    !isInRange(input.targetSocPercentage, 0, 100)
  ) {
    issues.push(
      'Target battery level must be between 0 and 100%.',
    );
  }

  if (
    input.targetSocPercentage <=
    input.startingSocPercentage
  ) {
    issues.push(
      'Target battery level must be higher than the starting level.',
    );
  }

  if (
    !isInRange(
      input.chargingEfficiencyPercentage,
      EMISSIONS_LIMITS.minimumEfficiencyPercentage,
      EMISSIONS_LIMITS.maximumEfficiencyPercentage,
    )
  ) {
    issues.push(
      'Charging efficiency must be between 1 and 100%.',
    );
  }

  return issues;
}

export function calculateChargingEnergy(
  input: ChargingEnergyInput,
): ChargingEnergyResult | null {
  if (validateChargingEnergyInput(input).length > 0) {
    return null;
  }

  const socIncreasePercentage =
    input.targetSocPercentage -
    input.startingSocPercentage;

  const batteryEnergyKwh =
    input.batteryCapacityKwh *
    socIncreasePercentage / 100;

  const gridEnergyKwh =
    batteryEnergyKwh /
    (input.chargingEfficiencyPercentage / 100);

  return {
    batteryEnergyKwh,
    gridEnergyKwh,
    chargingLossKwh:
      gridEnergyKwh - batteryEnergyKwh,
    socIncreasePercentage,
  };
}

function createUnavailableEstimate(
  gridEnergyKwh: number,
  warnings: string[],
  sourcePercentageTotal = 0,
  coveragePercentage: number | null = null,
): EmissionsEstimate {
  return {
    status: 'unavailable',
    gridEnergyKwh,
    carbonIntensityGramsPerKwh: null,
    totalEmissionsGrams: null,
    totalEmissionsKg: null,
    cleanEnergyKwh: null,
    otherEnergyKwh: null,
    sourcePercentageTotal,
    coveragePercentage,
    normalised: false,
    breakdown: [],
    methodologyVersion:
      EMISSIONS_METHODOLOGY.version,
    warnings,
  };
}

export function calculateEmissions(
  sources: readonly EnergySource[],
  gridEnergyKwh: number,
  status: EmissionsStatus = 'complete',
  coveragePercentage: number | null = null,
): EmissionsEstimate {
  if (
    !isInRange(
      gridEnergyKwh,
      0,
      EMISSIONS_LIMITS.maximumGridEnergyKwh,
    )
  ) {
    return createUnavailableEstimate(
      gridEnergyKwh,
      ['Invalid electricity consumption value.'],
    );
  }

  if (
    status === 'unavailable' ||
    sources.length === 0
  ) {
    return createUnavailableEstimate(
      gridEnergyKwh,
      ['Electricity generation forecast is unavailable.'],
      0,
      coveragePercentage,
    );
  }

  if (
    coveragePercentage !== null &&
    !isInRange(coveragePercentage, 0, 100)
  ) {
    return createUnavailableEstimate(
      gridEnergyKwh,
      ['Invalid forecast coverage percentage.'],
    );
  }

  if (coveragePercentage === 0) {
    return createUnavailableEstimate(
      gridEnergyKwh,
      ['No usable forecast intervals are available.'],
      0,
      coveragePercentage,
    );
  }

  const seenFuels = new Set<EmissionFuel>();

  for (const source of sources) {
    if (
      !hasEmissionFactor(source.fuel) ||
      !isInRange(source.percentage, 0, 100) ||
      seenFuels.has(source.fuel)
    ) {
      return createUnavailableEstimate(
        gridEnergyKwh,
        ['Invalid or duplicated electricity generation source.'],
        0,
        coveragePercentage,
      );
    }

    seenFuels.add(source.fuel);
  }

  const sourcePercentageTotal = sources.reduce(
    (total, source) => total + source.percentage,
    0,
  );

  const percentageDifference =
    Math.abs(100 - sourcePercentageTotal);

  if (
    sourcePercentageTotal <= 0 ||
    percentageDifference >
      EMISSIONS_METHODOLOGY.percentageTolerance
  ) {
    return createUnavailableEstimate(
      gridEnergyKwh,
      ['Electricity generation percentages do not represent a complete mix.'],
      sourcePercentageTotal,
      coveragePercentage,
    );
  }

  // Correct small rounding differences in source data.
  const normalised = percentageDifference > 1e-8;

  const normalisationFactor =
    100 / sourcePercentageTotal;

  const warnings: string[] = [];

  if (normalised) {
    warnings.push(
      'Generation percentages were normalised to 100% to correct rounding differences.',
    );
  }

  const partial =
    status === 'partial' ||
    (
      coveragePercentage !== null &&
      coveragePercentage < 100
    );

  if (partial) {
    warnings.push(
      'The estimate is based on incomplete daily forecast data.',
    );
  }

  if (
    sources.some(
      (source) =>
        source.percentage > 0 &&
        (
          source.fuel === 'imports' ||
          source.fuel === 'other'
        ),
    )
  ) {
    warnings.push(
      'Imported electricity and other generation sources use a fixed estimated emission factor of 300 gCO2/kWh.',
    );
  }

  let carbonIntensityGramsPerKwh = 0;
  let totalEmissionsGrams = 0;
  let cleanEnergyKwh = 0;
  let otherEnergyKwh = 0;

  const breakdown: EmissionSourceResult[] = [];

  for (const source of sources) {
    const percentage =
      source.percentage * normalisationFactor;

    const share = percentage / 100;

    const emissionFactorGramsPerKwh =
      EMISSION_FACTORS[source.fuel];

    const energyKwh = gridEnergyKwh * share;

    const emissionsGrams =
      energyKwh * emissionFactorGramsPerKwh;

    carbonIntensityGramsPerKwh +=
      share * emissionFactorGramsPerKwh;

    totalEmissionsGrams += emissionsGrams;

    if (source.isClean) {
      cleanEnergyKwh += energyKwh;
    } else {
      otherEnergyKwh += energyKwh;
    }

    breakdown.push({
      fuel: source.fuel,
      percentage,
      emissionFactorGramsPerKwh,
      energyKwh,
      emissionsGrams,
      emissionsKg: emissionsGrams / 1000,
      emissionsContributionPercentage: 0,
      isClean: source.isClean,
    });
  }

  for (const source of breakdown) {
    source.emissionsContributionPercentage =
      totalEmissionsGrams > 0
        ? source.emissionsGrams /
          totalEmissionsGrams * 100
        : 0;
  }

  breakdown.sort(
    (first, second) =>
      second.emissionsGrams - first.emissionsGrams ||
      second.percentage - first.percentage ||
      first.fuel.localeCompare(second.fuel),
  );

  return {
    status: partial ? 'partial' : 'complete',
    gridEnergyKwh,
    carbonIntensityGramsPerKwh,
    totalEmissionsGrams,
    totalEmissionsKg: totalEmissionsGrams / 1000,
    cleanEnergyKwh,
    otherEnergyKwh,
    sourcePercentageTotal,
    coveragePercentage,
    normalised,
    breakdown,
    methodologyVersion:
      EMISSIONS_METHODOLOGY.version,
    warnings,
  };
}

export function calculateDailyEmissions(
  day: DailyEnergyMix,
  gridEnergyKwh: number,
): DailyEmissionsEstimate {
  const estimate = calculateEmissions(
    day.sources,
    gridEnergyKwh,
    day.availableIntervals > 0
      ? day.status
      : 'unavailable',
    day.coveragePercentage,
  );

  return {
    ...estimate,
    date: day.date,
  };
}

export function calculateDailyCarbonIntensity(
  day: DailyEnergyMix,
): number | null {
  return calculateDailyEmissions(
    day,
    1,
  ).carbonIntensityGramsPerKwh;
}

export function compareDailyEmissions(
  days: readonly DailyEnergyMix[],
  gridEnergyKwh: number,
): DailyEmissionsEstimate[] {
  return days.map(
    (day) =>
      calculateDailyEmissions(day, gridEnergyKwh),
  );
}

export function findLowestEmissionDay(
  estimates: readonly DailyEmissionsEstimate[],
): DailyEmissionsEstimate | null {
  const available = estimates.filter(
    (estimate) =>
      estimate.status !== 'unavailable' &&
      estimate.carbonIntensityGramsPerKwh !== null,
  );

  if (available.length === 0) {
    return null;
  }

  const complete = available.filter(
    (estimate) => estimate.status === 'complete',
  );

  const candidates =
    complete.length > 0 ? complete : available;

  return [...candidates].sort(
    (first, second) =>
      (
        first.carbonIntensityGramsPerKwh ??
        Number.POSITIVE_INFINITY
      ) -
      (
        second.carbonIntensityGramsPerKwh ??
        Number.POSITIVE_INFINITY
      ) ||
      first.date.localeCompare(second.date),
  )[0] ?? null;
}

export const emissionsUtils = {
  getEmissionFactor,
  validateChargingEnergyInput,
  calculateChargingEnergy,
  calculateEmissions,
  calculateDailyEmissions,
  calculateDailyCarbonIntensity,
  compareDailyEmissions,
  findLowestEmissionDay,
};
