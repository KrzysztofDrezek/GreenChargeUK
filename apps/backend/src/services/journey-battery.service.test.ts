
import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  JourneyBatteryError,
  validateJourneyVehicle,
  createBatteryModel,
  createBatteryState,
  getStartingBatteryState,
  calculateDrivingEnergy,
  calculateAvailableRange,
  canReachDistance,
  simulateDriving,
  calculateRequiredDepartureEnergy,
  calculateChargingTarget,
  estimateCharging,
  simulateCharging,
} from './journey-battery.service.js';

import type {
  JourneyVehicle,
} from '../types/journey.types.js';

// ============================================
// TEST FIXTURES
// ============================================

const DEFAULT_VEHICLE: JourneyVehicle = {
  batteryCapacityKwh: 60,
  estimatedRangeKm: 400,
  startingSocPercentage: 80,
  minimumSocPercentage: 15,
  targetSocPercentage: 80,
  maximumChargingPowerKw: 150,
  connectorTypes: ['CCS(Type 2)'],
  chargingEfficiencyPercentage: 90,
};

function createVehicle(
  overrides: Partial<JourneyVehicle> = {},
): JourneyVehicle {
  return {
    ...DEFAULT_VEHICLE,
    ...overrides,
  };
}

const model = createBatteryModel(
  DEFAULT_VEHICLE,
);

// ============================================
// VEHICLE VALIDATION
// ============================================

describe('Journey vehicle validation', () => {
  it('accepts a valid vehicle configuration', () => {
    expect(() =>
      validateJourneyVehicle(DEFAULT_VEHICLE),
    ).not.toThrow();
  });

  const invalidConfigurations:
    Partial<JourneyVehicle>[] = [
      { batteryCapacityKwh: 0 },
      { batteryCapacityKwh: 301 },
      { batteryCapacityKwh: Number.NaN },
      { estimatedRangeKm: 0 },
      { estimatedRangeKm: 1501 },
      { estimatedRangeKm: Infinity },
      { startingSocPercentage: 0 },
      { startingSocPercentage: 101 },
      { minimumSocPercentage: 0 },
      { minimumSocPercentage: 51 },
      { targetSocPercentage: 101 },
      { targetSocPercentage: 10 },
      { maximumChargingPowerKw: 0 },
      { maximumChargingPowerKw: 501 },
      { chargingEfficiencyPercentage: 69 },
      { chargingEfficiencyPercentage: 101 },
      { connectorTypes: [] },
      { connectorTypes: [''] },
      { connectorTypes: ['   '] },
      {
        connectorTypes: Array.from(
          { length: 11 },
          () => 'CCS(Type 2)',
        ),
      },
    ];

  it.each(invalidConfigurations)(
    'rejects invalid configuration %j',
    (overrides) => {
      expect(() =>
        validateJourneyVehicle(
          createVehicle(overrides),
        ),
      ).toThrow(JourneyBatteryError);
    },
  );

  it('rejects target SOC equal to reserve', () => {
    expect(() =>
      validateJourneyVehicle(
        createVehicle({
          minimumSocPercentage: 30,
          targetSocPercentage: 30,
        }),
      ),
    ).toThrow(JourneyBatteryError);
  });

  it('rejects target SOC below reserve', () => {
    expect(() =>
      validateJourneyVehicle(
        createVehicle({
          minimumSocPercentage: 40,
          targetSocPercentage: 30,
        }),
      ),
    ).toThrow(JourneyBatteryError);
  });
});

// ============================================
// BATTERY MODEL
// ============================================

