import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';
import { useEffect, useId, useState } from 'react';
import { useReservationOwner } from '../../hooks/useReservations';
import { reservationApi } from '../../services/reservation.api';
import type { DemoReservation } from '../../types/reservation.types';
import { AlertTriangle, BatteryCharging, CalendarCheck, CheckCircle2, Clock, ExternalLink, Info, Leaf, MapPin, Plug, Route, ShieldCheck, Star, Timer, Zap, } from 'lucide-react';
import { useSettings } from '../../hooks/useSettings';
import { formatDateTime, formatDistance, formatNumber, formatPercentage, formatPower, formatTravelDuration, } from '../../utils/formatters';
import { CHARGER_ACCESS_LABELS, } from '../../types/charger.types';
import type { JourneyChargingStop, JourneyPlanResponse, } from '../../types/journey.types';
export interface JourneyChargingStopsProps {
    plan: JourneyPlanResponse;
    isStale?: boolean;
    isLoading?: boolean;
    compact?: boolean;
    selectedChargerId?: string | null;
    onSelectCharger?: (chargerId: string) => void;
    onShowMap?: (chargerId: string) => void;
    onReserve?: (stop: JourneyChargingStop) => void;
}
interface BatteryLevelProps {
    label: string;
    percentage: number;
    reserve: number;
    formattedPercentage: string;
}
function BatteryLevel({ label, percentage, reserve, formattedPercentage, }: BatteryLevelProps) {
    const level = Math.max(0, Math.min(100, percentage));
    const reserveLevel = Math.max(0, Math.min(100, reserve));
    return (<div className="min-w-0 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted">
          {label}
        </span>
        <span className="font-semibold tabular-nums">
          {formattedPercentage}
        </span>
      </div>
      <div role="img" aria-label={`${label}: ${formattedPercentage}. ` +
            `Minimum reserve: ${reserve} percent.`} className="relative h-5 overflow-hidden rounded-md border border-line bg-surface">
        <div className={level >= reserveLevel
            ? 'absolute inset-y-0 left-0 bg-primary'
            : 'absolute inset-y-0 left-0 bg-danger'} style={{
            width: `${level}%`,
        }}/>
        <div className="absolute inset-y-0 border-r-2 border-dashed border-danger bg-danger/20" style={{
            width: `${reserveLevel}%`,
        }}/>
      </div>
    </div>);
}
interface DetailItemProps {
    label: string;
    value: string;
}
function DetailItem({ label, value, }: DetailItemProps) {
    return (<div className="min-w-0">
      <dt className="text-xs text-muted">
        {label}
      </dt>
      <dd className="mt-1 wrap-break-word text-sm font-semibold tabular-nums">
        {value}
      </dd>
    </div>);
}
function getReservationDuration(stop: JourneyChargingStop): number {
    const start = Date.parse(stop.chargingStartsAt);
    const end = Date.parse(stop.chargingEndsAt);
    const durationHours = (end - start) / 3600000;
    if (!Number.isFinite(durationHours) ||
        durationHours <= 0) {
        return 0;
    }
    return Math.max(1, Math.ceil(durationHours));
}
type StopReservationStatus = 'confirmed' | 'required' | 'mismatch' | 'unknown';
interface ReservationSnapshot {
    key: string;
    reservations: DemoReservation[];
    failed: boolean;
}
function useStopReservations(plan: JourneyPlanResponse) {
    const { ownerToken } = useReservationOwner();
    const [revision, setRevision] = useState(0);
    const [snapshot, setSnapshot] = useState<ReservationSnapshot | null>(null);
    const key = JSON.stringify([ownerToken, plan.calculatedAt, revision]);
    useEffect(() => {
        if (!ownerToken || plan.chargingStops.length === 0)
            return;
        const controller = new AbortController();
        let active = true;
        async function load(token: string): Promise<void> {
            const reservations: DemoReservation[] = [];
            try {
                let offset = 0;
                for (;;) {
                    const page = await reservationApi.getAll({ status: 'confirmed', limit: 100, offset }, { ownerToken: token, signal: controller.signal });
                    reservations.push(...page.reservations);
                    offset += page.reservations.length;
                    if (offset >= page.total)
                        break;
                    if (page.reservations.length === 0)
                        throw new Error('Incomplete reservation list');
                }
                if (active)
                    setSnapshot({ key, reservations, failed: false });
            }
            catch {
                if (active)
                    setSnapshot({ key, reservations: [], failed: true });
            }
        }
        void load(ownerToken);
        return () => { active = false; controller.abort(); };
    }, [key, ownerToken, plan.chargingStops.length]);
    const current = snapshot?.key === key ? snapshot : null;
    return {
        reservations: current && !current.failed ? current.reservations : null,
        loading: Boolean(ownerToken && !current),
        refresh: () => setRevision(value => value + 1),
    };
}
function getStopReservation(stop: JourneyChargingStop, reservations: DemoReservation[] | null): {
    status: StopReservationStatus;
    reservation: DemoReservation | null;
} {
    if (!reservations)
        return { status: 'unknown', reservation: null };
    const start = Date.parse(stop.chargingStartsAt);
    const end = Date.parse(stop.chargingEndsAt);
    const matches = reservations.filter(item => item.status === 'confirmed' && item.chargerId === stop.charger.chargerId);
    const confirmed = matches.find(item => Date.parse(item.startsAt) <= start && Date.parse(item.endsAt) >= end);
    if (confirmed)
        return { status: 'confirmed', reservation: confirmed };
    const overlapping = matches.find(item => Date.parse(item.startsAt) < end && Date.parse(item.endsAt) > start);
    return overlapping ? { status: 'mismatch', reservation: overlapping } : { status: 'required', reservation: null };
}
interface ChargingStopCardProps {
    stop: JourneyChargingStop;
    stopNumber: number;
    reservationStatus: StopReservationStatus;
    matchedReservation: DemoReservation | null;
    now: number;
    reserve: number;
    isStale: boolean;
    isLoading: boolean;
    journeyFeasible: boolean;
    selected: boolean;
    singleColumn: boolean;
    onSelectCharger?: (chargerId: string) => void;
    onShowMap?: (chargerId: string) => void;
    onReserve?: (stop: JourneyChargingStop) => void;
}
function ChargingStopCard({ stop, stopNumber, reservationStatus, matchedReservation, now, reserve, isStale, isLoading, journeyFeasible, selected, singleColumn, onSelectCharger, onShowMap, onReserve, }: ChargingStopCardProps) {
  const greenChargeT = useGreenChargeTranslation();

    const headingId = useId();
    const { settings, resolvedDistanceUnit, } = useSettings();
    const language = settings.language;
    const { charger, charging, energyForecast, } = stop;
    const percentage = (value: number): string => formatPercentage(value, language, 2);
    const duration = (value: number): string => formatTravelDuration(value, language);
    const distance = (value: number): string => formatDistance(value, resolvedDistanceUnit, language);
    const energy = (value: number): string => `${formatNumber(value, language, 2)} kWh`;
    const dateTime = (value: string): string => formatDateTime(value, language);
    const address = [
        charger.address,
        charger.city,
        charger.postcode,
    ]
        .filter(Boolean)
        .join(', ');
    const reservationDuration = getReservationDuration(stop);
    const validReservationDuration = reservationDuration >= 1 &&
        reservationDuration <= 6;
    const canReserve = journeyFeasible &&
        reservationStatus !== 'confirmed' &&
        Date.parse(stop.chargingStartsAt) > now &&
        !isStale &&
        !isLoading &&
        validReservationDuration &&
        stop.simulatedReservationAvailable &&
        charger.accessCategory !== 'unknown';
    const gridClass = singleColumn
        ? 'grid grid-cols-1 gap-4'
        : 'grid grid-cols-1 gap-4 sm:grid-cols-2';
    const forecastClass = energyForecast.status === 'complete'
        ? 'status-success'
        : energyForecast.status === 'partial'
            ? 'status-warning'
            : 'status-info';
    // Recheck the current time when the
    // reservation action is requested.
    const handleReserve = (): void => {
        if (!canReserve ||
            Date.parse(stop.chargingStartsAt) <= Date.now()) {
            return;
        }
        onReserve?.(stop);
    };
    return (<article aria-labelledby={headingId} className={[
            'min-w-0 flex flex-col gap-5 rounded-xl border p-4',
            selected
                ? 'border-primary bg-primary/5'
                : 'border-line bg-surface',
        ].join(' ')}>
      {/* STATION HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary bg-primary/10 font-bold text-brand">
            {stopNumber}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted"><GreenChargeTranslatedText text={"Charging stop"} fallback={"Charging stop "} />{stopNumber}
            </p>
            <h3 id={headingId} className="mt-1 wrap-break-word font-semibold">
              {charger.chargerName}
            </h3>
            <p className="mt-1 wrap-break-word text-sm text-muted">
              {charger.operator ?? greenChargeT("Unknown operator")}
            </p>
            {address && (<p className="mt-2 flex items-start gap-2 text-xs text-muted">
                <MapPin size={15} className="shrink-0" aria-hidden="true"/>
                <span className="wrap-break-word">
                  {address}
                </span>
              </p>)}
          </div>
        </div>
        {charger.isPreferredOperator && (<span className="inline-flex items-center gap-1 rounded-lg border border-primary bg-primary/10 px-3 py-2 text-xs font-medium text-brand">
            <Star size={15} aria-hidden="true"/><GreenChargeTranslatedText text={"Preferred operator"} fallback={"Preferred operator"} /></span>)}
      </div>
      {/* ACCESS INFORMATION */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs font-medium">
          <ShieldCheck size={16} aria-hidden="true"/>
          {CHARGER_ACCESS_LABELS[charger.accessCategory]}
        </span>
        <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs font-medium">
          <Zap size={16} className="text-brand" aria-hidden="true"/>
          {formatPower(charging.effectiveChargingPowerKw, language)}
          {<GreenChargeTranslatedText text={"effective power"} fallback={" effective power"} />}
        </span>
      </div>
      {charger.requiresAccessConfirmation && (<div className="status-message status-warning">
          <AlertTriangle size={18} className="shrink-0" aria-hidden="true"/>
          <p className="text-sm"><GreenChargeTranslatedText text={"This station requires access confirmation. Verify that you are authorised to use it before travelling or making a demonstration reservation."} fallback={"This station requires access confirmation. Verify that you are authorised to use it before travelling or making a demonstration reservation."} /></p>
        </div>)}
      {/* CHARGING SCHEDULE */}
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface-secondary p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Clock size={19} className="text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Charging schedule"} fallback={"Charging schedule"} /></h4>
        <dl className={gridClass}>
          <DetailItem label={greenChargeT("Estimated arrival")} value={dateTime(stop.arrivalAt)}/>
          <DetailItem label={greenChargeT("Charging starts")} value={dateTime(stop.chargingStartsAt)}/>
          <DetailItem label={greenChargeT("Charging ends")} value={dateTime(stop.chargingEndsAt)}/>
          <DetailItem label={greenChargeT("Estimated departure")} value={dateTime(stop.departureAt)}/>
          <DetailItem label={greenChargeT("Charging duration")} value={duration(charging.estimatedChargingMinutes)}/>
          <DetailItem label={greenChargeT("Optional energy waiting time")} value={duration(stop.waitingMinutes)}/>
        </dl>
        {stop.waitingMinutes > 0 && (<div className="status-message status-info">
            <Leaf size={18} className="shrink-0" aria-hidden="true"/>
            <p className="text-sm"><GreenChargeTranslatedText text={"The planner has included waiting time before charging to take advantage of the selected energy optimisation strategy."} fallback={"The planner has included waiting time before charging to take advantage of the selected energy optimisation strategy."} /></p>
          </div>)}
      </div>
      {/* BATTERY SIMULATION */}
      <div className="flex flex-col gap-4 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <BatteryCharging size={20} className="text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Battery and energy"} fallback={"Battery and energy"} /></h4>
        <BatteryLevel label={greenChargeT("Battery on arrival")} percentage={stop.batteryOnArrival.socPercentage} reserve={reserve} formattedPercentage={percentage(stop.batteryOnArrival.socPercentage)}/>
        <BatteryLevel label={greenChargeT("Battery after charging")} percentage={stop.batteryOnDeparture.socPercentage} reserve={reserve} formattedPercentage={percentage(stop.batteryOnDeparture.socPercentage)}/>
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Dashed marker: minimum battery reserve"} fallback={"Dashed marker: minimum battery reserve"} />{' '}
          ({percentage(reserve)}).
        </p>
        <dl className={gridClass}>
          <DetailItem label={greenChargeT("Energy added to battery")} value={energy(charging.energyAddedToBatteryKwh)}/>
          <DetailItem label={greenChargeT("Energy drawn from charger")} value={energy(charging.estimatedGridEnergyKwh)}/>
          <DetailItem label={greenChargeT("Station charging power")} value={formatPower(charging.chargerPowerKw, language)}/>
          <DetailItem label={greenChargeT("Vehicle charging power limit")} value={formatPower(charging.vehiclePowerLimitKw, language)}/>
          <DetailItem label={greenChargeT("Charging efficiency")} value={percentage(charging.chargingEfficiencyPercentage)}/>
          <DetailItem label={greenChargeT("Estimated remaining range")} value={distance(stop.batteryOnDeparture
            .estimatedRemainingRangeKm)}/>
        </dl>
        {charging.taperIncluded && (<div className="flex items-start gap-2 text-xs text-muted">
            <Info size={16} className="shrink-0" aria-hidden="true"/>
            <p><GreenChargeTranslatedText text={"The charging estimate includes reduced charging power at higher battery levels."} fallback={"The charging estimate includes reduced charging power at higher battery levels."} /></p>
          </div>)}
      </div>
      {/* CLEAN ENERGY FORECAST */}
      <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Leaf size={20} className="text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Clean energy forecast"} fallback={"Clean energy forecast"} /></h4>
        {energyForecast.averageCleanEnergyPercentage !== null ? (<>
            <p className="text-2xl font-bold text-brand tabular-nums">
              {percentage(energyForecast.averageCleanEnergyPercentage)}
            </p>
            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Forecast share of clean electricity during the planned charging period."} fallback={"Forecast share of clean electricity during the planned charging period."} /></p>
            <div role="img" aria-label={greenChargeT("Forecast clean energy: {{value0}}", { value0: String(percentage(energyForecast.averageCleanEnergyPercentage)) })} className="h-3 overflow-hidden rounded-full bg-surface-secondary">
              <div className="h-full rounded-full bg-primary" style={{
                width: `${Math.max(0, Math.min(100, energyForecast.averageCleanEnergyPercentage))}%`,
            }}/>
            </div>
          </>) : (<p className="font-semibold"><GreenChargeTranslatedText text={"Forecast unavailable"} fallback={"Forecast unavailable"} /></p>)}
        <div className={`status-message ${forecastClass}`}>
          {energyForecast.status === 'complete' ? (<CheckCircle2 size={18} className="shrink-0" aria-hidden="true"/>) : (<Info size={18} className="shrink-0" aria-hidden="true"/>)}
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {energyForecast.status === 'complete'
            ? greenChargeT("Complete forecast")
            : energyForecast.status === 'partial'
                ? greenChargeT("Partial forecast")
                : greenChargeT("Energy forecast unavailable")}
            </p>
            <p className="mt-1 text-xs"><GreenChargeTranslatedText text={"Forecast coverage:"} fallback={"Forecast coverage:"} />{' '}
              {percentage(energyForecast.coveragePercentage)}
            </p>
          </div>
        </div>
        <dl className={gridClass}>
          <DetailItem label={greenChargeT("Forecast period begins")} value={dateTime(energyForecast.from)}/>
          <DetailItem label={greenChargeT("Forecast period ends")} value={dateTime(energyForecast.to)}/>
        </dl>
        {energyForecast.fetchedAt && (<p className="text-xs text-muted"><GreenChargeTranslatedText text={"Forecast retrieved:"} fallback={"Forecast retrieved:"} />{' '}
            {dateTime(energyForecast.fetchedAt)}
          </p>)}
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Source: UK Carbon Intensity API. This is a forecast of the national electricity generation mix, not a verified energy supply at this station."} fallback={"Source: UK Carbon Intensity API. This is a forecast of the national electricity generation mix, not a verified energy supply at this station."} /></p>
      </div>
      {/* COMPATIBLE CONNECTORS */}
      <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Plug size={19} className="text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Compatible connectors"} fallback={"Compatible connectors"} /></h4>
        <div className="grid grid-cols-1 gap-2">
          {charger.compatibleConnectors.map((connector, index) => (<div key={`${connector.connectorType}-${index}`} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line bg-surface-secondary p-3">
                <div className="min-w-0">
                  <p className="wrap-break-word text-sm font-semibold">
                    {connector.connectorType}
                  </p>
                  <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"Station power:"} fallback={"Station power:"} />{' '}
                    {formatPower(connector.stationPowerKw, language)}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-brand">
                    {formatPower(connector.effectivePowerKw, language)}
                  </p>
                  <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Effective power"} fallback={"Effective power"} /></p>
                </div>
              </div>))}
        </div>
      </div>
      {/* ROUTING INFORMATION */}
      <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <Route size={20} className="text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Driving and detour"} fallback={"Driving and detour"} /></h4>
        <dl className={gridClass}>
          <DetailItem label={greenChargeT("Distance from previous stop")} value={distance(stop.distanceFromPreviousStopKm)}/>
          <DetailItem label={greenChargeT("Driving time from previous stop")} value={duration(stop.drivingMinutesFromPreviousStop)}/>
          <DetailItem label={greenChargeT("Additional driving distance")} value={distance(stop.detourDistanceKm)}/>
          <DetailItem label={greenChargeT("Additional driving time")} value={duration(stop.detourMinutes)}/>
        </dl>
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Detour estimates may be approximate. Review any routing warnings in the journey summary."} fallback={"Detour estimates may be approximate. Review any routing warnings in the journey summary."} /></p>
      </div>
      {/* REPORTED CHARGING PRICE */}
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface-secondary p-4">
        <h4 className="text-sm font-semibold"><GreenChargeTranslatedText text={"Reported charging price"} fallback={"Reported charging price"} /></h4>
        {charger.reportedChargingCost ? (<p className="wrap-break-word text-sm">
            {charger.reportedChargingCost}
          </p>) : (<p className="text-sm text-muted"><GreenChargeTranslatedText text={"Price information unavailable."} fallback={"Price information unavailable."} /></p>)}
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Prices are supplied by the station catalogue and may be outdated. Confirm current tariffs directly with the operator."} fallback={"Prices are supplied by the station catalogue and may be outdated. Confirm current tariffs directly with the operator."} /></p>
      </div>
      {/* DEMONSTRATION RESERVATION */}
      <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h4 className="flex items-center gap-2 font-semibold">
          <CalendarCheck size={20} className="text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Demonstration reservation"} fallback={"Demonstration reservation"} /></h4>
        <div role="status" className={`status-message ${reservationStatus === 'confirmed' ? 'status-success' : reservationStatus === 'mismatch' ? 'status-warning' : 'status-info'}`}>
          {reservationStatus === 'confirmed' ? <CheckCircle2 size={18} className="shrink-0" aria-hidden="true"/> : <Info size={18} className="shrink-0" aria-hidden="true"/>}
          <div className="flex min-w-0 flex-col gap-2">
            <p className="font-semibold text-sm">{reservationStatus === 'confirmed' ? greenChargeT("Reservation confirmed") : reservationStatus === 'mismatch' ? greenChargeT("Reservation time mismatch") : reservationStatus === 'required' ? greenChargeT("Reservation required") : greenChargeT("Reservation status unknown")}</p>
            <p className="text-xs">{reservationStatus === 'confirmed' ? greenChargeT("Your demo reservation covers the planned charging session.") : reservationStatus === 'mismatch' ? greenChargeT("Your reservation overlaps but does not cover the whole planned session. Review it in My reservations.") : reservationStatus === 'required' ? greenChargeT("No matching demo reservation was found for this charging session.") : greenChargeT("Current reservation ownership could not yet be verified.")}</p>
            {matchedReservation && <p className="text-xs wrap-break-word"><GreenChargeTranslatedText text={"Reference:"} fallback={"Reference: "} />{matchedReservation.bookingReference} · {dateTime(matchedReservation.startsAt)} — {dateTime(matchedReservation.endsAt)}</p>}
          </div>
        </div>
        {reservationStatus !== 'confirmed' && <p className="text-xs text-muted">{stop.simulatedReservationAvailable ? greenChargeT("A demo reservation was available when this plan was calculated. Availability is checked again before booking.") : greenChargeT("Demo reservation availability was not confirmed when this plan was calculated.")}</p>}
        {validReservationDuration && (<dl className={gridClass}>
            <DetailItem label={greenChargeT("Reservation start")} value={dateTime(stop.chargingStartsAt)}/>
            <DetailItem label={greenChargeT("Reservation duration")} value={`${reservationDuration} ${reservationDuration === 1
                ? 'hour'
                : 'hours'}`}/>
          </dl>)}
        {validReservationDuration && (<p className="text-xs text-muted"><GreenChargeTranslatedText text={"Demonstration reservations use whole-hour durations, rounded up from the estimated charging time. The final reservation end time may therefore be later than the planned charging end time."} fallback={"Demonstration reservations use whole-hour durations, rounded up from the estimated charging time. The final reservation end time may therefore be later than the planned charging end time."} /></p>)}
        {!validReservationDuration && (<p className="text-sm text-muted"><GreenChargeTranslatedText text={"This charging session does not fit the supported reservation duration of 1–6 hours."} fallback={"This charging session does not fit the supported reservation duration of 1–6 hours."} /></p>)}
        {isStale && (<p className="text-sm text-warning"><GreenChargeTranslatedText text={"Recalculate the journey before making a reservation."} fallback={"Recalculate the journey before making a reservation."} /></p>)}
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"This is an internal GreenChargeUK demonstration reservation. It does not reserve a physical charging point or confirm actual station availability."} fallback={"This is an internal GreenChargeUK demonstration reservation. It does not reserve a physical charging point or confirm actual station availability."} /></p>
        {onReserve && (<button type="button" className="app-button-primary min-h-11 w-full justify-center" disabled={!canReserve} onClick={handleReserve}>
            <CalendarCheck size={18} aria-hidden="true"/>
            {reservationStatus === 'confirmed' ? greenChargeT("Already reserved") : greenChargeT("Create demo reservation")}
          </button>)}
      </div>
      {/* STATION ACTIONS */}
      {(onSelectCharger || onShowMap) && (<div className="flex flex-wrap gap-2">
          {onSelectCharger && (<button type="button" className="app-button min-h-11 flex-1 justify-center" onClick={() => onSelectCharger(charger.chargerId)}>
              <ExternalLink size={17} aria-hidden="true"/><GreenChargeTranslatedText text={"Station details"} fallback={"Station details"} /></button>)}
          {onShowMap && (<button type="button" className="app-button min-h-11 flex-1 justify-center" onClick={() => onShowMap(charger.chargerId)}>
              <MapPin size={17} aria-hidden="true"/><GreenChargeTranslatedText text={"Show on map"} fallback={"Show on map"} /></button>)}
        </div>)}
    </article>);
}
export function JourneyChargingStops({ plan, isStale = false, isLoading = false, compact = false, selectedChargerId = null, onSelectCharger, onShowMap, onReserve, }: JourneyChargingStopsProps) {
  const greenChargeT = useGreenChargeTranslation();

    const headingId = useId();
    const bookingStatus = useStopReservations(plan);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 15000);
        return () => window.clearInterval(timer);
    }, []);
    const { settings, } = useSettings();
    const language = settings.language;
    const singleColumn = compact ||
        settings.accessibility.fontScale >= 150 ||
        settings.accessibility.simplifiedInterface;
    const journeyFeasible = plan.status !== 'infeasible' &&
        plan.summary.destinationReachable &&
        plan.summary.reserveMaintained &&
        plan.plannedRoute !== null;
    return (<section className="app-card min-w-0 flex flex-col gap-6" aria-labelledby={headingId}>
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <BatteryCharging size={24} aria-hidden="true"/>
          </div>
          <div className="min-w-0">
            <h2 id={headingId} className="text-lg font-semibold"><GreenChargeTranslatedText text={"Planned charging stops"} fallback={"Planned charging stops"} /></h2>
            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Compatible charging stations, estimated battery levels and scheduled charging periods."} fallback={"Compatible charging stations, estimated battery levels and scheduled charging periods."} /></p>
          </div>
        </div>
        <span className="rounded-lg bg-surface-secondary px-3 py-2 text-sm font-medium">
          {formatNumber(plan.chargingStops.length, language)}
          {' '}
          {plan.chargingStops.length === 1
            ? greenChargeT("stop")
            : greenChargeT("stops")}
        </span>
      </div>
      {plan.chargingStops.length > 0 && <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="app-button" onClick={bookingStatus.refresh} disabled={bookingStatus.loading}><GreenChargeTranslatedText text={"Refresh reservation status"} fallback={"Refresh reservation status"} /></button>
        {bookingStatus.loading && <p role="status" className="text-sm text-muted"><GreenChargeTranslatedText text={"Checking your reservations…"} fallback={"Checking your reservations…"} /></p>}
      </div>}
      {/* INFEASIBLE JOURNEY */}
      {!journeyFeasible && (<div className="status-message status-warning">
          <AlertTriangle size={22} className="shrink-0" aria-hidden="true"/>
          <div>
            <p className="font-semibold"><GreenChargeTranslatedText text={"Complete charging plan unavailable"} fallback={"Complete charging plan unavailable"} /></p>
            <p className="mt-1 text-sm"><GreenChargeTranslatedText text={"The planner could not verify a complete journey. Review your vehicle configuration, charger access preferences or search corridor."} fallback={"The planner could not verify a complete journey. Review your vehicle configuration, charger access preferences or search corridor."} /></p>
            <p className="mt-2 text-xs"><GreenChargeTranslatedText text={"Any stops shown below belong to an incomplete plan and cannot be reserved from this result."} fallback={"Any stops shown below belong to an incomplete plan and cannot be reserved from this result."} /></p>
          </div>
        </div>)}
      {/* DIRECT JOURNEY */}
      {journeyFeasible &&
            plan.chargingStops.length === 0 && (<div className="status-message status-success">
            <CheckCircle2 size={24} className="shrink-0" aria-hidden="true"/>
            <div>
              <p className="font-semibold"><GreenChargeTranslatedText text={"No charging stops required"} fallback={"No charging stops required"} /></p>
              <p className="mt-1 text-sm"><GreenChargeTranslatedText text={"Your vehicle can complete this journey while maintaining the configured minimum battery reserve."} fallback={"Your vehicle can complete this journey while maintaining the configured minimum battery reserve."} /></p>
            </div>
          </div>)}
      {/* TOTAL CHARGING TIME */}
      {journeyFeasible &&
            plan.chargingStops.length > 0 && (<div className={singleColumn
                ? 'grid grid-cols-1 gap-3'
                : 'grid grid-cols-1 gap-3 sm:grid-cols-3'}>
            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Timer size={16} aria-hidden="true"/><GreenChargeTranslatedText text={"Total charging time"} fallback={"Total charging time"} /></p>
              <p className="mt-2 text-lg font-bold tabular-nums">
                {formatTravelDuration(plan.summary.chargingMinutes, language)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Clock size={16} aria-hidden="true"/><GreenChargeTranslatedText text={"Total waiting time"} fallback={"Total waiting time"} /></p>
              <p className="mt-2 text-lg font-bold tabular-nums">
                {formatTravelDuration(plan.summary.waitingMinutes, language)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-secondary p-4">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Zap size={16} aria-hidden="true"/><GreenChargeTranslatedText text={"Total grid energy"} fallback={"Total grid energy"} /></p>
              <p className="mt-2 text-lg font-bold tabular-nums">
                {formatNumber(plan.summary.estimatedGridEnergyKwh, language, 2)}
                {' kWh'}
              </p>
            </div>
          </div>)}
      {/* CHARGING STOP CARDS */}
      {plan.chargingStops.length > 0 && (<div className="min-w-0 flex flex-col gap-4">
          {plan.chargingStops.map((stop, index) => {
                const match = getStopReservation(stop, bookingStatus.reservations);
                return <ChargingStopCard reservationStatus={match.status} matchedReservation={match.reservation} now={now} key={`${stop.charger.chargerId}-${stop.index}`} stop={stop} stopNumber={index + 1} reserve={plan.vehicle.minimumSocPercentage} isStale={isStale} isLoading={isLoading} journeyFeasible={journeyFeasible} singleColumn={singleColumn} selected={selectedChargerId ===
                        stop.charger.chargerId} onSelectCharger={onSelectCharger} onShowMap={onShowMap} onReserve={onReserve}/>;
            })}
        </div>)}
      {/* GENERAL DISCLAIMER */}
      <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
        <Info size={17} className="shrink-0" aria-hidden="true"/>
        <p><GreenChargeTranslatedText text={"Charging durations depend on vehicle specifications, battery temperature, charging curves and actual station performance. Station occupancy and operator reservations are not verified in real time."} fallback={"Charging durations depend on vehicle specifications, battery temperature, charging curves and actual station performance. Station occupancy and operator reservations are not verified in real time."} /></p>
      </div>
    </section>);
}
export default JourneyChargingStops;
