
import {
  JOURNEY_DEFAULTS,
  JOURNEY_LIMITS,
} from '../types/journey.types.js';

import type {
  JourneyPlanRequest,
  JourneyPlanResponse,
  JourneyCoordinates,
  JourneyLocation,
  JourneyWaypoint,
  JourneyRoadRoute,
  JourneyChargerCandidate,
  JourneyBatteryModel,
  JourneyBatteryState,
  JourneyChargingStop,
  JourneyTimelineEvent,
  JourneyTimelineEventType,
  JourneyEnergyForecast,
  JourneyWarning,
  JourneyWarningCode,
  JourneySummary,
} from '../types/journey.types.js';

import {
  createBatteryModel,
  getStartingBatteryState,
  calculateDrivingEnergy,
  canReachDistance,
  simulateDriving,
  calculateRequiredDepartureEnergy,
  calculateChargingTarget,
  estimateCharging,
  simulateCharging,
} from './journey-battery.service.js';

import {
  calculateJourneyRoute,
  JourneyRoutingError,
} from './journey-routing.service.js';

import {
  findJourneyChargerCandidates,
} from './journey-corridor.service.js';

import type {
  JourneyCorridorCharger,
} from './journey-corridor.service.js';

// ============================================
// CONFIGURATION
// ============================================

const EPSILON = 0.000001;
const MINUTES_TO_MS = 60_000;
const MAXIMUM_PLAN_ATTEMPTS = 3;
const ESTIMATED_DETOUR_FACTOR = 1.4;
const ESTIMATED_DETOUR_SPEED_KMH = 40;

// ============================================
// DEPENDENCIES
// ============================================

export interface JourneyPlannerDependencies {
  calculateRoute?: (
    points: readonly JourneyCoordinates[],
  ) => Promise<JourneyRoadRoute>;

  getEnergyForecast?: (
    from: string,
    to: string,
  ) => Promise<JourneyEnergyForecast>;

  checkReservationAvailability?: (
    chargerId: string,
    from: string,
    to: string,
  ) => Promise<boolean>;
}

// ============================================
// INTERNAL MODELS
// ============================================

interface SearchNode {
  positionKm: number;
  offsetKm: number;
  candidate: JourneyChargerCandidate | null;
}

interface SearchState {
  cost: number;
  path: JourneyChargerCandidate[];
}

type JourneyVisit =
  | {
      type: 'origin' | 'destination';
      location: JourneyLocation;
    }
  | {
      type: 'waypoint';
      location: JourneyWaypoint;
    }
  | {
      type: 'charger';
      location: JourneyChargerCandidate;
    };

interface PositionedVisit {
  positionKm: number;
  visit: JourneyVisit;
}

interface DetourEstimate {
  distanceKm: number;
  durationMinutes: number;
  verified: boolean;
}

interface ChargingSchedule {
  startsAt: number;
  endsAt: number;
  waitingMinutes: number;
  forecast: JourneyEnergyForecast;
}

interface SimulatedPlan {
  route: JourneyRoadRoute;
  chargingStops: JourneyChargingStop[];
  timeline: JourneyTimelineEvent[];
  summary: JourneySummary;
  warnings: JourneyWarning[];
  score: number;
}

interface RejectedPlan {
  chargerId: string | null;
  reason: string;
}

// ============================================
// GENERIC UTILITIES
// ============================================

function toIso(value: number): string {
  return new Date(value).toISOString();
}

function addWarning(
  warnings: JourneyWarning[],
  code: JourneyWarningCode,
  message: string,
  severity: JourneyWarning['severity'] = 'warning',
  chargerId?: string,
): void {
  if (
    warnings.some(
      (warning) =>
        warning.code === code &&
        warning.chargerId === chargerId,
    )
  ) {
    return;
  }

  const warning: JourneyWarning = {
    code,
    message,
    severity,
  };

  if (chargerId !== undefined) {
    warning.chargerId = chargerId;
  }

  warnings.push(warning);
}

function createBaseWarnings(): JourneyWarning[] {
  return [
    {
      code: 'LIVE_AVAILABILITY_NOT_VERIFIED',
      message:
        'Live charging station availability is not verified. GreenChargeUK reservations are simulated.',
      severity: 'info',
    },
    {
      code: 'LIVE_TRAFFIC_NOT_INCLUDED',
      message:
        'Driving times do not include live traffic or unexpected road delays.',
      severity: 'info',
    },
    {
      code: 'ESTIMATED_BATTERY_CONSUMPTION',
      message:
        'Battery consumption and charging times are estimates based on the supplied vehicle configuration.',
      severity: 'info',
    },
  ];
}

