
import {
  JOURNEY_DEFAULTS,
  JOURNEY_LIMITS,
} from '../types/journey.types.js';

import type {
  JourneyVehicle,
  JourneyBatteryModel,
  JourneyBatteryState,
  JourneyChargingEstimate,
} from '../types/journey.types.js';

// ============================================
// CONFIGURATION
// ============================================

const EPSILON = 0.000001;

export class JourneyBatteryError extends Error {
  readonly code = 'INVALID_VEHICLE_CONFIGURATION';

  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'JourneyBatteryError';
  }
}

// ============================================
// NUMERIC VALIDATION
// ============================================

function validateRange(
  value: number,
  minimum: number,
  maximum: number,
  label: string,
): void {
  if (
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new JourneyBatteryError(
      `${label} must be between ${minimum} and ${maximum}.`,
    );
  }
}

function validateNonNegative(
  value: number,
  label: string,
): void {
  if (
    !Number.isFinite(value) ||
    value < 0
  ) {
    throw new JourneyBatteryError(
      `${label} must be a non-negative number.`,
    );
  }
}

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.min(
    maximum,
    Math.max(minimum, value),
  );
}

// ============================================
// VEHICLE VALIDATION
// ============================================

export function validateJourneyVehicle(
  vehicle: JourneyVehicle,
): void {
  validateRange(
    vehicle.batteryCapacityKwh,
    JOURNEY_LIMITS.minimumBatteryCapacityKwh,
    JOURNEY_LIMITS.maximumBatteryCapacityKwh,
    'Battery capacity',
  );

  validateRange(
    vehicle.estimatedRangeKm,
    JOURNEY_LIMITS.minimumEstimatedRangeKm,
    JOURNEY_LIMITS.maximumEstimatedRangeKm,
    'Estimated vehicle range',
  );

  validateRange(
    vehicle.startingSocPercentage,
    JOURNEY_LIMITS.minimumStartingSocPercentage,
    JOURNEY_LIMITS.maximumStartingSocPercentage,
    'Starting battery percentage',
  );

  validateRange(
    vehicle.minimumSocPercentage,
    JOURNEY_LIMITS.minimumReservePercentage,
    JOURNEY_LIMITS.maximumReservePercentage,
    'Minimum battery reserve',
  );

  validateRange(
    vehicle.targetSocPercentage,
    JOURNEY_LIMITS.minimumTargetSocPercentage,
    JOURNEY_LIMITS.maximumTargetSocPercentage,
    'Target battery percentage',
  );

  validateRange(
    vehicle.maximumChargingPowerKw,
    JOURNEY_LIMITS.minimumVehicleChargingPowerKw,
    JOURNEY_LIMITS.maximumVehicleChargingPowerKw,
    'Maximum vehicle charging power',
  );

  validateRange(
    vehicle.chargingEfficiencyPercentage ??
      JOURNEY_DEFAULTS.chargingEfficiencyPercentage,

    JOURNEY_LIMITS.minimumChargingEfficiencyPercentage,
    JOURNEY_LIMITS.maximumChargingEfficiencyPercentage,

    'Charging efficiency',
  );

  if (
    vehicle.targetSocPercentage <=
    vehicle.minimumSocPercentage
  ) {
    throw new JourneyBatteryError(
      'Target battery percentage must exceed the minimum battery reserve.',
    );
  }

  if (
    !Array.isArray(vehicle.connectorTypes) ||
    vehicle.connectorTypes.length === 0 ||
    vehicle.connectorTypes.length >
      JOURNEY_LIMITS.maximumConnectorTypes ||
    vehicle.connectorTypes.some(
      (connector) =>
        typeof connector !== 'string' ||
        connector.trim().length === 0,
    )
  ) {
    throw new JourneyBatteryError(
      'At least one valid connector type is required.',
    );
  }
}

// ============================================
// BATTERY MODEL
// ============================================

export function createBatteryModel(
  vehicle: JourneyVehicle,
): JourneyBatteryModel {
  validateJourneyVehicle(vehicle);

  const capacity =
    vehicle.batteryCapacityKwh;

  const consumption =
    capacity / vehicle.estimatedRangeKm;

  return {
    batteryCapacityKwh: capacity,

    estimatedConsumptionKwhPerKm:
      consumption,

    estimatedConsumptionKwhPer100Km:
      consumption * 100,

    startingEnergyKwh:
      capacity *
      vehicle.startingSocPercentage / 100,

    minimumEnergyKwh:
      capacity *
      vehicle.minimumSocPercentage / 100,

    targetEnergyKwh:
      capacity *
      vehicle.targetSocPercentage / 100,

    chargingEfficiencyPercentage:
      vehicle.chargingEfficiencyPercentage ??
      JOURNEY_DEFAULTS.chargingEfficiencyPercentage,
  };
}

