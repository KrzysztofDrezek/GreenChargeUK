
import {
  JOURNEY_DEFAULTS,
  JOURNEY_LIMITS,
} from '../types/journey.types.js';

import type {
  JourneyCoordinates,
  JourneyRoadRoute,
  JourneyRouteCoordinate,
  JourneyVehicle,
  JourneyPreferences,
  JourneyChargerCandidate,
  JourneyCompatibleConnector,
  JourneyChargerAccess,
} from '../types/journey.types.js';

import type {
  Charger,
} from '../types/charger.types.js';

// ============================================
// CONFIGURATION
// ============================================

const EARTH_RADIUS_KM = 6371.0088;
const DEGREES_TO_RADIANS = Math.PI / 180;
const EPSILON = 0.00000001;
const CANDIDATE_BUCKET_SIZE_KM = 20;

// ============================================
// CHARGER INPUT MODEL
// ============================================

export interface JourneyCorridorCharger
  extends Charger {
  access?: {
    category: JourneyChargerAccess;
  };
}

// ============================================
// INTERNAL TYPES
// ============================================

interface GeographicalBounds {
  minLatitude: number;
  maxLatitude: number;
  minLongitude: number;
  maxLongitude: number;
}

interface RouteSegment extends GeographicalBounds {
  index: number;
  start: JourneyCoordinates;
  end: JourneyCoordinates;
  lengthKm: number;
  distanceBeforeKm: number;
}

export interface JourneyRouteProjection {
  distanceAlongRouteKm: number;
  distanceFromRouteKm: number;
  routeSegmentIndex: number;
  projectedLocation: JourneyCoordinates;
}

interface RouteCorridorIndex
  extends GeographicalBounds {
  segments: RouteSegment[];
  geometryLengthKm: number;
  roadDistanceKm: number;
}

// ============================================
// COORDINATE UTILITIES
// ============================================

function toRadians(value: number): number {
  return value * DEGREES_TO_RADIANS;
}

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.max(
    minimum,
    Math.min(maximum, value),
  );
}

function isValidCoordinates(
  point: JourneyCoordinates,
): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    point.longitude >= -180 &&
    point.longitude <= 180
  );
}

function toCoordinates(
  point: JourneyRouteCoordinate,
): JourneyCoordinates {
  return {
    longitude: point[0],
    latitude: point[1],
  };
}

// ============================================
// GEOGRAPHICAL DISTANCE
// ============================================

export function calculateGeographicalDistance(
  first: JourneyCoordinates,
  second: JourneyCoordinates,
): number {
  const latitude1 = toRadians(first.latitude);
  const latitude2 = toRadians(second.latitude);

  const latitudeDifference = toRadians(
    second.latitude - first.latitude,
  );

  const longitudeDifference = toRadians(
    second.longitude - first.longitude,
  );

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(latitude1) *
      Math.cos(latitude2) *
      Math.sin(longitudeDifference / 2) ** 2;

  return (
    2 *
    EARTH_RADIUS_KM *
    Math.asin(Math.sqrt(clamp(a, 0, 1)))
  );
}

// ============================================
// ROUTE CORRIDOR INDEX
// ============================================