function validateDeparture(
  departureAt: string,
): number {
  const timestamp = Date.parse(departureAt);
  const now = Date.now();

  const maximumTimestamp =
    now +
    JOURNEY_LIMITS.maximumDepartureDaysAhead *
      24 * 60 * MINUTES_TO_MS;

  if (
    !Number.isFinite(timestamp) ||
    timestamp < now ||
    timestamp > maximumTimestamp
  ) {
    throw new JourneyRoutingError(
      'INVALID_DEPARTURE_TIME',
      'Departure must be within the supported future date range.',
      400,
    );
  }

  return timestamp;
}

// ============================================
// ESTIMATED SEARCH DISTANCE
// ============================================

function estimateSearchDistance(
  from: SearchNode,
  to: SearchNode,
): number {
  const routeDistance = Math.max(
    0,
    to.positionKm - from.positionKm,
  );

  return (
    routeDistance +
    (from.offsetKm + to.offsetKm) *
      ESTIMATED_DETOUR_FACTOR
  );
}

function estimateAdditionalMinutes(
  offsetKm: number,
): number {
  return (
    offsetKm *
    ESTIMATED_DETOUR_FACTOR *
    2 /
    ESTIMATED_DETOUR_SPEED_KMH *
    60
  );
}

// ============================================
// SEARCH EDGE SCORE
// ============================================

function calculateEdgeCost(
  request: JourneyPlanRequest,
  model: JourneyBatteryModel,
  from: SearchNode,
  to: SearchNode,
  distanceKm: number,
): number {
  let score =
    distanceKm /
    80 *
    60;

  if (from.candidate) {
    const power = Math.max(
      1,
      from.candidate.maximumCompatiblePowerKw,
    );

    const efficiency =
      model.chargingEfficiencyPercentage / 100;

    const energy = calculateDrivingEnergy(
      model,
      distanceKm,
    );

    score += energy / (power * efficiency) * 60;
  }

  if (to.candidate) {
    score += 5;

    score += estimateAdditionalMinutes(
      to.candidate.distanceFromRouteKm,
    );

    if (
      request.preferences.optimisation ===
        'preferred_operators' &&
      !to.candidate.isPreferredOperator
    ) {
      score += 45;
    }

    if (
      request.preferences.optimisation === 'balanced' &&
      !to.candidate.isPreferredOperator &&
      (request.preferences.preferredOperators?.length ?? 0) > 0
    ) {
      score += 10;
    }

    if (to.candidate.requiresAccessConfirmation) {
      score += 5;
    }
  }

  return score;
}

// ============================================
// CHARGING PATH SEARCH
// ============================================

export function selectJourneyChargingPath(
  request: JourneyPlanRequest,
  model: JourneyBatteryModel,
  route: JourneyRoadRoute,
  candidates: readonly JourneyChargerCandidate[],
  excludedIds: ReadonlySet<string> = new Set<string>(),
): JourneyChargerCandidate[] | null {
  const nodes: SearchNode[] = [
    {
      positionKm: 0,
      offsetKm: 0,
      candidate: null,
    },
    ...candidates
      .filter(
        (candidate) =>
          !excludedIds.has(candidate.chargerId),
      )
      .sort(
        (first, second) =>
          first.distanceAlongRouteKm -
          second.distanceAlongRouteKm,
      )
      .map((candidate) => ({
        positionKm: candidate.distanceAlongRouteKm,
        offsetKm: candidate.distanceFromRouteKm,
        candidate,
      })),
    {
      positionKm: route.distanceKm,
      offsetKm: 0,
      candidate: null,
    },
  ];

  const states = nodes.map(
    () => new Map<number, SearchState>(),
  );

  states[0]?.set(0, {
    cost: 0,
    path: [],
  });

  for (const [fromIndex, from] of nodes.entries()) {
    const currentStates = states[fromIndex];

    if (!currentStates || currentStates.size === 0) {
      continue;
    }

    const availableEnergy =
      fromIndex === 0
        ? model.startingEnergyKwh
        : model.batteryCapacityKwh;

    for (
      let toIndex = fromIndex + 1;
      toIndex < nodes.length;
      toIndex += 1
    ) {
      const to = nodes[toIndex];
      const nextStates = states[toIndex];

      if (!to || !nextStates) {
        continue;
      }

      const distanceKm = estimateSearchDistance(
        from,
        to,
      );

      if (
        !canReachDistance(
          model,
          availableEnergy,
          distanceKm,
        )
      ) {
        continue;
      }

      const edgeCost = calculateEdgeCost(
        request,
        model,
        from,
        to,
        distanceKm,
      );

      for (const [stopCount, state] of currentStates) {
        const nextStopCount =
          stopCount + (to.candidate ? 1 : 0);

        if (
          nextStopCount >
          JOURNEY_LIMITS.maximumChargingStops
        ) {
          continue;
        }

        const nextCost = state.cost + edgeCost;

        const existing = nextStates.get(nextStopCount);

        if (!existing || nextCost < existing.cost) {
          nextStates.set(nextStopCount, {
            cost: nextCost,

            path: to.candidate
              ? [...state.path, to.candidate]
              : state.path,
          });
        }
      }
    }
  }

  const destinationStates =
    states[nodes.length - 1];

  if (
    !destinationStates ||
    destinationStates.size === 0
  ) {
    return null;
  }

  const best = [...destinationStates.values()]
    .sort(
      (first, second) =>
        first.cost - second.cost ||
        first.path.length - second.path.length,
    )[0];

  return best?.path ?? null;
}

