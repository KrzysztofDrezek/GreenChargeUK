
import type {
  ChargerImportInput,
  ChargerImportOptions,
} from '../types/charger.types.js';

import type {
  ChargerAttribution,
  OpenChargeMapResult,
} from './open-charge-map.service.js';

const EARTH_RADIUS_KM = 6371.0088;

// Small tolerance for geographic rounding differences.
const RADIUS_TOLERANCE_KM = 0.05;

// Known suspicious records identified during diagnostics.
const EXCLUDED_EXTERNAL_IDS = new Set<number>([
  510386,
]);

const TEST_STATION_PATTERNS: RegExp[] = [
  /^qa[\s_-]+test(?:[\s_-]+|$)/i,
  /^test[\s_-]+station(?:[\s_-]+|$)/i,
  /^dummy[\s_-]+station(?:[\s_-]+|$)/i,
  /^fake[\s_-]+station(?:[\s_-]+|$)/i,
  /^sample[\s_-]+station(?:[\s_-]+|$)/i,
];

export type ChargerRejectionReason =
  | 'KNOWN_TEST_RECORD'
  | 'SUSPECTED_TEST_RECORD'
  | 'INVALID_COORDINATES'
  | 'COUNTRY_MISMATCH'
  | 'OUTSIDE_SEARCH_RADIUS'
  | 'MISSING_ATTRIBUTION';

export interface RejectedCharger {
  externalId: number;

  name: string;

  reason: ChargerRejectionReason;

  distanceKm: number | null;
}

export interface ValidatedCharger {
  charger: ChargerImportInput;

  attribution: ChargerAttribution;

  distanceKm: number | null;
}

export interface ChargerQualityResult {
  received: number;

  accepted: number;

  rejected: number;

  skippedByApiParser: number;

  chargers: ValidatedCharger[];

  rejectedChargers: RejectedCharger[];

  checkedAt: string;
}

function degreesToRadians(
  degrees: number,
): number {
  return degrees * (Math.PI / 180);
}

export function areValidCoordinates(
  latitude: number,
  longitude: number,
): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function calculateDistanceKm(
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number,
): number {
  if (
    !areValidCoordinates(latitudeA, longitudeA) ||
    !areValidCoordinates(latitudeB, longitudeB)
  ) {
    throw new RangeError(
      'Invalid geographic coordinates.',
    );
  }

  const latitudeDifference =
    degreesToRadians(latitudeB - latitudeA);

  const longitudeDifference =
    degreesToRadians(longitudeB - longitudeA);

  const firstLatitude =
    degreesToRadians(latitudeA);

  const secondLatitude =
    degreesToRadians(latitudeB);

  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;

  const clampedHaversine = Math.min(
    1,
    Math.max(0, haversine),
  );

  const centralAngle =
    2 * Math.atan2(
      Math.sqrt(clampedHaversine),
      Math.sqrt(1 - clampedHaversine),
    );

  return EARTH_RADIUS_KM * centralAngle;
}

export function isKnownTestStation(
  externalId: number,
): boolean {
  return EXCLUDED_EXTERNAL_IDS.has(externalId);
}

export function isSuspectedTestStation(
  name: string,
): boolean {
  const normalisedName = name.trim();

  return TEST_STATION_PATTERNS.some(
    (pattern) => pattern.test(normalisedName),
  );
}

export function hasValidAttribution(
  attribution: ChargerAttribution | undefined,
): attribution is ChargerAttribution {
  if (!attribution) {
    return false;
  }

  if (
    !attribution.providerName?.trim() ||
    !attribution.license?.trim() ||
    !attribution.sourceUrl.trim()
  ) {
    return false;
  }

  try {
    const sourceUrl = new URL(
      attribution.sourceUrl,
    );

    return (
      sourceUrl.protocol === 'https:' &&
      sourceUrl.hostname === 'openchargemap.org' &&
      sourceUrl.pathname ===
        `/site/poi/details/${attribution.externalId}`
    );
  } catch {
    return false;
  }
}

function calculateSearchDistance(
  charger: ChargerImportInput,
  options: ChargerImportOptions,
): number | null {
  if (
    options.latitude === undefined ||
    options.longitude === undefined
  ) {
    return null;
  }

  return calculateDistanceKm(
    options.latitude,
    options.longitude,
    charger.latitude,
    charger.longitude,
  );
}

function getRejectionReason(
  charger: ChargerImportInput,
  countryCode: string,
): ChargerRejectionReason | null {
  if (isKnownTestStation(charger.externalId)) {
    return 'KNOWN_TEST_RECORD';
  }

  if (isSuspectedTestStation(charger.name)) {
    return 'SUSPECTED_TEST_RECORD';
  }

  if (
    !areValidCoordinates(
      charger.latitude,
      charger.longitude,
    )
  ) {
    return 'INVALID_COORDINATES';
  }

  if (charger.countryCode !== countryCode) {
    return 'COUNTRY_MISMATCH';
  }

  return null;
}

export function validateChargerImport(
  result: OpenChargeMapResult,
  options: ChargerImportOptions = {},
): ChargerQualityResult {
  const acceptedChargers: ValidatedCharger[] = [];

  const rejectedChargers: RejectedCharger[] = [];

  const attributionById = new Map(
    result.attribution.map(
      (attribution) => [
        attribution.externalId,
        attribution,
      ],
    ),
  );

  const countryCode =
    options.countryCode
      ?.trim()
      .toUpperCase() ?? result.countryCode;

  for (const charger of result.chargers) {
    let reason = getRejectionReason(
      charger,
      countryCode,
    );

    let distanceKm: number | null = null;

    const attribution = attributionById.get(
      charger.externalId,
    );

    if (reason === null) {
      distanceKm = calculateSearchDistance(
        charger,
        options,
      );

      if (
        distanceKm !== null &&
        options.radiusKm !== undefined &&
        distanceKm >
          options.radiusKm + RADIUS_TOLERANCE_KM
      ) {
        reason = 'OUTSIDE_SEARCH_RADIUS';
      }
    }

    if (reason !== null) {
      rejectedChargers.push({
        externalId: charger.externalId,

        name: charger.name,

        reason,

        distanceKm,
      });

      continue;
    }

    if (!hasValidAttribution(attribution)) {
      rejectedChargers.push({
        externalId: charger.externalId,

        name: charger.name,

        reason: 'MISSING_ATTRIBUTION',

        distanceKm,
      });

      continue;
    }

    acceptedChargers.push({
      charger,

      attribution,

      distanceKm,
    });
  }

  return {
    received: result.received,

    accepted: acceptedChargers.length,

    rejected: rejectedChargers.length,

    skippedByApiParser: result.skipped,

    chargers: acceptedChargers,

    rejectedChargers,

    checkedAt: new Date().toISOString(),
  };
}
