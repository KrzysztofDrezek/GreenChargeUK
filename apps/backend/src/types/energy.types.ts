
export const CLEAN_ENERGY_SOURCES = [
  'biomass',
  'nuclear',
  'hydro',
  'wind',
  'solar',
] as const;

export type CleanEnergySource =
  (typeof CLEAN_ENERGY_SOURCES)[number];

export const ENERGY_INTERVAL_MINUTES = 30;

export const MIN_CHARGING_HOURS = 1;
export const MAX_CHARGING_HOURS = 6;

export type EnergySource = string;

export interface GenerationMixEntry {
  fuel: EnergySource;
  perc: number;
}

export interface GenerationInterval {
  from: string;
  to: string;
  generationmix: GenerationMixEntry[];
}

export interface CarbonIntensityResponse {
  data: GenerationInterval[];
}

export interface EnergyDateRange {
  from: string;
  to: string;
}

export type EnergyDataStatus =
  | 'complete'
  | 'partial'
  | 'unavailable';

export interface EnergySourceAverage {
  fuel: EnergySource;
  percentage: number;
  isClean: boolean;
}

export interface DailyEnergyMix {
  date: string;
  from: string;
  to: string;
  sources: EnergySourceAverage[];
  cleanEnergyPercentage: number | null;
  expectedIntervals: number;
  availableIntervals: number;
  missingIntervals: number;
  coveragePercentage: number;
  status: EnergyDataStatus;
}

export interface EnergyMixResult {
  range: EnergyDateRange;
  timezone: string;
  days: DailyEnergyMix[];
  cleanestDay: string | null;
  status: EnergyDataStatus;
  fetchedAt: string;
}

export interface ChargingWindow {
  from: string;
  to: string;
  durationHours: number;
  averageCleanEnergyPercentage: number;
  intervalCount: number;
}

export interface ChargingWindowResult {
  range: EnergyDateRange;
  timezone: string;
  durationHours: number;
  bestWindow: ChargingWindow | null;
  evaluatedWindows: number;
  expectedIntervals: number;
  availableIntervals: number;
  status: EnergyDataStatus;
  fetchedAt: string;
}