// ============================================
// MERGE WAYPOINTS AND CHARGING STOPS
// ============================================

function createJourneyVisits(
  request: JourneyPlanRequest,
  originalRoute: JourneyRoadRoute,
  chargingPath: readonly JourneyChargerCandidate[],
): JourneyVisit[] {
  const intermediateVisits: PositionedVisit[] = [];

  let cumulativeDistanceKm = 0;

  for (const [index, waypoint] of (
    request.waypoints ?? []
  ).entries()) {
    cumulativeDistanceKm +=
      originalRoute.legs[index]?.distanceKm ?? 0;

    intermediateVisits.push({
      positionKm: cumulativeDistanceKm,
      visit: {
        type: 'waypoint',
        location: waypoint,
      },
    });
  }

  for (const charger of chargingPath) {
    intermediateVisits.push({
      positionKm: charger.distanceAlongRouteKm,
      visit: {
        type: 'charger',
        location: charger,
      },
    });
  }

  intermediateVisits.sort(
    (first, second) =>
      first.positionKm - second.positionKm,
  );

  return [
    {
      type: 'origin',
      location: request.origin,
    },
    ...intermediateVisits.map(
      (entry) => entry.visit,
    ),
    {
      type: 'destination',
      location: request.destination,
    },
  ];
}

// ============================================
// NEXT CHARGING DISTANCE
// ============================================

function distanceToNextChargingStop(
  visits: readonly JourneyVisit[],
  route: JourneyRoadRoute,
  currentVisitIndex: number,
): number {
  let distanceKm = 0;

  for (
    let index = currentVisitIndex + 1;
    index < visits.length;
    index += 1
  ) {
    const visit = visits[index];
    const leg = route.legs[index - 1];

    if (!visit || !leg) {
      throw new Error(
        'Journey visits and route legs are inconsistent.',
      );
    }

    distanceKm += leg.distanceKm;

    if (
      visit.type === 'charger' ||
      visit.type === 'destination'
    ) {
      break;
    }
  }

  return distanceKm;
}

// ============================================
// VERIFY ACTUAL BATTERY REACHABILITY
// ============================================

function verifyBatteryReachability(
  request: JourneyPlanRequest,
  model: JourneyBatteryModel,
  route: JourneyRoadRoute,
  visits: readonly JourneyVisit[],
): RejectedPlan | null {
  let battery = getStartingBatteryState(model);

  let previousChargerId: string | null = null;

  for (
    let index = 1;
    index < visits.length;
    index += 1
  ) {
    const visit = visits[index];
    const leg = route.legs[index - 1];

    if (!visit || !leg) {
      throw new Error('Missing journey road leg.');
    }

    if (
      !canReachDistance(
        model,
        battery.energyKwh,
        leg.distanceKm,
      )
    ) {
      return {
        chargerId:
          visit.type === 'charger'
            ? visit.location.chargerId
            : previousChargerId,

        reason:
          'The actual road distance exceeds the available battery range.',
      };
    }

    battery = simulateDriving(
      model,
      battery.energyKwh,
      leg.distanceKm,
    );

    if (visit.type !== 'charger') {
      continue;
    }

    previousChargerId = visit.location.chargerId;

    const nextDistance = distanceToNextChargingStop(
      visits,
      route,
      index,
    );

    const requiredEnergy =
      calculateRequiredDepartureEnergy(
        model,
        nextDistance,
      );

    const targetEnergy = calculateChargingTarget(
      model,
      battery.energyKwh,
      requiredEnergy,
    );

    if (targetEnergy === null) {
      return {
        chargerId: visit.location.chargerId,

        reason:
          'The next charging segment exceeds the full battery range.',
      };
    }

    const connector =
      visit.location.compatibleConnectors[0];

    if (!connector) {
      return {
        chargerId: visit.location.chargerId,
        reason: 'No compatible charging connector.',
      };
    }

    const charging = estimateCharging(
      model,
      request.vehicle,
      battery.energyKwh,
      targetEnergy,
      connector.stationPowerKw,
    );

    battery = simulateCharging(
      model,
      battery.energyKwh,
      charging,
    );
  }

  return null;
}

// ============================================
// DETOUR ESTIMATION AND VERIFICATION
// ============================================