// ============================================
// BATTERY STATE
// ============================================

export function createBatteryState(
  model: JourneyBatteryModel,
  energyKwh: number,
): JourneyBatteryState {
  if (!Number.isFinite(energyKwh)) {
    throw new JourneyBatteryError(
      'Battery energy must be a finite number.',
    );
  }

  const availableEnergy = clamp(
    energyKwh,
    0,
    model.batteryCapacityKwh,
  );

  return {
    energyKwh: availableEnergy,

    socPercentage:
      availableEnergy /
      model.batteryCapacityKwh * 100,

    estimatedRemainingRangeKm:
      availableEnergy /
      model.estimatedConsumptionKwhPerKm,

    reserveMaintained:
      energyKwh + EPSILON >=
      model.minimumEnergyKwh,
  };
}

export function getStartingBatteryState(
  model: JourneyBatteryModel,
): JourneyBatteryState {
  return createBatteryState(
    model,
    model.startingEnergyKwh,
  );
}

// ============================================
// DRIVING ENERGY REQUIREMENTS
// ============================================

export function calculateDrivingEnergy(
  model: JourneyBatteryModel,
  distanceKm: number,
): number {
  validateNonNegative(
    distanceKm,
    'Driving distance',
  );

  return (
    distanceKm *
    model.estimatedConsumptionKwhPerKm
  );
}

export function calculateAvailableRange(
  model: JourneyBatteryModel,
  currentEnergyKwh: number,
  preserveReserve = true,
): number {
  validateNonNegative(
    currentEnergyKwh,
    'Current battery energy',
  );

  const availableEnergy = Math.max(
    0,

    Math.min(
      currentEnergyKwh,
      model.batteryCapacityKwh,
    ) -
    (
      preserveReserve
        ? model.minimumEnergyKwh
        : 0
    ),
  );

  return (
    availableEnergy /
    model.estimatedConsumptionKwhPerKm
  );
}

// ============================================
// REACHABILITY
// ============================================

export function canReachDistance(
  model: JourneyBatteryModel,
  currentEnergyKwh: number,
  distanceKm: number,
  preserveReserve = true,
): boolean {
  validateNonNegative(
    currentEnergyKwh,
    'Current battery energy',
  );

  const requiredEnergy =
    calculateDrivingEnergy(
      model,
      distanceKm,
    );

  const reserveEnergy =
    preserveReserve
      ? model.minimumEnergyKwh
      : 0;

  const availableEnergy = Math.min(
    currentEnergyKwh,
    model.batteryCapacityKwh,
  );

  return (
    availableEnergy + EPSILON >=
    requiredEnergy + reserveEnergy
  );
}

// ============================================
// SIMULATE DRIVING
// ============================================

export function simulateDriving(
  model: JourneyBatteryModel,
  currentEnergyKwh: number,
  distanceKm: number,
): JourneyBatteryState {
  validateNonNegative(
    currentEnergyKwh,
    'Current battery energy',
  );

  const requiredEnergy =
    calculateDrivingEnergy(
      model,
      distanceKm,
    );

  const availableEnergy = Math.min(
    currentEnergyKwh,
    model.batteryCapacityKwh,
  );

  if (
    requiredEnergy >
    availableEnergy + EPSILON
  ) {
    throw new JourneyBatteryError(
      'Insufficient battery energy to complete this driving segment.',
    );
  }

  return createBatteryState(
    model,
    Math.max(
      0,
      availableEnergy - requiredEnergy,
    ),
  );
}

// ============================================
// REQUIRED DEPARTURE ENERGY
// ============================================

export function calculateRequiredDepartureEnergy(
  model: JourneyBatteryModel,
  distanceKm: number,
  additionalDistanceKm = 0,
): number {
  validateNonNegative(
    distanceKm,
    'Driving distance',
  );

  validateNonNegative(
    additionalDistanceKm,
    'Additional driving distance',
  );

  const drivingEnergy =
    calculateDrivingEnergy(
      model,
      distanceKm + additionalDistanceKm,
    );

  return (
    drivingEnergy +
    model.minimumEnergyKwh
  );
}

// ============================================
// CHARGING TARGET
// ============================================

export function calculateChargingTarget(
  model: JourneyBatteryModel,
  currentEnergyKwh: number,
  requiredDepartureEnergyKwh: number,
): number | null {
  validateNonNegative(
    currentEnergyKwh,
    'Current battery energy',
  );

  validateNonNegative(
    requiredDepartureEnergyKwh,
    'Required departure energy',
  );

  if (
    requiredDepartureEnergyKwh >
    model.batteryCapacityKwh + EPSILON
  ) {
    return null;
  }

  return clamp(
    Math.max(
      currentEnergyKwh,
      model.targetEnergyKwh,
      requiredDepartureEnergyKwh,
    ),

    0,
    model.batteryCapacityKwh,
  );
}

