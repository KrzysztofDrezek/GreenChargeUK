
import type {
  ChargingDuration,
} from './settings.types';

// ============================================
// GREENCHARGE UK
// Energy API Types
// ============================================

// ============================================
// ENERGY SOURCES
// ============================================

export const ENERGY_FUELS = [
  'biomass',
  'coal',
  'imports',
  'gas',
  'nuclear',
  'other',
  'hydro',
  'solar',
  'wind',
] as const;

export type EnergyFuel =
  (typeof ENERGY_FUELS)[number];

export const CLEAN_ENERGY_FUELS = [
  'biomass',
  'nuclear',
  'hydro',
  'solar',
  'wind',
] as const satisfies readonly EnergyFuel[];

export type CleanEnergyFuel =
  (typeof CLEAN_ENERGY_FUELS)[number];

// ============================================
// DATA AVAILABILITY
// ============================================

export type EnergyDataStatus =
  | 'complete'
  | 'partial'
  | 'unavailable';

// ============================================
// DATE RANGE
// ============================================

export interface EnergyDateRange {
  from: string;
  to: string;
}

// ============================================
// ENERGY SOURCE BREAKDOWN
// ============================================

export interface EnergySource {
  fuel: EnergyFuel;
  percentage: number;
  isClean: boolean;
}

// ============================================
// DAILY ENERGY MIX
// ============================================

export interface DailyEnergyMix {
  date: string;

  from: string;
  to: string;

  sources: EnergySource[];

  cleanEnergyPercentage: number | null;

  expectedIntervals: number;
  availableIntervals: number;
  missingIntervals: number;

  coveragePercentage: number;

  status: EnergyDataStatus;
}

// ============================================
// THREE-DAY ENERGY FORECAST
// ============================================

export interface EnergyMixResponse {
  range: EnergyDateRange;

  timezone: string;

  days: DailyEnergyMix[];

  cleanestDay: string | null;

  status: EnergyDataStatus;

  fetchedAt: string;
}

// ============================================
// BEST CHARGING WINDOW
// ============================================

export interface ChargingWindow {
  from: string;
  to: string;

  durationHours: ChargingDuration;

  averageCleanEnergyPercentage: number;

  intervalCount: number;
}

// ============================================
// BEST CHARGING WINDOW RESPONSE
// ============================================

export interface BestChargingWindowResponse {
  range: EnergyDateRange;

  timezone: string;

  durationHours: ChargingDuration;

  bestWindow: ChargingWindow | null;

  evaluatedWindows: number;

  expectedIntervals: number;
  availableIntervals: number;

  status: EnergyDataStatus;

  fetchedAt: string;
}

// ============================================
// API REQUEST PARAMETERS
// ============================================

export interface BestChargingWindowQuery {
  duration: ChargingDuration;
}

// ============================================
// ENERGY SOURCE DISPLAY LABELS
// ============================================

export const ENERGY_FUEL_LABELS:
  Readonly<Record<EnergyFuel, string>> = {
    biomass: 'Biomass',
    coal: 'Coal',
    imports: 'Imports',
    gas: 'Gas',
    nuclear: 'Nuclear',
    other: 'Other',
    hydro: 'Hydro',
    solar: 'Solar',
    wind: 'Wind',
  };

// ============================================
// ENERGY SOURCE THEME COLOURS
// ============================================

export const ENERGY_FUEL_COLOURS:
  Readonly<Record<EnergyFuel, string>> = {
    biomass: 'var(--energy-biomass)',
    coal: 'var(--energy-coal)',
    imports: 'var(--energy-imports)',
    gas: 'var(--energy-gas)',
    nuclear: 'var(--energy-nuclear)',
    other: 'var(--energy-other)',
    hydro: 'var(--energy-hydro)',
    solar: 'var(--energy-solar)',
    wind: 'var(--energy-wind)',
  };

// ============================================
// ENERGY DATA STATUS LABELS
// ============================================

export const ENERGY_STATUS_LABELS:
  Readonly<Record<EnergyDataStatus, string>> = {
    complete: 'Complete data',
    partial: 'Partial data',
    unavailable: 'Data unavailable',
  };