describe('Journey battery model', () => {
  it('calculates consumption per kilometre', () => {
    expect(
      model.estimatedConsumptionKwhPerKm,
    ).toBeCloseTo(0.15);
  });

  it('calculates consumption per 100 kilometres', () => {
    expect(
      model.estimatedConsumptionKwhPer100Km,
    ).toBeCloseTo(15);
  });

  it('calculates starting battery energy', () => {
    expect(
      model.startingEnergyKwh,
    ).toBeCloseTo(48);
  });

  it('calculates minimum reserve energy', () => {
    expect(
      model.minimumEnergyKwh,
    ).toBeCloseTo(9);
  });

  it('calculates target charging energy', () => {
    expect(
      model.targetEnergyKwh,
    ).toBeCloseTo(48);
  });

  it('uses default charging efficiency when omitted', () => {
    const {
      chargingEfficiencyPercentage,
      ...vehicleWithoutEfficiency
    } = DEFAULT_VEHICLE;

    expect(
      chargingEfficiencyPercentage,
    ).toBe(90);

    const result = createBatteryModel(
      vehicleWithoutEfficiency,
    );

    expect(
      result.chargingEfficiencyPercentage,
    ).toBe(90);
  });
});

// ============================================
// BATTERY STATE
// ============================================

describe('Journey battery state', () => {
  it('creates the starting battery state', () => {
    const state =
      getStartingBatteryState(model);

    expect(state.energyKwh).toBeCloseTo(48);
    expect(state.socPercentage).toBeCloseTo(80);

    expect(
      state.estimatedRemainingRangeKm,
    ).toBeCloseTo(320);

    expect(
      state.reserveMaintained,
    ).toBe(true);
  });

  it('clamps energy above battery capacity', () => {
    const state = createBatteryState(
      model,
      80,
    );

    expect(state.energyKwh).toBe(60);
    expect(state.socPercentage).toBe(100);
  });

  it('clamps negative energy to zero', () => {
    const state = createBatteryState(
      model,
      -5,
    );

    expect(state.energyKwh).toBe(0);
    expect(state.socPercentage).toBe(0);
    expect(state.reserveMaintained).toBe(false);
  });

  it('maintains reserve at the exact boundary', () => {
    const state = createBatteryState(
      model,
      9,
    );

    expect(
      state.reserveMaintained,
    ).toBe(true);
  });

  it('detects energy below the reserve', () => {
    const state = createBatteryState(
      model,
      8,
    );

    expect(
      state.reserveMaintained,
    ).toBe(false);
  });

  it('rejects non-finite energy values', () => {
    expect(() =>
      createBatteryState(model, Number.NaN),
    ).toThrow(JourneyBatteryError);
  });
});

// ============================================
// DRIVING ENERGY AND RANGE
// ============================================

describe('Journey driving energy', () => {
  it.each([
    [0, 0],
    [100, 15],
    [200, 30],
    [260, 39],
    [400, 60],
  ])(
    'calculates energy for %s kilometres',
    (distance, expectedEnergy) => {
      expect(
        calculateDrivingEnergy(
          model,
          distance,
        ),
      ).toBeCloseTo(expectedEnergy);
    },
  );

  it('calculates range with reserve preserved', () => {
    expect(
      calculateAvailableRange(model, 48),
    ).toBeCloseTo(260);
  });

  it('calculates range without reserve', () => {
    expect(
      calculateAvailableRange(
        model,
        48,
        false,
      ),
    ).toBeCloseTo(320);
  });

  it('returns zero available range at reserve', () => {
    expect(
      calculateAvailableRange(model, 9),
    ).toBe(0);
  });

  it('returns zero range below reserve', () => {
    expect(
      calculateAvailableRange(model, 5),
    ).toBe(0);
  });

  it('rejects a negative driving distance', () => {
    expect(() =>
      calculateDrivingEnergy(model, -10),
    ).toThrow(JourneyBatteryError);
  });
});

// ============================================
// REACHABILITY
// ============================================