function createRouteIndex(
  route: JourneyRoadRoute,
): RouteCorridorIndex {
  const coordinates = route.geometry.coordinates;
  const segments: RouteSegment[] = [];

  let accumulatedDistance = 0;

  let minLatitude = Infinity;
  let maxLatitude = -Infinity;
  let minLongitude = Infinity;
  let maxLongitude = -Infinity;

  if (
    !Number.isFinite(route.distanceKm) ||
    route.distanceKm < 0
  ) {
    throw new Error('Invalid route distance.');
  }

  for (const coordinate of coordinates) {
    const point = toCoordinates(coordinate);

    if (!isValidCoordinates(point)) {
      throw new Error(
        'Route geometry contains invalid coordinates.',
      );
    }

    minLatitude = Math.min(minLatitude, point.latitude);
    maxLatitude = Math.max(maxLatitude, point.latitude);

    minLongitude = Math.min(minLongitude, point.longitude);
    maxLongitude = Math.max(maxLongitude, point.longitude);
  }

  for (
    let index = 0;
    index < coordinates.length - 1;
    index += 1
  ) {
    const first = coordinates[index];
    const second = coordinates[index + 1];

    if (!first || !second) {
      continue;
    }

    const start = toCoordinates(first);
    const end = toCoordinates(second);

    const lengthKm = calculateGeographicalDistance(
      start,
      end,
    );

    if (lengthKm <= EPSILON) {
      continue;
    }

    segments.push({
      index,
      start,
      end,
      lengthKm,

      distanceBeforeKm: accumulatedDistance,

      minLatitude: Math.min(
        start.latitude,
        end.latitude,
      ),

      maxLatitude: Math.max(
        start.latitude,
        end.latitude,
      ),

      minLongitude: Math.min(
        start.longitude,
        end.longitude,
      ),

      maxLongitude: Math.max(
        start.longitude,
        end.longitude,
      ),
    });

    accumulatedDistance += lengthKm;
  }

  return {
    segments,

    geometryLengthKm: accumulatedDistance,
    roadDistanceKm: route.distanceKm,

    minLatitude,
    maxLatitude,
    minLongitude,
    maxLongitude,
  };
}

// ============================================
// BOUNDING BOX OPTIMISATION
// ============================================

function getLatitudePadding(radiusKm: number): number {
  return (
    radiusKm /
    (EARTH_RADIUS_KM * DEGREES_TO_RADIANS)
  );
}

function getLongitudePadding(
  radiusKm: number,
  latitude: number,
): number {
  const latitudePadding = getLatitudePadding(radiusKm);

  const limitingLatitude = Math.min(
    89.999,
    Math.abs(latitude) + latitudePadding,
  );

  const latitudeFactor = Math.max(
    EPSILON,
    Math.cos(toRadians(limitingLatitude)),
  );

  return latitudePadding / latitudeFactor;
}

function isInsideExpandedBounds(
  point: JourneyCoordinates,
  bounds: GeographicalBounds,
  radiusKm: number,
): boolean {
  const latitudePadding = getLatitudePadding(radiusKm);

  const longitudePadding = getLongitudePadding(
    radiusKm,
    point.latitude,
  );

  return (
    point.latitude >=
      bounds.minLatitude - latitudePadding &&

    point.latitude <=
      bounds.maxLatitude + latitudePadding &&

    point.longitude >=
      bounds.minLongitude - longitudePadding &&

    point.longitude <=
      bounds.maxLongitude + longitudePadding
  );
}

// ============================================
// POINT PROJECTION
// ============================================

function projectOntoSegment(
  point: JourneyCoordinates,
  segment: RouteSegment,
): {
  fraction: number;
  distanceKm: number;
  projectedLocation: JourneyCoordinates;
} {
  const referenceLatitude = toRadians(
    (
      point.latitude +
      segment.start.latitude +
      segment.end.latitude
    ) / 3,
  );

  const longitudeScale =
    EARTH_RADIUS_KM *
    DEGREES_TO_RADIANS *
    Math.cos(referenceLatitude);

  const latitudeScale =
    EARTH_RADIUS_KM * DEGREES_TO_RADIANS;

  const segmentX =
    (
      segment.end.longitude -
      segment.start.longitude
    ) * longitudeScale;

  const segmentY =
    (
      segment.end.latitude -
      segment.start.latitude
    ) * latitudeScale;

  const pointX =
    (
      point.longitude -
      segment.start.longitude
    ) * longitudeScale;

  const pointY =
    (
      point.latitude -
      segment.start.latitude
    ) * latitudeScale;

  const squaredLength =
    segmentX ** 2 + segmentY ** 2;

  const fraction =
    squaredLength <= EPSILON
      ? 0
      : clamp(
          (
            pointX * segmentX +
            pointY * segmentY
          ) / squaredLength,
          0,
          1,
        );

  const projectedLocation: JourneyCoordinates = {
    latitude:
      segment.start.latitude +
      fraction *
        (
          segment.end.latitude -
          segment.start.latitude
        ),

    longitude:
      segment.start.longitude +
      fraction *
        (
          segment.end.longitude -
          segment.start.longitude
        ),
  };

  return {
    fraction,

    distanceKm: calculateGeographicalDistance(
      point,
      projectedLocation,
    ),

    projectedLocation,
  };
}