// ============================================
// CHARGING TIME ESTIMATION
// ============================================

export function estimateCharging(
  model: JourneyBatteryModel,
  vehicle: JourneyVehicle,
  arrivalEnergyKwh: number,
  targetEnergyKwh: number,
  chargerPowerKw: number,
): JourneyChargingEstimate {
  validateRange(
    arrivalEnergyKwh,
    0,
    model.batteryCapacityKwh,
    'Arrival battery energy',
  );

  validateRange(
    targetEnergyKwh,
    0,
    model.batteryCapacityKwh,
    'Target battery energy',
  );

  if (
    !Number.isFinite(chargerPowerKw) ||
    chargerPowerKw <= 0
  ) {
    throw new JourneyBatteryError(
      'Charger power must be greater than zero.',
    );
  }

  validateRange(
    vehicle.maximumChargingPowerKw,
    JOURNEY_LIMITS.minimumVehicleChargingPowerKw,
    JOURNEY_LIMITS.maximumVehicleChargingPowerKw,
    'Maximum vehicle charging power',
  );

  const capacity =
    model.batteryCapacityKwh;

  const departureEnergy = Math.max(
    arrivalEnergyKwh,
    targetEnergyKwh,
  );

  const effectivePower = Math.min(
    chargerPowerKw,
    vehicle.maximumChargingPowerKw,
  );

  const efficiency =
    model.chargingEfficiencyPercentage / 100;

  const energyAdded =
    departureEnergy - arrivalEnergyKwh;

  const gridEnergy =
    energyAdded / efficiency;

  // Simplified two-stage charging curve.
  // Charging power is reduced above 80% SOC.

  const taperThresholdEnergy =
    capacity *
    JOURNEY_DEFAULTS
      .chargingTaperThresholdPercentage / 100;

  const normalChargingEnergy = Math.max(
    0,

    Math.min(
      departureEnergy,
      taperThresholdEnergy,
    ) -
    Math.min(
      arrivalEnergyKwh,
      taperThresholdEnergy,
    ),
  );

  const taperedChargingEnergy =
    Math.max(
      0,
      energyAdded - normalChargingEnergy,
    );

  const normalBatteryPower =
    effectivePower * efficiency;

  const taperedBatteryPower =
    normalBatteryPower *
    JOURNEY_DEFAULTS.chargingTaperPowerFactor;

  const normalChargingHours =
    normalChargingEnergy /
    normalBatteryPower;

  const taperedChargingHours =
    taperedChargingEnergy /
    taperedBatteryPower;

  const chargingMinutes =
    Math.ceil(
      (
        normalChargingHours +
        taperedChargingHours
      ) * 60,
    );

  return {
    arrivalSocPercentage:
      arrivalEnergyKwh / capacity * 100,

    departureSocPercentage:
      departureEnergy / capacity * 100,

    energyAddedToBatteryKwh:
      energyAdded,

    estimatedGridEnergyKwh:
      gridEnergy,

    chargerPowerKw,

    vehiclePowerLimitKw:
      vehicle.maximumChargingPowerKw,

    effectiveChargingPowerKw:
      effectivePower,

    chargingEfficiencyPercentage:
      model.chargingEfficiencyPercentage,

    estimatedChargingMinutes:
      chargingMinutes,

    taperIncluded:
      taperedChargingEnergy > EPSILON,
  };
}

// ============================================
// SIMULATE CHARGING
// ============================================

export function simulateCharging(
  model: JourneyBatteryModel,
  arrivalEnergyKwh: number,
  charging: JourneyChargingEstimate,
): JourneyBatteryState {
  validateRange(
    arrivalEnergyKwh,
    0,
    model.batteryCapacityKwh,
    'Arrival battery energy',
  );

  validateNonNegative(
    charging.energyAddedToBatteryKwh,
    'Added battery energy',
  );

  return createBatteryState(
    model,
    arrivalEnergyKwh +
      charging.energyAddedToBatteryKwh,
  );
}

// ============================================
// PUBLIC SERVICE
// ============================================

export const journeyBatteryService = {
  validateVehicle: validateJourneyVehicle,

  createModel: createBatteryModel,
  createState: createBatteryState,

  getStartingState: getStartingBatteryState,

  calculateDrivingEnergy,
  calculateAvailableRange,
  canReachDistance,
  simulateDriving,

  calculateRequiredDepartureEnergy,
  calculateChargingTarget,

  estimateCharging,
  simulateCharging,
};