async function verifyChargingDetour(
  visits: readonly JourneyVisit[],
  route: JourneyRoadRoute,
  index: number,
  calculateRoute: NonNullable<
    JourneyPlannerDependencies['calculateRoute']
  >,
): Promise<DetourEstimate> {
  const previous = visits[index - 1];
  const current = visits[index];
  const next = visits[index + 1];

  const inbound = route.legs[index - 1];
  const outbound = route.legs[index];

  if (
    !previous ||
    !current ||
    current.type !== 'charger' ||
    !next ||
    !inbound ||
    !outbound
  ) {
    throw new Error(
      'Cannot verify charging detour.',
    );
  }

  try {
    const direct = await calculateRoute([
      previous.location,
      next.location,
    ]);

    return {
      distanceKm: Math.max(
        0,
        inbound.distanceKm +
          outbound.distanceKm -
          direct.distanceKm,
      ),

      durationMinutes: Math.max(
        0,
        inbound.durationMinutes +
          outbound.durationMinutes -
          direct.durationMinutes,
      ),

      verified: true,
    };
  } catch {
    return {
      distanceKm:
        current.location.distanceFromRouteKm *
        ESTIMATED_DETOUR_FACTOR * 2,

      durationMinutes: estimateAdditionalMinutes(
        current.location.distanceFromRouteKm,
      ),

      verified: false,
    };
  }
}

// ============================================
// ENERGY FORECAST FALLBACK
// ============================================

function unavailableForecast(
  from: string,
  to: string,
): JourneyEnergyForecast {
  const durationMs =
    Date.parse(to) - Date.parse(from);

  const intervalMs = 30 * MINUTES_TO_MS;

  const expectedIntervals = durationMs > 0
    ? Math.ceil(Date.parse(to) / intervalMs) -
      Math.floor(Date.parse(from) / intervalMs)
    : 0;

  return {
    status: 'unavailable',
    from,
    to,

    averageCleanEnergyPercentage: null,

    coveragePercentage: 0,

    expectedIntervals,
    availableIntervals: 0,

    fetchedAt: null,
  };
}

async function getChargingForecast(
  dependencies: JourneyPlannerDependencies,
  startsAt: number,
  endsAt: number,
): Promise<JourneyEnergyForecast> {
  const from = toIso(startsAt);
  const to = toIso(endsAt);

  if (!dependencies.getEnergyForecast) {
    return unavailableForecast(from, to);
  }

  try {
    return await dependencies.getEnergyForecast(
      from,
      to,
    );
  } catch {
    return unavailableForecast(from, to);
  }
}

// ============================================
// CHARGING SCHEDULE OPTIMISATION
// ============================================

async function chooseChargingSchedule(
  request: JourneyPlanRequest,
  dependencies: JourneyPlannerDependencies,
  arrivalAt: number,
  chargingMinutes: number,
): Promise<ChargingSchedule> {
  const immediateEnd =
    arrivalAt + chargingMinutes * MINUTES_TO_MS;

  const immediateForecast = await getChargingForecast(
    dependencies,
    arrivalAt,
    immediateEnd,
  );

  let best: ChargingSchedule = {
    startsAt: arrivalAt,
    endsAt: immediateEnd,
    waitingMinutes: 0,
    forecast: immediateForecast,
  };

  const optimisation =
    request.preferences.optimisation;

  if (
    !dependencies.getEnergyForecast ||
    chargingMinutes === 0 ||
    (
      optimisation !== 'greenest' &&
      optimisation !== 'balanced'
    )
  ) {
    return best;
  }

  const maximumWaiting = Math.min(
    JOURNEY_LIMITS.maximumGreenWaitingMinutes,
    Math.max(
      0,
      request.preferences.maximumGreenWaitingMinutes ??
        JOURNEY_DEFAULTS.maximumGreenWaitingMinutes,
    ),
  );

  function score(
    schedule: ChargingSchedule,
  ): number {
    if (
      schedule.forecast.status !== 'complete' ||
      schedule.forecast.averageCleanEnergyPercentage === null
    ) {
      return -Infinity;
    }

    const waitingPenalty =
      optimisation === 'balanced'
        ? schedule.waitingMinutes * 0.5
        : 0;

    return (
      schedule.forecast.averageCleanEnergyPercentage -
      waitingPenalty
    );
  }

  const waitingOptions = new Set<number>();

  for (
    let waiting = 30;
    waiting <= maximumWaiting;
    waiting += 30
  ) {
    waitingOptions.add(waiting);
  }

  if (maximumWaiting > 0) {
    waitingOptions.add(maximumWaiting);
  }

  for (const waitingMinutes of waitingOptions) {
    const startsAt =
      arrivalAt + waitingMinutes * MINUTES_TO_MS;

    const endsAt =
      startsAt + chargingMinutes * MINUTES_TO_MS;

    const forecast = await getChargingForecast(
      dependencies,
      startsAt,
      endsAt,
    );

    const candidate: ChargingSchedule = {
      startsAt,
      endsAt,
      waitingMinutes,
      forecast,
    };

    if (score(candidate) > score(best)) {
      best = candidate;
    }
  }

  return best;
}

