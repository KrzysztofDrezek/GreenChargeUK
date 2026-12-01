
import { describe, expect, it } from 'vitest';

import {
  calculateChargingEnergy,
  calculateDailyCarbonIntensity,
  calculateDailyEmissions,
  calculateEmissions,
  compareDailyEmissions,
  findLowestEmissionDay,
  getEmissionFactor,
  validateChargingEnergyInput,
  EMISSION_FACTORS,
  EMISSIONS_METHODOLOGY,
} from './emissions.utils';

import type {
  ChargingEnergyInput,
} from './emissions.utils';

import type {
  DailyEnergyMix,
  EnergySource,
} from '../types/energy.types';

const DEFAULT_CHARGING_INPUT: ChargingEnergyInput = {
  batteryCapacityKwh: 75,
  startingSocPercentage: 20,
  targetSocPercentage: 80,
  chargingEfficiencyPercentage: 90,
};

const SAMPLE_MIX: EnergySource[] = [
  { fuel: 'wind', percentage: 40, isClean: true },
  { fuel: 'gas', percentage: 25, isClean: false },
  { fuel: 'nuclear', percentage: 15, isClean: true },
  { fuel: 'biomass', percentage: 10, isClean: true },
  { fuel: 'solar', percentage: 5, isClean: true },
  { fuel: 'hydro', percentage: 3, isClean: true },
  { fuel: 'coal', percentage: 2, isClean: false },
  { fuel: 'imports', percentage: 0, isClean: false },
  { fuel: 'other', percentage: 0, isClean: false },
];

function createDay(
  overrides: Partial<DailyEnergyMix> = {},
): DailyEnergyMix {
  return {
    date: '2026-12-02',
    from: '2026-12-02T00:00:00.000Z',
    to: '2026-12-03T00:00:00.000Z',
    sources: SAMPLE_MIX,
    cleanEnergyPercentage: 73,
    expectedIntervals: 48,
    availableIntervals: 48,
    missingIntervals: 0,
    coveragePercentage: 100,
    status: 'complete',
    ...overrides,
  };
}

function createSingleFuelMix(
  fuel: EnergySource['fuel'],
  isClean = false,
): EnergySource[] {
  return [{
    fuel,
    percentage: 100,
    isClean,
  }];
}

describe('Emission factors', () => {
  it('provides factors for all nine electricity sources', () => {
    expect(Object.keys(EMISSION_FACTORS))
      .toHaveLength(9);
  });

  it.each([
    ['coal', 937],
    ['gas', 394],
    ['biomass', 120],
    ['imports', 300],
    ['other', 300],
    ['nuclear', 0],
    ['hydro', 0],
    ['solar', 0],
    ['wind', 0],
  ])('returns the expected factor for %s', (fuel, factor) => {
    expect(getEmissionFactor(String(fuel)))
      .toBe(factor);
  });

  it('rejects unknown electricity sources', () => {
    expect(getEmissionFactor('unknown')).toBeNull();
  });

  it('rejects inherited object properties', () => {
    expect(getEmissionFactor('constructor')).toBeNull();
    expect(getEmissionFactor('__proto__')).toBeNull();
  });

  it('provides a versioned estimation methodology', () => {
    expect(EMISSIONS_METHODOLOGY.version).toBe('1.0.0');
    expect(EMISSIONS_METHODOLOGY.importsFactor).toBe(300);
    expect(EMISSIONS_METHODOLOGY.otherFactor).toBe(300);
    expect(EMISSIONS_METHODOLOGY.unit).toBe('gCO2/kWh');
  });

  it('keeps the emission factor configuration immutable', () => {
    expect(Object.isFrozen(EMISSION_FACTORS)).toBe(true);
  });
});