// ============================================
// NEAREST POSITION ALONG ROUTE
// ============================================

function projectOntoRoute(
  point: JourneyCoordinates,
  index: RouteCorridorIndex,
  radiusKm: number,
): JourneyRouteProjection | null {
  if (
    !isValidCoordinates(point) ||
    index.segments.length === 0 ||
    !isInsideExpandedBounds(point, index, radiusKm)
  ) {
    return null;
  }

  let nearest: JourneyRouteProjection | null = null;

  const distanceScale =
    index.geometryLengthKm > EPSILON
      ? index.roadDistanceKm / index.geometryLengthKm
      : 1;

  for (const segment of index.segments) {
    if (
      !isInsideExpandedBounds(point, segment, radiusKm)
    ) {
      continue;
    }

    const projection = projectOntoSegment(
      point,
      segment,
    );

    if (
      projection.distanceKm > radiusKm + EPSILON
    ) {
      continue;
    }

    const distanceAlongRouteKm = clamp(
      (
        segment.distanceBeforeKm +
        segment.lengthKm * projection.fraction
      ) * distanceScale,
      0,
      index.roadDistanceKm,
    );

    if (
      nearest === null ||
      projection.distanceKm < nearest.distanceFromRouteKm
    ) {
      nearest = {
        distanceAlongRouteKm,

        distanceFromRouteKm: projection.distanceKm,

        routeSegmentIndex: segment.index,

        projectedLocation: projection.projectedLocation,
      };
    }
  }

  return nearest;
}

// ============================================
// PUBLIC ROUTE PROJECTION
// ============================================

export function projectLocationOntoRoute(
  point: JourneyCoordinates,
  route: JourneyRoadRoute,
  radiusKm: number = JOURNEY_DEFAULTS.corridorRadiusKm,
): JourneyRouteProjection | null {
  if (
    !Number.isFinite(radiusKm) ||
    radiusKm < 0
  ) {
    throw new Error(
      'Route projection radius must be non-negative.',
    );
  }

  return projectOntoRoute(
    point,
    createRouteIndex(route),
    radiusKm,
  );
}

// ============================================
// CONNECTOR NORMALISATION
// ============================================

const CONNECTOR_ALIASES = new Map<string, string>([
  ['ccs', 'ccs2'],

  ['ccstype2', 'ccs2'],
  ['ccs2', 'ccs2'],
  ['combo2', 'ccs2'],

  ['ccstype1', 'ccs1'],
  ['ccs1', 'ccs1'],
  ['combo1', 'ccs1'],

  ['type2', 'type2'],
  ['type2socketonly', 'type2'],
  ['type2tetheredconnector', 'type2'],
  ['type2mennekes', 'type2'],

  ['type1', 'type1'],
  ['type1j1772', 'type1'],
  ['j1772', 'type1'],

  ['chademo', 'chademo'],

  ['nacs', 'nacs'],
  ['teslanacs', 'nacs'],
]);

export function normaliseConnectorType(
  connectorType: string,
): string {
  const normalised = connectorType
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  return (
    CONNECTOR_ALIASES.get(normalised) ??
    normalised
  );
}

// ============================================
// COMPATIBLE CONNECTORS
// ============================================

export function getCompatibleConnectors(
  charger: JourneyCorridorCharger,
  vehicle: JourneyVehicle,
): JourneyCompatibleConnector[] {
  const acceptedTypes = new Set(
    vehicle.connectorTypes
      .map(normaliseConnectorType)
      .filter(Boolean),
  );

  const compatible = new Map<
    string,
    JourneyCompatibleConnector
  >();

  for (const connector of charger.connectors) {
    const normalisedType = normaliseConnectorType(
      connector.connectorType,
    );

    const stationPower = connector.powerKw;

    if (
      !normalisedType ||
      !acceptedTypes.has(normalisedType) ||
      stationPower === null ||
      !Number.isFinite(stationPower) ||
      stationPower <= 0
    ) {
      continue;
    }

    const effectivePowerKw = Math.min(
      stationPower,
      vehicle.maximumChargingPowerKw,
    );

    const previous = compatible.get(normalisedType);

    if (
      !previous ||
      stationPower > previous.stationPowerKw
    ) {
      compatible.set(normalisedType, {
        connectorType: connector.connectorType,

        stationPowerKw: stationPower,

        effectivePowerKw,
      });
    }
  }

  return [...compatible.values()].sort(
    (first, second) =>
      second.effectivePowerKw -
      first.effectivePowerKw,
  );
}