describe('Journey reachability', () => {
  it('accepts a reachable destination', () => {
    expect(
      canReachDistance(model, 48, 200),
    ).toBe(true);
  });

  it('accepts the exact available range', () => {
    expect(
      canReachDistance(model, 48, 260),
    ).toBe(true);
  });

  it('rejects distances exceeding safe range', () => {
    expect(
      canReachDistance(model, 48, 261),
    ).toBe(false);
  });

  it('can calculate reachability without reserve', () => {
    expect(
      canReachDistance(model, 48, 300, false),
    ).toBe(true);
  });

  it('rejects a physically unreachable destination', () => {
    expect(
      canReachDistance(model, 48, 321, false),
    ).toBe(false);
  });

  it('rejects a journey starting below reserve', () => {
    expect(
      canReachDistance(model, 5, 10),
    ).toBe(false);
  });
});

// ============================================
// DRIVING SIMULATION
// ============================================

describe('Journey driving simulation', () => {
  it('simulates a 200 kilometre journey', () => {
    const state = simulateDriving(
      model,
      48,
      200,
    );

    expect(state.energyKwh).toBeCloseTo(18);
    expect(state.socPercentage).toBeCloseTo(30);
    expect(state.reserveMaintained).toBe(true);

    expect(
      state.estimatedRemainingRangeKm,
    ).toBeCloseTo(120);
  });

  it('preserves reserve at the range boundary', () => {
    const state = simulateDriving(
      model,
      48,
      260,
    );

    expect(state.energyKwh).toBeCloseTo(9);
    expect(state.socPercentage).toBeCloseTo(15);
    expect(state.reserveMaintained).toBe(true);
  });

  it('detects driving below the required reserve', () => {
    const state = simulateDriving(
      model,
      48,
      300,
    );

    expect(state.energyKwh).toBeCloseTo(3);
    expect(state.reserveMaintained).toBe(false);
  });

  it('rejects physically impossible driving segments', () => {
    expect(() =>
      simulateDriving(model, 48, 400),
    ).toThrow(JourneyBatteryError);
  });

  it('does not consume energy for zero distance', () => {
    const state = simulateDriving(
      model,
      48,
      0,
    );

    expect(state.energyKwh).toBeCloseTo(48);
  });
});

// ============================================
// REQUIRED ENERGY AND CHARGING TARGET
// ============================================

describe('Journey charging targets', () => {
  it('includes the battery reserve', () => {
    expect(
      calculateRequiredDepartureEnergy(
        model,
        200,
      ),
    ).toBeCloseTo(39);
  });

  it('includes additional detour distance', () => {
    expect(
      calculateRequiredDepartureEnergy(
        model,
        200,
        20,
      ),
    ).toBeCloseTo(42);
  });

  it('uses the preferred charging target', () => {
    expect(
      calculateChargingTarget(
        model,
        15,
        30,
      ),
    ).toBeCloseTo(48);
  });

  it('increases target when the next leg requires it', () => {
    expect(
      calculateChargingTarget(
        model,
        15,
        55,
      ),
    ).toBeCloseTo(55);
  });

  it('does not reduce existing battery energy', () => {
    expect(
      calculateChargingTarget(
        model,
        54,
        30,
      ),
    ).toBeCloseTo(54);
  });

  it('allows charging to full capacity', () => {
    expect(
      calculateChargingTarget(
        model,
        15,
        60,
      ),
    ).toBeCloseTo(60);
  });

  it('rejects requirements exceeding battery capacity', () => {
    expect(
      calculateChargingTarget(
        model,
        15,
        61,
      ),
    ).toBeNull();
  });
});

// ============================================
// CHARGING ESTIMATION
// ============================================