// ============================================
// SIMULATED RESERVATION AVAILABILITY
// ============================================

async function checkSimulatedAvailability(
  dependencies: JourneyPlannerDependencies,
  chargerId: string,
  from: string,
  to: string,
): Promise<boolean> {
  if (!dependencies.checkReservationAvailability) {
    return false;
  }

  try {
    return await dependencies.checkReservationAvailability(
      chargerId,
      from,
      to,
    );
  } catch {
    return false;
  }
}

// ============================================
// TIMELINE EVENT
// ============================================

function addTimelineEvent(
  timeline: JourneyTimelineEvent[],
  type: JourneyTimelineEventType,
  title: string,
  startsAt: number,
  endsAt: number,
  location: JourneyCoordinates | null,
  batteryAtStart: JourneyBatteryState | null,
  batteryAtEnd: JourneyBatteryState | null,
  chargerId: string | null = null,
  distanceKm: number | null = null,
): void {
  timeline.push({
    id: `event-${timeline.length + 1}`,
    type,
    title,

    startsAt: toIso(startsAt),
    endsAt: toIso(endsAt),

    durationMinutes:
      (endsAt - startsAt) / MINUTES_TO_MS,

    location,
    chargerId,
    distanceKm,

    batteryAtStart,
    batteryAtEnd,
  });
}

// ============================================
// EMPTY JOURNEY SUMMARY
// ============================================

function createEmptySummary(
  request: JourneyPlanRequest,
  model: JourneyBatteryModel,
  originalRoute: JourneyRoadRoute,
): JourneySummary {
  return {
    departureAt: request.departureAt,

    estimatedArrivalAt: null,

    originalDistanceKm: originalRoute.distanceKm,
    plannedDistanceKm: null,
    additionalDistanceKm: 0,

    drivingMinutes: 0,
    chargingMinutes: 0,
    waitingMinutes: 0,
    waypointMinutes: 0,

    totalJourneyMinutes: null,
    chargingStopCount: 0,

    estimatedDrivingEnergyKwh: 0,
    estimatedChargingEnergyKwh: 0,
    estimatedGridEnergyKwh: 0,

    startingSocPercentage:
      request.vehicle.startingSocPercentage,

    arrivalSocPercentage: null,

    minimumObservedSocPercentage:
      request.vehicle.startingSocPercentage,

    reserveMaintained:
      model.startingEnergyKwh + EPSILON >=
      model.minimumEnergyKwh,

    destinationReachable: false,

    averageChargingCleanEnergyPercentage: null,
    forecastCoveragePercentage: null,

    preferredOperatorStopCount: 0,
  };
}

// ============================================
// SIMULATE VERIFIED ROAD ROUTE
// ============================================