describe('Charging energy calculations', () => {
  it('accepts valid default charging parameters', () => {
    expect(
      validateChargingEnergyInput(DEFAULT_CHARGING_INPUT),
    ).toEqual([]);
  });

  it('calculates energy added to the battery', () => {
    const result = calculateChargingEnergy(
      DEFAULT_CHARGING_INPUT,
    );

    expect(result?.batteryEnergyKwh).toBeCloseTo(45);
  });

  it('accounts for charging efficiency', () => {
    const result = calculateChargingEnergy(
      DEFAULT_CHARGING_INPUT,
    );

    expect(result?.gridEnergyKwh).toBeCloseTo(50);
    expect(result?.chargingLossKwh).toBeCloseTo(5);
  });

  it('calculates the battery percentage increase', () => {
    const result = calculateChargingEnergy(
      DEFAULT_CHARGING_INPUT,
    );

    expect(result?.socIncreasePercentage).toBe(60);
  });

  it('calculates zero losses at 100% efficiency', () => {
    const result = calculateChargingEnergy({
      ...DEFAULT_CHARGING_INPUT,
      chargingEfficiencyPercentage: 100,
    });

    expect(result?.gridEnergyKwh).toBeCloseTo(45);
    expect(result?.chargingLossKwh).toBeCloseTo(0);
  });

  it('supports charging from empty to full', () => {
    const result = calculateChargingEnergy({
      batteryCapacityKwh: 100,
      startingSocPercentage: 0,
      targetSocPercentage: 100,
      chargingEfficiencyPercentage: 100,
    });

    expect(result?.batteryEnergyKwh).toBe(100);
    expect(result?.gridEnergyKwh).toBe(100);
  });

  it('supports fractional battery capacity', () => {
    const result = calculateChargingEnergy({
      ...DEFAULT_CHARGING_INPUT,
      batteryCapacityKwh: 62.5,
    });

    expect(result?.batteryEnergyKwh).toBeCloseTo(37.5);
  });

  it.each([
    0,
    -10,
    501,
    NaN,
    Infinity,
  ])('rejects invalid battery capacity %s', (capacity) => {
    expect(
      calculateChargingEnergy({
        ...DEFAULT_CHARGING_INPUT,
        batteryCapacityKwh: capacity,
      }),
    ).toBeNull();
  });

  it.each([
    0,
    -10,
    101,
    NaN,
    Infinity,
  ])('rejects invalid charging efficiency %s', (efficiency) => {
    expect(
      calculateChargingEnergy({
        ...DEFAULT_CHARGING_INPUT,
        chargingEfficiencyPercentage: efficiency,
      }),
    ).toBeNull();
  });

  it.each([
    -1,
    101,
    NaN,
    Infinity,
  ])('rejects invalid starting battery level %s', (soc) => {
    expect(
      calculateChargingEnergy({
        ...DEFAULT_CHARGING_INPUT,
        startingSocPercentage: soc,
      }),
    ).toBeNull();
  });

  it.each([
    -1,
    101,
    NaN,
    Infinity,
  ])('rejects invalid target battery level %s', (soc) => {
    expect(
      calculateChargingEnergy({
        ...DEFAULT_CHARGING_INPUT,
        targetSocPercentage: soc,
      }),
    ).toBeNull();
  });

  it('rejects an unchanged battery level', () => {
    expect(
      calculateChargingEnergy({
        ...DEFAULT_CHARGING_INPUT,
        targetSocPercentage: 20,
      }),
    ).toBeNull();
  });

  it('rejects a target below the starting battery level', () => {
    expect(
      calculateChargingEnergy({
        ...DEFAULT_CHARGING_INPUT,
        targetSocPercentage: 10,
      }),
    ).toBeNull();
  });

  it('reports multiple validation issues', () => {
    const issues = validateChargingEnergyInput({
      batteryCapacityKwh: -1,
      startingSocPercentage: -10,
      targetSocPercentage: 120,
      chargingEfficiencyPercentage: 0,
    });

    expect(issues).toHaveLength(4);
  });
});

