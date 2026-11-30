
import { apiClient } from './api.client';

import {
  CHARGING_DURATIONS,
} from '../types/settings.types';

import type {
  ChargingDuration,
} from '../types/settings.types';

import type {
  EnergyMixResponse,
  BestChargingWindowResponse,
} from '../types/energy.types';

// ============================================
// GREENCHARGE UK
// Energy API Service
// ============================================

const ENERGY_ENDPOINTS = {
  mix: '/energy/mix',
  bestWindow: '/energy/best-window',
} as const;

// ============================================
// REQUEST OPTIONS
// ============================================

interface EnergyRequestOptions {
  signal?: AbortSignal;
}

// ============================================
// THREE-DAY ENERGY MIX
// ============================================

export async function getEnergyMix(
  options: EnergyRequestOptions = {},
): Promise<EnergyMixResponse> {
  return apiClient.get<EnergyMixResponse>(
    ENERGY_ENDPOINTS.mix,
    {
      signal: options.signal,
    },
  );
}

// ============================================
// BEST CHARGING WINDOW
// ============================================

export async function getBestChargingWindow(
  duration: ChargingDuration,
  options: EnergyRequestOptions = {},
): Promise<BestChargingWindowResponse> {
  if (!CHARGING_DURATIONS.includes(duration)) {
    throw new RangeError(
      'Charging duration must be between 1 and 6 whole hours.',
    );
  }

  return apiClient.get<BestChargingWindowResponse>(
    ENERGY_ENDPOINTS.bestWindow,
    {
      query: {
        duration,
      },

      signal: options.signal,
    },
  );
}

// ============================================
// ENERGY API SERVICE
// ============================================

export const energyApi = {
  getMix: getEnergyMix,

  getBestWindow: getBestChargingWindow,
};