// ============================================
// ACCESS REQUIREMENTS
// ============================================

export function isChargerAccessAllowed(
  accessCategory: JourneyChargerAccess,
  preferences: JourneyPreferences,
): boolean {
  switch (accessCategory) {
    case 'public':
      return true;

    case 'membership':
      return (
        preferences.allowMembershipChargers ??
        JOURNEY_DEFAULTS.allowMembershipChargers
      );

    case 'prior_notice':
      return (
        preferences.allowPriorArrangementChargers ??
        JOURNEY_DEFAULTS.allowPriorArrangementChargers
      );

    case 'restricted':
      return (
        preferences.allowRestrictedChargers ??
        JOURNEY_DEFAULTS.allowRestrictedChargers
      );

    case 'unknown':
    default:
      return false;
  }
}

// ============================================
// PREFERRED OPERATORS
// ============================================

function normaliseOperator(operator: string): string {
  return operator
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function createPreferredOperators(
  preferences: JourneyPreferences,
): Set<string> {
  return new Set(
    (preferences.preferredOperators ?? [])
      .map(normaliseOperator)
      .filter(Boolean),
  );
}

function isPreferredOperator(
  operator: string | null,
  preferredOperators: Set<string>,
): boolean {
  return (
    operator !== null &&
    preferredOperators.has(normaliseOperator(operator))
  );
}

// ============================================
// CANDIDATE QUALITY
// ============================================

function calculateCandidateScore(
  candidate: JourneyChargerCandidate,
  preferences: JourneyPreferences,
): number {
  const powerScore =
    Math.min(candidate.maximumCompatiblePowerKw, 350) / 10;

  const distancePenalty =
    candidate.distanceFromRouteKm * 3;

  const accessPenalty =
    candidate.requiresAccessConfirmation ? 5 : 0;

  const preferredBonus =
    candidate.isPreferredOperator
      ? preferences.optimisation === 'preferred_operators'
        ? 30
        : preferences.optimisation === 'balanced'
          ? 10
          : 0
      : 0;

  return (
    powerScore +
    preferredBonus -
    distancePenalty -
    accessPenalty
  );
}

// ============================================
// PRESERVE GEOGRAPHICAL COVERAGE
// ============================================

function limitCandidates(
  candidates: JourneyChargerCandidate[],
  preferences: JourneyPreferences,
): JourneyChargerCandidate[] {
  if (
    candidates.length <= JOURNEY_LIMITS.maximumCandidates
  ) {
    return candidates;
  }

  const buckets = new Map<
    number,
    JourneyChargerCandidate[]
  >();

  for (const candidate of candidates) {
    const bucketIndex = Math.floor(
      candidate.distanceAlongRouteKm /
      CANDIDATE_BUCKET_SIZE_KM,
    );

    const bucket = buckets.get(bucketIndex) ?? [];

    bucket.push(candidate);
    buckets.set(bucketIndex, bucket);
  }

  const sortedBuckets = [...buckets.entries()]
    .sort(([first], [second]) => first - second)
    .map(([, bucket]) =>
      bucket.sort(
        (first, second) =>
          calculateCandidateScore(second, preferences) -
          calculateCandidateScore(first, preferences) ||
          first.chargerId.localeCompare(second.chargerId),
      ),
    );

  const selected: JourneyChargerCandidate[] = [];

  let position = 0;

  while (
    selected.length < JOURNEY_LIMITS.maximumCandidates
  ) {
    let foundCandidate = false;

    for (const bucket of sortedBuckets) {
      const candidate = bucket[position];

      if (!candidate) {
        continue;
      }

      selected.push(candidate);
      foundCandidate = true;

      if (
        selected.length >= JOURNEY_LIMITS.maximumCandidates
      ) {
        break;
      }
    }

    if (!foundCandidate) {
      break;
    }

    position += 1;
  }

  return selected;
}

// ============================================
// FIND JOURNEY CHARGER CANDIDATES
// ============================================

export function findJourneyChargerCandidates(
  route: JourneyRoadRoute,

  chargers: readonly JourneyCorridorCharger[],

  vehicle: JourneyVehicle,

  preferences: JourneyPreferences,
): JourneyChargerCandidate[] {
  const radiusKm =
    preferences.corridorRadiusKm ??
    JOURNEY_DEFAULTS.corridorRadiusKm;

  const minimumPowerKw =
    preferences.minimumChargingPowerKw ??
    JOURNEY_DEFAULTS.minimumChargingPowerKw;

  if (
    !Number.isFinite(radiusKm) ||
    radiusKm < JOURNEY_LIMITS.minimumCorridorRadiusKm ||
    radiusKm > JOURNEY_LIMITS.maximumCorridorRadiusKm
  ) {
    throw new Error('Invalid journey corridor radius.');
  }

  if (
    !Number.isFinite(minimumPowerKw) ||
    minimumPowerKw < 0
  ) {
    throw new Error('Invalid minimum charging power.');
  }

  const preferredOperators =
    createPreferredOperators(preferences);

  const preferredOnly =
    preferences.preferredOperatorsOnly ??
    JOURNEY_DEFAULTS.preferredOperatorsOnly;

  const index = createRouteIndex(route);

  const candidates: JourneyChargerCandidate[] = [];

  const processedIds = new Set<string>();

  for (const charger of chargers) {
    if (
      processedIds.has(charger.id) ||
      charger.countryCode !== 'GB'
    ) {
      continue;
    }

    const accessCategory: JourneyChargerAccess =
      charger.access?.category ?? 'unknown';

    if (
      !isChargerAccessAllowed(accessCategory, preferences)
    ) {
      continue;
    }

    const preferred = isPreferredOperator(
      charger.operator,
      preferredOperators,
    );

    if (preferredOnly && !preferred) {
      continue;
    }

    const compatibleConnectors = getCompatibleConnectors(
      charger,
      vehicle,
    );

    const bestConnector = compatibleConnectors[0];

    if (
      !bestConnector ||
      bestConnector.effectivePowerKw < minimumPowerKw
    ) {
      continue;
    }

    const projection = projectOntoRoute(
      {
        latitude: charger.latitude,
        longitude: charger.longitude,
      },
      index,
      radiusKm,
    );

    if (!projection) {
      continue;
    }

    processedIds.add(charger.id);

    candidates.push({
      chargerId: charger.id,
      chargerName: charger.name,

      operator: charger.operator,
      address: charger.address,
      city: charger.city,
      postcode: charger.postcode,

      latitude: charger.latitude,
      longitude: charger.longitude,

      accessCategory,

      requiresAccessConfirmation:
        accessCategory !== 'public',

      isPreferredOperator: preferred,

      compatibleConnectors,

      maximumCompatiblePowerKw:
        bestConnector.effectivePowerKw,

      distanceAlongRouteKm:
        projection.distanceAlongRouteKm,

      distanceFromRouteKm:
        projection.distanceFromRouteKm,

      routeSegmentIndex:
        projection.routeSegmentIndex,

      // Actual detours must be verified by OSRM.

      estimatedDetourDistanceKm: null,
      estimatedDetourMinutes: null,

      reportedChargingCost: charger.usageCost,
    });
  }

  return limitCandidates(candidates, preferences).sort(
    (first, second) =>
      first.distanceAlongRouteKm -
        second.distanceAlongRouteKm ||

      first.distanceFromRouteKm -
        second.distanceFromRouteKm ||

      first.chargerId.localeCompare(second.chargerId),
  );
}

// ============================================
// SERVICE EXPORT
// ============================================

export const journeyCorridorService = {
  calculateGeographicalDistance,

  projectLocationOntoRoute,

  normaliseConnectorType,

  getCompatibleConnectors,

  isChargerAccessAllowed,

  findCandidates: findJourneyChargerCandidates,
};