describe('Weighted emissions calculations', () => {
  it('calculates the weighted carbon intensity', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    expect(result.carbonIntensityGramsPerKwh)
      .toBeCloseTo(129.24, 8);
  });

  it('calculates total emissions in grams', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    expect(result.totalEmissionsGrams)
      .toBeCloseTo(7754.4, 8);
  });

  it('calculates total emissions in kilograms', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    expect(result.totalEmissionsKg)
      .toBeCloseTo(7.7544, 8);
  });

  it('correctly allocates energy to each source', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    const coal = result.breakdown.find(
      (source) => source.fuel === 'coal',
    );

    const gas = result.breakdown.find(
      (source) => source.fuel === 'gas',
    );

    expect(coal?.energyKwh).toBeCloseTo(1.2);
    expect(gas?.energyKwh).toBeCloseTo(15);
  });

  it('calculates individual source emissions', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    const coal = result.breakdown.find(
      (source) => source.fuel === 'coal',
    );

    const gas = result.breakdown.find(
      (source) => source.fuel === 'gas',
    );

    const biomass = result.breakdown.find(
      (source) => source.fuel === 'biomass',
    );

    expect(coal?.emissionsGrams).toBeCloseTo(1124.4);
    expect(gas?.emissionsGrams).toBeCloseTo(5910);
    expect(biomass?.emissionsGrams).toBeCloseTo(720);
  });

  it('preserves total allocated electricity consumption', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    const allocated = result.breakdown.reduce(
      (total, source) => total + source.energyKwh,
      0,
    );

    expect(allocated).toBeCloseTo(60, 8);
  });

  it('preserves total calculated emissions', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    const emissions = result.breakdown.reduce(
      (total, source) => total + source.emissionsKg,
      0,
    );

    expect(emissions).toBeCloseTo(7.7544, 8);
  });

  it('calculates clean and other energy consumption', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    expect(result.cleanEnergyKwh).toBeCloseTo(43.8);
    expect(result.otherEnergyKwh).toBeCloseTo(16.2);
  });

  it('calculates emission contributions totalling 100%', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    const contributions = result.breakdown.reduce(
      (total, source) =>
        total + source.emissionsContributionPercentage,
      0,
    );

    expect(contributions).toBeCloseTo(100, 8);
  });

  it('sorts electricity sources by estimated emissions', () => {
    const result = calculateEmissions(SAMPLE_MIX, 60);

    expect(
      result.breakdown.slice(0, 3).map(
        (source) => source.fuel,
      ),
    ).toEqual(['gas', 'coal', 'biomass']);
  });

  it('returns zero emissions for wind-only electricity', () => {
    const result = calculateEmissions(
      createSingleFuelMix('wind', true),
      60,
    );

    expect(result.totalEmissionsKg).toBe(0);
    expect(result.carbonIntensityGramsPerKwh).toBe(0);
    expect(result.cleanEnergyKwh).toBe(60);
  });

  it('calculates coal-only electricity emissions', () => {
    const result = calculateEmissions(
      createSingleFuelMix('coal'),
      60,
    );

    expect(result.totalEmissionsKg).toBeCloseTo(56.22);
  });

  it('calculates emissions for imported electricity', () => {
    const result = calculateEmissions(
      createSingleFuelMix('imports'),
      50,
    );

    expect(result.totalEmissionsKg).toBeCloseTo(15);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('300 gCO2/kWh');
  });

  it('calculates emissions for other generation sources', () => {
    const result = calculateEmissions(
      createSingleFuelMix('other'),
      50,
    );

    expect(result.totalEmissionsKg).toBeCloseTo(15);
  });

  it('handles zero electricity consumption', () => {
    const result = calculateEmissions(SAMPLE_MIX, 0);

    expect(result.totalEmissionsKg).toBe(0);
    expect(result.carbonIntensityGramsPerKwh)
      .toBeCloseTo(129.24);

    expect(
      result.breakdown.every(
        (source) =>
          source.emissionsContributionPercentage === 0,
      ),
    ).toBe(true);
  });

  it('scales emissions proportionally to energy consumption', () => {
    const first = calculateEmissions(SAMPLE_MIX, 30);
    const second = calculateEmissions(SAMPLE_MIX, 60);

    expect(second.totalEmissionsKg)
      .toBeCloseTo((first.totalEmissionsKg ?? 0) * 2);
  });

  it('does not mutate the supplied generation mix', () => {
    const sources = SAMPLE_MIX.map(
      (source) => ({ ...source }),
    );

    const original = JSON.stringify(sources);

    calculateEmissions(sources, 60);

    expect(JSON.stringify(sources)).toBe(original);
  });
});