async function simulateJourney(
  request: JourneyPlanRequest,
  model: JourneyBatteryModel,
  originalRoute: JourneyRoadRoute,
  route: JourneyRoadRoute,
  visits: readonly JourneyVisit[],
  detours: ReadonlyMap<string, DetourEstimate>,
  dependencies: JourneyPlannerDependencies,
): Promise<SimulatedPlan> {
  const warnings = createBaseWarnings();

  const summary = createEmptySummary(
    request,
    model,
    originalRoute,
  );

  const timeline: JourneyTimelineEvent[] = [];
  const chargingStops: JourneyChargingStop[] = [];

  const departureAt = Date.parse(request.departureAt);

  let currentTime = departureAt;

  let battery = getStartingBatteryState(model);

  let distanceSinceCharge = 0;
  let drivingSinceCharge = 0;

  let cleanEnergyWeighted = 0;
  let forecastKnownEnergy = 0;

  summary.plannedDistanceKm = route.distanceKm;

  summary.additionalDistanceKm = Math.max(
    0,
    route.distanceKm - originalRoute.distanceKm,
  );

  addTimelineEvent(
    timeline,
    'departure',
    'Start journey',
    currentTime,
    currentTime,
    request.origin,
    battery,
    battery,
  );

  for (let index = 1; index < visits.length; index += 1) {
    const visit = visits[index];
    const leg = route.legs[index - 1];

    if (!visit || !leg) {
      throw new Error('Missing journey road leg.');
    }

    const drivingStartedAt = currentTime;
    const batteryBeforeDriving = battery;

    currentTime += leg.durationSeconds * 1000;

    battery = simulateDriving(
      model,
      battery.energyKwh,
      leg.distanceKm,
    );

    summary.drivingMinutes += leg.durationMinutes;

    summary.estimatedDrivingEnergyKwh +=
      calculateDrivingEnergy(model, leg.distanceKm);

    summary.minimumObservedSocPercentage = Math.min(
      summary.minimumObservedSocPercentage,
      battery.socPercentage,
    );

    summary.reserveMaintained =
      summary.reserveMaintained &&
      battery.reserveMaintained;

    distanceSinceCharge += leg.distanceKm;
    drivingSinceCharge += leg.durationMinutes;

    addTimelineEvent(
      timeline,
      'driving',
      'Drive to next stop',
      drivingStartedAt,
      currentTime,
      visit.location,
      batteryBeforeDriving,
      battery,
      visit.type === 'charger'
        ? visit.location.chargerId
        : null,
      leg.distanceKm,
    );

    if (visit.type === 'waypoint') {
      const stopMinutes =
        visit.location.stopDurationMinutes ?? 0;

      const arrivalAt = currentTime;

      currentTime += stopMinutes * MINUTES_TO_MS;
      summary.waypointMinutes += stopMinutes;

      addTimelineEvent(
        timeline,
        'waypoint',
        visit.location.displayName,
        arrivalAt,
        currentTime,
        visit.location,
        battery,
        battery,
      );

      continue;
    }

    if (visit.type !== 'charger') {
      continue;
    }

    const charger = visit.location;
    const batteryOnArrival = battery;
    const arrivalAt = currentTime;

    const nextDistance = distanceToNextChargingStop(
      visits,
      route,
      index,
    );

    const targetEnergy = calculateChargingTarget(
      model,
      battery.energyKwh,
      calculateRequiredDepartureEnergy(
        model,
        nextDistance,
      ),
    );

    const connector = charger.compatibleConnectors[0];

    if (targetEnergy === null || !connector) {
      throw new Error(
        'Verified charging plan became inconsistent.',
      );
    }

    const charging = estimateCharging(
      model,
      request.vehicle,
      battery.energyKwh,
      targetEnergy,
      connector.stationPowerKw,
    );

    const schedule = await chooseChargingSchedule(
      request,
      dependencies,
      currentTime,
      charging.estimatedChargingMinutes,
    );

    if (schedule.waitingMinutes > 0) {
      addTimelineEvent(
        timeline,
        'waiting',
        'Wait for charging window',
        currentTime,
        schedule.startsAt,
        charger,
        battery,
        battery,
        charger.chargerId,
      );
    }

    battery = simulateCharging(
      model,
      battery.energyKwh,
      charging,
    );

    currentTime = schedule.endsAt;

    summary.chargingMinutes +=
      charging.estimatedChargingMinutes;

    summary.waitingMinutes +=
      schedule.waitingMinutes;

    summary.estimatedChargingEnergyKwh +=
      charging.energyAddedToBatteryKwh;

    summary.estimatedGridEnergyKwh +=
      charging.estimatedGridEnergyKwh;

    const forecast = schedule.forecast;

    if (
      forecast.status === 'complete' &&
      forecast.averageCleanEnergyPercentage !== null
    ) {
      cleanEnergyWeighted +=
        forecast.averageCleanEnergyPercentage *
        charging.estimatedGridEnergyKwh;

      forecastKnownEnergy +=
        charging.estimatedGridEnergyKwh;
    } else if (charging.estimatedChargingMinutes > 0) {
      addWarning(
        warnings,
        forecast.status === 'partial'
          ? 'ENERGY_FORECAST_PARTIAL'
          : 'ENERGY_FORECAST_UNAVAILABLE',
        'Complete energy forecast data is unavailable for this charging stop.',
        'warning',
        charger.chargerId,
      );
    }

    if (charger.requiresAccessConfirmation) {
      addWarning(
        warnings,
        'ACCESS_CONFIRMATION_REQUIRED',
        'Confirm that you are authorised to use this charging station.',
        'warning',
        charger.chargerId,
      );
    }

    const detour = detours.get(charger.chargerId);

    if (!detour) {
      throw new Error('Missing charging detour estimate.');
    }

    if (!detour.verified) {
      addWarning(
        warnings,
        'DETOUR_ESTIMATE_UNAVAILABLE',
        'The additional detour could not be independently verified.',
        'warning',
        charger.chargerId,
      );
    }

    const chargingStartsAt = toIso(schedule.startsAt);
    const chargingEndsAt = toIso(schedule.endsAt);

    const simulatedReservationAvailable =
      charging.estimatedChargingMinutes > 0 &&
      await checkSimulatedAvailability(
        dependencies,
        charger.chargerId,
        chargingStartsAt,
        chargingEndsAt,
      );

    chargingStops.push({
      index: chargingStops.length + 1,

      charger: {
        ...charger,

        estimatedDetourDistanceKm:
          detour.verified ? detour.distanceKm : null,

        estimatedDetourMinutes:
          detour.verified ? detour.durationMinutes : null,
      },

      arrivalAt: toIso(arrivalAt),

      chargingStartsAt,
      chargingEndsAt,

      departureAt: toIso(currentTime),

      distanceFromPreviousStopKm: distanceSinceCharge,
      drivingMinutesFromPreviousStop: drivingSinceCharge,

      detourDistanceKm: detour.distanceKm,
      detourMinutes: detour.durationMinutes,

      waitingMinutes: schedule.waitingMinutes,

      batteryOnArrival,
      batteryOnDeparture: battery,

      charging,
      energyForecast: forecast,

      simulatedReservationAvailable,
      liveAvailabilityVerified: false,
    });

    addTimelineEvent(
      timeline,
      'charging',
      `Charge at ${charger.chargerName}`,
      schedule.startsAt,
      schedule.endsAt,
      charger,
      batteryOnArrival,
      battery,
      charger.chargerId,
    );

    if (charger.isPreferredOperator) {
      summary.preferredOperatorStopCount += 1;
    }

    distanceSinceCharge = 0;
    drivingSinceCharge = 0;
  }

  summary.estimatedArrivalAt = toIso(currentTime);

  summary.totalJourneyMinutes =
    (currentTime - departureAt) / MINUTES_TO_MS;

  summary.chargingStopCount = chargingStops.length;

  summary.arrivalSocPercentage =
    battery.socPercentage;

  summary.destinationReachable =
    summary.reserveMaintained;

  summary.averageChargingCleanEnergyPercentage =
    forecastKnownEnergy > EPSILON
      ? cleanEnergyWeighted / forecastKnownEnergy
      : null;

  summary.forecastCoveragePercentage =
    summary.estimatedGridEnergyKwh > EPSILON
      ? forecastKnownEnergy /
        summary.estimatedGridEnergyKwh * 100
      : null;

  addTimelineEvent(
    timeline,
    'arrival',
    'Arrive at destination',
    currentTime,
    currentTime,
    request.destination,
    battery,
    battery,
  );

  let score = summary.totalJourneyMinutes;

  const cleanPercentage =
    summary.averageChargingCleanEnergyPercentage;

  const completeForecast =
    (summary.forecastCoveragePercentage ?? 0) >= 99.999;

  if (
    completeForecast &&
    cleanPercentage !== null
  ) {
    if (request.preferences.optimisation === 'greenest') {
      score -= cleanPercentage * 10;
    }

    if (request.preferences.optimisation === 'balanced') {
      score -= cleanPercentage * 2;
    }
  }

  if (
    request.preferences.optimisation ===
    'preferred_operators'
  ) {
    score += (
      chargingStops.length -
      summary.preferredOperatorStopCount
    ) * 45;
  }

  return {
    route,
    chargingStops,
    timeline,
    summary,
    warnings,
    score,
  };
}

