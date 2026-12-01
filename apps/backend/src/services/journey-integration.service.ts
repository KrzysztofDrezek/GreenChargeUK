
import {
  searchChargers,
} from '../repositories/charger.repository.js';

import {
  classifyChargerAccess,
} from './charger-access.service.js';

import {
  calculateReservationTimeRange,
  getDemoReservationAvailability,
  MIN_RESERVATION_HOURS,
  MAX_RESERVATION_HOURS,
} from './reservation.service.js';

import {
  getJourneyEnergyForecast,
} from './journey-energy.service.js';

import type {
  JourneyCorridorCharger,
} from './journey-corridor.service.js';

import type {
  JourneyRouteDependencies,
} from '../routes/journey.routes.js';

// ============================================
// CONFIGURATION
// ============================================

const COUNTRY_CODE = 'GB';

const PAGE_SIZE = 100;

const PAGE_BATCH_SIZE = 4;

const MAXIMUM_CATALOGUE_SIZE = 20_000;

const CATALOGUE_CACHE_TTL_MS = 5 * 60 * 1000;

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

// ============================================
// CATALOGUE CACHE
// ============================================

interface JourneyCatalogueCache {
  chargers: readonly JourneyCorridorCharger[];

  fetchedAt: string;

  expiresAt: number;
}

let catalogueCache:
  JourneyCatalogueCache | null = null;

let pendingCatalogueRequest:
  Promise<JourneyCatalogueCache> | null = null;

// ============================================
// CHARGER MAPPING
// ============================================

function prepareCharger(
  charger: JourneyCorridorCharger,
): JourneyCorridorCharger {
  return {
    ...charger,

    access:
      charger.access ??
      classifyChargerAccess(
        charger.usageType,
      ),
  };
}

// ============================================
// DATABASE PAGE LOADING
// ============================================

async function loadCataloguePage(
  offset: number,
) {
  return searchChargers({
    countryCode: COUNTRY_CODE,

    sortBy: 'name',

    sortDirection: 'asc',

    limit: PAGE_SIZE,

    offset,
  });
}

// ============================================
// COMPLETE CATALOGUE LOADING
// ============================================

async function fetchJourneyCatalogue():
  Promise<JourneyCatalogueCache> {
  const firstPage =
    await loadCataloguePage(0);

  const total = firstPage.total;

  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    total > MAXIMUM_CATALOGUE_SIZE
  ) {
    throw new Error(
      'The charging station catalogue exceeds the supported size.',
    );
  }

  const chargers = new Map<
    string,
    JourneyCorridorCharger
  >();

  function addChargers(
    entries: readonly JourneyCorridorCharger[],
  ): void {
    for (const charger of entries) {
      if (
        charger.countryCode !== COUNTRY_CODE
      ) {
        continue;
      }

      chargers.set(
        charger.id,
        prepareCharger(charger),
      );
    }
  }

  addChargers(firstPage.chargers);

  const offsets: number[] = [];

  for (
    let offset = PAGE_SIZE;
    offset < total;
    offset += PAGE_SIZE
  ) {
    offsets.push(offset);
  }

  // Load pages in bounded batches rather than
  // creating an unlimited number of DB requests.

  for (
    let index = 0;
    index < offsets.length;
    index += PAGE_BATCH_SIZE
  ) {
    const batch = offsets.slice(
      index,
      index + PAGE_BATCH_SIZE,
    );

    const pages = await Promise.all(
      batch.map(
        (offset) =>
          loadCataloguePage(offset),
      ),
    );

    for (const page of pages) {
      if (page.total !== total) {
        throw new Error(
          'The charger catalogue changed during loading.',
        );
      }

      addChargers(page.chargers);
    }
  }

  // Never silently cache an incomplete catalogue.

  if (chargers.size !== total) {
    throw new Error(
      'The complete charging station catalogue could not be loaded.',
    );
  }

  const now = Date.now();

  const result: JourneyCatalogueCache = {
    chargers: [...chargers.values()],

    fetchedAt:
      new Date(now).toISOString(),

    expiresAt:
      now + CATALOGUE_CACHE_TTL_MS,
  };

  return result;
}

// ============================================
// CACHED JOURNEY CATALOGUE
// ============================================

export async function loadJourneyChargers():
  Promise<readonly JourneyCorridorCharger[]> {
  const now = Date.now();

  if (
    catalogueCache &&
    catalogueCache.expiresAt > now
  ) {
    return catalogueCache.chargers;
  }

  if (pendingCatalogueRequest) {
    const result =
      await pendingCatalogueRequest;

    return result.chargers;
  }

  const request = fetchJourneyCatalogue()
    .then((result) => {
      catalogueCache = result;

      return result;
    })
    .finally(() => {
      pendingCatalogueRequest = null;
    });

  pendingCatalogueRequest = request;

  const result = await request;

  return result.chargers;
}