describe('Forecast quality and validation', () => {
  it('returns complete estimates for complete forecasts', () => {
    const result = calculateEmissions(
      SAMPLE_MIX,
      50,
      'complete',
      100,
    );

    expect(result.status).toBe('complete');
    expect(result.coveragePercentage).toBe(100);
    expect(result.normalised).toBe(false);
    expect(result.warnings).toEqual([]);
  });

  it('returns partial estimates for partial forecasts', () => {
    const result = calculateEmissions(
      SAMPLE_MIX,
      50,
      'partial',
      75,
    );

    expect(result.status).toBe('partial');
    expect(result.totalEmissionsKg).not.toBeNull();
    expect(result.warnings.join(' ')).toContain('incomplete');
  });

  it('detects incomplete coverage even with complete status', () => {
    const result = calculateEmissions(
      SAMPLE_MIX,
      50,
      'complete',
      90,
    );

    expect(result.status).toBe('partial');
  });

  it('handles unavailable forecasts', () => {
    const result = calculateEmissions(
      SAMPLE_MIX,
      50,
      'unavailable',
    );

    expect(result.status).toBe('unavailable');
    expect(result.totalEmissionsKg).toBeNull();
  });

  it('handles an empty generation mix', () => {
    const result = calculateEmissions([], 50);

    expect(result.status).toBe('unavailable');
    expect(result.breakdown).toEqual([]);
    expect(result.carbonIntensityGramsPerKwh).toBeNull();
  });

  it.each([
    -1,
    NaN,
    Infinity,
    50001,
  ])('rejects invalid grid energy %s', (energy) => {
    expect(
      calculateEmissions(SAMPLE_MIX, energy).status,
    ).toBe('unavailable');
  });

  it.each([
    -1,
    0,
    101,
    NaN,
    Infinity,
  ])('rejects unusable forecast coverage %s', (coverage) => {
    expect(
      calculateEmissions(
        SAMPLE_MIX,
        50,
        'complete',
        coverage,
      ).status,
    ).toBe('unavailable');
  });

  it.each([
    -1,
    101,
    NaN,
    Infinity,
  ])('rejects invalid source percentages %s', (percentage) => {
    const result = calculateEmissions([
      {
        fuel: 'gas',
        percentage,
        isClean: false,
      },
    ], 50);

    expect(result.status).toBe('unavailable');
  });

  it('rejects duplicate electricity sources', () => {
    const result = calculateEmissions([
      { fuel: 'gas', percentage: 50, isClean: false },
      { fuel: 'gas', percentage: 50, isClean: false },
    ], 50);

    expect(result.status).toBe('unavailable');
  });

  it.each([99, 99.8, 100.2, 101])(
    'normalises rounding differences for total %s',
    (total) => {
      const result = calculateEmissions([
        { fuel: 'gas', percentage: 50, isClean: false },
        {
          fuel: 'wind',
          percentage: total - 50,
          isClean: true,
        },
      ], 60);

      const normalisedTotal = result.breakdown.reduce(
        (sum, source) => sum + source.percentage,
        0,
      );

      expect(result.status).toBe('complete');
      expect(result.normalised).toBe(true);
      expect(normalisedTotal).toBeCloseTo(100, 8);
    },
  );

  it.each([0, 50, 98.9, 101.1, 120])(
    'rejects incomplete or excessive mix totals %s',
    (total) => {
      const result = calculateEmissions([
        {
          fuel: 'gas',
          percentage: total / 2,
          isClean: false,
        },
        {
          fuel: 'wind',
          percentage: total / 2,
          isClean: true,
        },
      ], 50);

      expect(result.status).toBe('unavailable');
    },
  );
});