// ============================================
// MAIN JOURNEY PLANNER
// ============================================

export async function planJourney(
  request: JourneyPlanRequest,

  chargers: readonly JourneyCorridorCharger[],

  dependencies: JourneyPlannerDependencies = {},
): Promise<JourneyPlanResponse> {
  validateDeparture(request.departureAt);

  const model = createBatteryModel(request.vehicle);

  const calculateRoute =
    dependencies.calculateRoute ??
    calculateJourneyRoute;

  const waypoints = request.waypoints ?? [];

  if (
    waypoints.length >
    JOURNEY_LIMITS.maximumWaypoints
  ) {
    throw new JourneyRoutingError(
      'TOO_MANY_WAYPOINTS',
      'Too many intermediate journey locations.',
      400,
    );
  }

  const originalRoute = await calculateRoute([
    request.origin,
    ...waypoints,
    request.destination,
  ]);

  const candidates = findJourneyChargerCandidates(
    originalRoute,
    chargers,
    request.vehicle,
    request.preferences,
  );

  const baseResponse = {
    countryCode: request.countryCode,

    optimisationRequested:
      request.preferences.optimisation,

    origin: request.origin,
    destination: request.destination,

    waypoints,
    vehicle: request.vehicle,
    batteryModel: model,

    originalRoute,
    candidates,

    simulatedReservations: true as const,
    liveTrafficIncluded: false as const,
    liveChargerAvailabilityIncluded: false as const,
  };

  const warnings = createBaseWarnings();

  const excludedIds = new Set<string>();

  const successfulPlans: SimulatedPlan[] = [];

  const maximumDetour =
    request.preferences.maximumDetourMinutes ??
    JOURNEY_DEFAULTS.maximumDetourMinutes;

  const startingReserveMaintained =
    model.startingEnergyKwh + EPSILON >=
    model.minimumEnergyKwh;

  if (!startingReserveMaintained) {
    addWarning(
      warnings,
      'INSUFFICIENT_STARTING_CHARGE',
      'Starting battery charge is below the required reserve.',
      'critical',
    );
  }

  for (
    let attempt = 0;
    startingReserveMaintained &&
    attempt < MAXIMUM_PLAN_ATTEMPTS;
    attempt += 1
  ) {
    const path = selectJourneyChargingPath(
      request,
      model,
      originalRoute,
      candidates,
      excludedIds,
    );

    if (path === null) {
      break;
    }

    const visits = createJourneyVisits(
      request,
      originalRoute,
      path,
    );

    let route: JourneyRoadRoute;

    try {
      route = path.length === 0
        ? originalRoute
        : await calculateRoute(
            visits.map((visit) => visit.location),
          );
    } catch (error) {
      if (
        error instanceof JourneyRoutingError &&
        error.code === 'JOURNEY_ROUTE_NOT_FOUND' &&
        path[0]
      ) {
        excludedIds.add(path[0].chargerId);
        continue;
      }

      throw error;
    }

    const rejected = verifyBatteryReachability(
      request,
      model,
      route,
      visits,
    );

    if (rejected) {
      if (rejected.chargerId) {
        excludedIds.add(rejected.chargerId);
        continue;
      }

      break;
    }

    const detours = new Map<string, DetourEstimate>();

    let rejectedDetourId: string | null = null;

    for (const [index, visit] of visits.entries()) {
      if (visit.type !== 'charger') {
        continue;
      }

      const detour = await verifyChargingDetour(
        visits,
        route,
        index,
        calculateRoute,
      );

      if (
        detour.verified &&
        detour.durationMinutes > maximumDetour + EPSILON
      ) {
        rejectedDetourId = visit.location.chargerId;
        break;
      }

      detours.set(
        visit.location.chargerId,
        detour,
      );
    }

    if (rejectedDetourId) {
      excludedIds.add(rejectedDetourId);
      continue;
    }

    const simulation = await simulateJourney(
      request,
      model,
      originalRoute,
      route,
      visits,
      detours,
      dependencies,
    );

    if (simulation.summary.destinationReachable) {
      successfulPlans.push(simulation);
    }

    if (
      path.length === 0 ||
      request.preferences.optimisation === 'fastest'
    ) {
      break;
    }

    const alternative = [...path].sort(
      (first, second) =>
        second.distanceFromRouteKm -
        first.distanceFromRouteKm,
    )[0];

    if (!alternative) {
      break;
    }

    excludedIds.add(alternative.chargerId);
  }

  const best = successfulPlans.sort(
    (first, second) => first.score - second.score,
  )[0];

  if (!best) {
    if (candidates.length === 0) {
      addWarning(
        warnings,
        'NO_COMPATIBLE_CHARGERS',
        'No compatible charging stations were found within the selected corridor.',
        'warning',
      );
    }

    addWarning(
      warnings,
      'DESTINATION_NOT_REACHABLE',
      'A verified journey preserving the requested battery reserve could not be found.',
      'critical',
    );

    return {
      ...baseResponse,

      status: 'infeasible',

      optimisationApplied:
        request.preferences.optimisation,

      plannedRoute: null,

      chargingStops: [],
      timeline: [],

      summary: createEmptySummary(
        request,
        model,
        originalRoute,
      ),

      warnings,

      calculatedAt: new Date().toISOString(),
    };
  }

  let optimisationApplied =
    request.preferences.optimisation;

  const hasCharging =
    best.summary.estimatedGridEnergyKwh > EPSILON;

  const incompleteForecast =
    hasCharging &&
    (best.summary.forecastCoveragePercentage ?? 0) < 99.999;

  if (
    incompleteForecast &&
    (
      optimisationApplied === 'greenest' ||
      optimisationApplied === 'balanced'
    )
  ) {
    optimisationApplied = 'fastest';

    addWarning(
      best.warnings,
      'OPTIMISATION_FALLBACK',
      'Complete clean energy optimisation was unavailable because forecast coverage is incomplete. Time-based planning was used as a fallback.',
    );
  }

  const unverifiedDetours = best.chargingStops.some(
    (stop) =>
      stop.charger.estimatedDetourMinutes === null,
  );

  return {
    ...baseResponse,

    status:
      incompleteForecast || unverifiedDetours
        ? 'partial'
        : 'complete',

    optimisationApplied,

    plannedRoute: best.route,

    chargingStops: best.chargingStops,
    timeline: best.timeline,

    summary: best.summary,
    warnings: best.warnings,

    calculatedAt: new Date().toISOString(),
  };
}

// ============================================
// SERVICE EXPORT
// ============================================

export const journeyPlannerService = {
  planJourney,
  selectChargingPath: selectJourneyChargingPath,
};