// ============================================
// RESERVATION WINDOW
// ============================================

export interface JourneyReservationWindow {
  startsAt: string;

  endsAt: string;

  durationHours: number;

  estimatedChargingMinutes: number;
}

export function createJourneyReservationWindow(
  from: string,

  to: string,

  now = Date.now(),
): JourneyReservationWindow | null {
  const startTime = Date.parse(from);
  const endTime = Date.parse(to);

  if (
    !Number.isFinite(startTime) ||
    !Number.isFinite(endTime) ||
    !Number.isFinite(now) ||
    endTime <= startTime ||
    startTime <= now
  ) {
    return null;
  }

  const durationMs =
    endTime - startTime;

  const durationHours = Math.max(
    MIN_RESERVATION_HOURS,

    Math.ceil(
      durationMs /
      MILLISECONDS_PER_HOUR,
    ),
  );

  if (
    durationHours >
    MAX_RESERVATION_HOURS
  ) {
    return null;
  }

  const reservationRange =
    calculateReservationTimeRange(
      new Date(startTime).toISOString(),

      durationHours,

      now,
    );

  return {
    ...reservationRange,

    estimatedChargingMinutes:
      durationMs / 60_000,
  };
}

// ============================================
// SIMULATED RESERVATION AVAILABILITY
// ============================================

export async function checkJourneyReservationAvailability(
  chargerId: string,

  from: string,

  to: string,
): Promise<boolean> {
  const reservationWindow =
    createJourneyReservationWindow(
      from,
      to,
    );

  if (!reservationWindow) {
    return false;
  }

  try {
    const availability =
      await getDemoReservationAvailability(
        chargerId,
        {
          from:
            reservationWindow.startsAt,

          to:
            reservationWindow.endsAt,
        },
      );

    const requestedStart = Date.parse(
      reservationWindow.startsAt,
    );

    const requestedEnd = Date.parse(
      reservationWindow.endsAt,
    );

    // Reservation intervals use [start, end).
    // Adjacent reservations do not overlap.

    const hasConflict =
      availability.reservedSlots.some(
        (slot) => {
          const reservedStart =
            Date.parse(slot.startsAt);

          const reservedEnd =
            Date.parse(slot.endsAt);

          if (
            !Number.isFinite(reservedStart) ||
            !Number.isFinite(reservedEnd) ||
            reservedEnd <= reservedStart
          ) {
            return true;
          }

          return (
            reservedStart < requestedEnd &&
            reservedEnd > requestedStart
          );
        },
      );

    return !hasConflict;
  } catch {
    // An unavailable calendar must never
    // be presented as confirmed availability.

    return false;
  }
}

// ============================================
// CATALOGUE CACHE MANAGEMENT
// ============================================

export function clearJourneyCatalogueCache():
  void {
  catalogueCache = null;
}

export function getJourneyCatalogueCacheStatus(): {
  cached: boolean;

  chargerCount: number;

  fetchedAt: string | null;

  expiresAt: string | null;

  loading: boolean;
} {
  const validCache =
    catalogueCache &&
    catalogueCache.expiresAt > Date.now()
      ? catalogueCache
      : null;

  return {
    cached: validCache !== null,

    chargerCount:
      validCache?.chargers.length ?? 0,

    fetchedAt:
      validCache?.fetchedAt ?? null,

    expiresAt:
      validCache
        ? new Date(
            validCache.expiresAt,
          ).toISOString()
        : null,

    loading:
      pendingCatalogueRequest !== null,
  };
}

// ============================================
// JOURNEY ROUTER DEPENDENCIES
// ============================================

export const journeyIntegrationDependencies:
  JourneyRouteDependencies = {
    loadChargers:
      loadJourneyChargers,

    getEnergyForecast:
      getJourneyEnergyForecast,

    checkReservationAvailability:
      checkJourneyReservationAvailability,
  };

// ============================================
// PUBLIC SERVICE
// ============================================

export const journeyIntegrationService = {
  loadChargers:
    loadJourneyChargers,

  createReservationWindow:
    createJourneyReservationWindow,

  checkReservationAvailability:
    checkJourneyReservationAvailability,

  clearCatalogueCache:
    clearJourneyCatalogueCache,

  getCatalogueCacheStatus:
    getJourneyCatalogueCacheStatus,

  dependencies:
    journeyIntegrationDependencies,
};