describe('Daily emissions estimates', () => {
  it('preserves the selected forecast date', () => {
    const result = calculateDailyEmissions(
      createDay(),
      50,
    );

    expect(result.date).toBe('2026-12-02');
    expect(result.totalEmissionsKg).toBeCloseTo(6.462);
  });

  it('calculates daily carbon intensity per kWh', () => {
    expect(
      calculateDailyCarbonIntensity(createDay()),
    ).toBeCloseTo(129.24);
  });

  it('handles days without available forecast intervals', () => {
    const day = createDay({
      availableIntervals: 0,
      missingIntervals: 48,
      coveragePercentage: 0,
      status: 'unavailable',
    });

    expect(
      calculateDailyEmissions(day, 50).status,
    ).toBe('unavailable');

    expect(
      calculateDailyCarbonIntensity(day),
    ).toBeNull();
  });

  it('compares multiple forecast days', () => {
    const estimates = compareDailyEmissions([
      createDay(),
      createDay({
        date: '2026-12-03',
        sources: createSingleFuelMix('wind', true),
      }),
    ], 50);

    expect(estimates).toHaveLength(2);
    expect(estimates[0]?.totalEmissionsKg)
      .toBeCloseTo(6.462);
    expect(estimates[1]?.totalEmissionsKg).toBe(0);
  });

  it('handles an empty list of forecast days', () => {
    expect(compareDailyEmissions([], 50)).toEqual([]);
    expect(findLowestEmissionDay([])).toBeNull();
  });

  it('selects the lowest emission day', () => {
    const estimates = compareDailyEmissions([
      createDay(),
      createDay({
        date: '2026-12-03',
        sources: createSingleFuelMix('wind', true),
      }),
      createDay({
        date: '2026-12-04',
        sources: createSingleFuelMix('coal'),
      }),
    ], 50);

    expect(findLowestEmissionDay(estimates)?.date)
      .toBe('2026-12-03');
  });

  it('prioritises complete forecasts over partial forecasts', () => {
    const estimates = compareDailyEmissions([
      createDay(),
      createDay({
        date: '2026-12-03',
        sources: createSingleFuelMix('wind', true),
        status: 'partial',
        availableIntervals: 24,
        missingIntervals: 24,
        coveragePercentage: 50,
      }),
    ], 50);

    expect(findLowestEmissionDay(estimates)?.date)
      .toBe('2026-12-02');
  });

  it('uses partial forecasts when no complete forecast exists', () => {
    const estimates = compareDailyEmissions([
      createDay({
        status: 'partial',
        coveragePercentage: 50,
        availableIntervals: 24,
        missingIntervals: 24,
      }),
    ], 50);

    expect(findLowestEmissionDay(estimates)?.status)
      .toBe('partial');
  });

  it('selects the earlier date when estimates are equal', () => {
    const estimates = compareDailyEmissions([
      createDay({ date: '2026-12-04' }),
      createDay({ date: '2026-12-02' }),
      createDay({ date: '2026-12-03' }),
    ], 50);

    expect(findLowestEmissionDay(estimates)?.date)
      .toBe('2026-12-02');
  });

  it('returns null when all forecasts are unavailable', () => {
    const estimates = compareDailyEmissions([
      createDay({
        status: 'unavailable',
        availableIntervals: 0,
        missingIntervals: 48,
        coveragePercentage: 0,
      }),
    ], 50);

    expect(findLowestEmissionDay(estimates)).toBeNull();
  });

  it('calculates emissions from the full charging configuration', () => {
    const energy = calculateChargingEnergy(
      DEFAULT_CHARGING_INPUT,
    );

    expect(energy?.gridEnergyKwh).toBeCloseTo(50);

    const estimate = calculateDailyEmissions(
      createDay(),
      energy?.gridEnergyKwh ?? 0,
    );

    expect(estimate.totalEmissionsKg).toBeCloseTo(6.462);
    expect(estimate.cleanEnergyKwh).toBeCloseTo(36.5);
    expect(estimate.otherEnergyKwh).toBeCloseTo(13.5);
  });
});