describe('Journey charging estimation', () => {
  it('calculates charging energy and grid losses', () => {
    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      18,
      48,
      150,
    );

    expect(
      charging.arrivalSocPercentage,
    ).toBeCloseTo(30);

    expect(
      charging.departureSocPercentage,
    ).toBeCloseTo(80);

    expect(
      charging.energyAddedToBatteryKwh,
    ).toBeCloseTo(30);

    expect(
      charging.estimatedGridEnergyKwh,
    ).toBeCloseTo(33.333333);

    expect(
      charging.estimatedChargingMinutes,
    ).toBe(14);

    expect(charging.taperIncluded).toBe(false);
  });

  it('limits charging power to the vehicle capability', () => {
    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      18,
      48,
      350,
    );

    expect(
      charging.effectiveChargingPowerKw,
    ).toBe(150);
  });

  it('limits charging power to station capability', () => {
    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      18,
      48,
      50,
    );

    expect(
      charging.effectiveChargingPowerKw,
    ).toBe(50);

    expect(
      charging.estimatedChargingMinutes,
    ).toBe(40);
  });

  it('includes charging taper above 80 percent', () => {
    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      48,
      60,
      150,
    );

    expect(charging.taperIncluded).toBe(true);

    expect(
      charging.estimatedChargingMinutes,
    ).toBe(11);

    expect(
      charging.energyAddedToBatteryKwh,
    ).toBeCloseTo(12);
  });

  it('handles charging across the taper threshold', () => {
    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      36,
      60,
      150,
    );

    expect(charging.taperIncluded).toBe(true);

    expect(
      charging.estimatedChargingMinutes,
    ).toBe(16);
  });

  it('returns zero minutes when no charging is required', () => {
    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      48,
      48,
      150,
    );

    expect(
      charging.estimatedChargingMinutes,
    ).toBe(0);

    expect(
      charging.energyAddedToBatteryKwh,
    ).toBe(0);
  });

  it('does not discharge when target is below arrival energy', () => {
    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      54,
      48,
      150,
    );

    expect(
      charging.departureSocPercentage,
    ).toBeCloseTo(90);

    expect(
      charging.estimatedChargingMinutes,
    ).toBe(0);
  });

  it.each([
    0,
    -10,
    Number.NaN,
    Infinity,
  ])(
    'rejects invalid charging power %s',
    (power) => {
      expect(() =>
        estimateCharging(
          model,
          DEFAULT_VEHICLE,
          18,
          48,
          power,
        ),
      ).toThrow(JourneyBatteryError);
    },
  );

  it('rejects arrival energy below zero', () => {
    expect(() =>
      estimateCharging(
        model,
        DEFAULT_VEHICLE,
        -1,
        48,
        150,
      ),
    ).toThrow(JourneyBatteryError);
  });

  it('rejects a target above battery capacity', () => {
    expect(() =>
      estimateCharging(
        model,
        DEFAULT_VEHICLE,
        18,
        61,
        150,
      ),
    ).toThrow(JourneyBatteryError);
  });
});

// ============================================
// COMPLETE JOURNEY SIMULATION
// ============================================

describe('Journey battery integration', () => {
  it('simulates driving, charging and further driving', () => {
    const start =
      getStartingBatteryState(model);

    const firstArrival = simulateDriving(
      model,
      start.energyKwh,
      200,
    );

    expect(
      firstArrival.socPercentage,
    ).toBeCloseTo(30);

    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      firstArrival.energyKwh,
      48,
      150,
    );

    const departure = simulateCharging(
      model,
      firstArrival.energyKwh,
      charging,
    );

    expect(
      departure.socPercentage,
    ).toBeCloseTo(80);

    const destination = simulateDriving(
      model,
      departure.energyKwh,
      240,
    );

    expect(
      destination.socPercentage,
    ).toBeCloseTo(20);

    expect(
      destination.reserveMaintained,
    ).toBe(true);
  });

  it('detects when another charging stop is required', () => {
    const firstArrival = simulateDriving(
      model,
      model.startingEnergyKwh,
      200,
    );

    const charging = estimateCharging(
      model,
      DEFAULT_VEHICLE,
      firstArrival.energyKwh,
      48,
      150,
    );

    const departure = simulateCharging(
      model,
      firstArrival.energyKwh,
      charging,
    );

    expect(
      canReachDistance(
        model,
        departure.energyKwh,
        300,
      ),
    ).toBe(false);
  });
});
