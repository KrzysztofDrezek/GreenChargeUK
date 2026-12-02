import { useAppTranslation as useGreenChargeTranslation } from '../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../i18n/TranslatedText';
import { lazy, Suspense, useId, useRef, useState, } from 'react';
import { AlertTriangle, BatteryCharging, CalendarCheck, CarFront, CheckCircle2, ChevronDown, ChevronUp, Clock, Info, Leaf, LoaderCircle, MapPin, Navigation, RotateCcw, Route, X, } from 'lucide-react';
import { useNavigate, } from 'react-router-dom';
import { useSettings, } from '../hooks/useSettings';
import { useJourneyPlanner, } from '../hooks/useJourneyPlanner';
import { useChargerFilters, } from '../hooks/useChargers';
import ErrorBoundary from '../components/common/ErrorBoundary';
import VehicleConfiguration from '../components/journey/VehicleConfiguration';
import JourneyLocationConfiguration from '../components/journey/JourneyLocationConfiguration';
import JourneyPreferences from '../components/journey/JourneyPreferences';
import SavedJourneys from '../components/journey/SavedJourneys';
import JourneySummary from '../components/journey/JourneySummary';
import JourneyChargingStops from '../components/journey/JourneyChargingStops';
import JourneyBatteryChart from '../components/journey/JourneyBatteryChart';
import JourneyTimeline from '../components/journey/JourneyTimeline';
import type { JourneyChargingStop, JourneyPlanResponse, } from '../types/journey.types';
const JourneyMap = lazy(() => import('../components/journey/JourneyMap'));
type ResultSection = 'summary' | 'map' | 'charging' | 'battery' | 'timeline';
const RESULT_SECTIONS: {
    id: ResultSection;
    label: string;
}[] = [
    {
        id: 'summary',
        label: 'Summary',
    },
    {
        id: 'map',
        label: 'Route map',
    },
    {
        id: 'charging',
        label: 'Charging stops',
    },
    {
        id: 'battery',
        label: 'Battery profile',
    },
    {
        id: 'timeline',
        label: 'Timeline',
    },
];
function PlanningLoading({ onCancel, }: {
    onCancel: () => void;
}) {
  const greenChargeT = useGreenChargeTranslation();

    return (<section className="app-card space-y-5" aria-label={greenChargeT("Journey calculation")} aria-busy="true">
      <div className="flex items-start gap-4">
        <div className="rounded-xl bg-primary/10 p-3 text-brand">
          <LoaderCircle size={28} className="animate-spin motion-reduce:animate-none" aria-hidden="true"/>
        </div>
        <div className="min-w-0" role="status">
          <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Planning your journey"} fallback={"Planning your journey"} /></h2>
          <p className="mt-2 text-sm text-muted"><GreenChargeTranslatedText text={"Calculating road routes, compatible charging stations, battery requirements and available clean energy forecasts."} fallback={"Calculating road routes, compatible charging stations, battery requirements and available clean energy forecasts."} /></p>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-secondary" aria-hidden="true">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-primary motion-reduce:animate-none"/>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-lg border border-line p-3">
          <Route size={19} className="shrink-0 text-brand" aria-hidden="true"/>
          <span className="text-sm"><GreenChargeTranslatedText text={"Road route calculation"} fallback={"Road route calculation"} /></span>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-line p-3">
          <MapPin size={19} className="shrink-0 text-brand" aria-hidden="true"/>
          <span className="text-sm"><GreenChargeTranslatedText text={"Compatible charging stations"} fallback={"Compatible charging stations"} /></span>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-line p-3">
          <BatteryCharging size={19} className="shrink-0 text-brand" aria-hidden="true"/>
          <span className="text-sm"><GreenChargeTranslatedText text={"Battery simulation"} fallback={"Battery simulation"} /></span>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-line p-3">
          <Leaf size={19} className="shrink-0 text-brand" aria-hidden="true"/>
          <span className="text-sm"><GreenChargeTranslatedText text={"Energy forecast analysis"} fallback={"Energy forecast analysis"} /></span>
        </div>
      </div>
      <div className="status-message status-info">
        <Info size={18} className="shrink-0" aria-hidden="true"/>
        <p className="text-sm"><GreenChargeTranslatedText text={"Journey planning may take longer than a standard charger search. Calculation time depends on journey length, external providers and server availability."} fallback={"Journey planning may take longer than a standard charger search. Calculation time depends on journey length, external providers and server availability."} /></p>
      </div>
      <button type="button" className="app-button min-h-11" onClick={onCancel}>
        <X size={18} aria-hidden="true"/><GreenChargeTranslatedText text={"Cancel calculation"} fallback={"Cancel calculation"} /></button>
    </section>);
}
function EmptyJourneyResults() {
    return (<section className="app-card space-y-4">
      <div className="flex justify-center">
        <div className="rounded-2xl bg-primary/10 p-5 text-brand">
          <Route size={48} aria-hidden="true"/>
        </div>
      </div>
      <div className="text-center">
        <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Your next journey starts here"} fallback={"Your next journey starts here"} /></h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted"><GreenChargeTranslatedText text={"Configure your vehicle, select your starting point and destination, then calculate a personalised EV journey."} fallback={"Configure your vehicle, select your starting point and destination, then calculate a personalised EV journey."} /></p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <Navigation size={22} className="text-brand" aria-hidden="true"/>
          <h3 className="mt-2 text-sm font-semibold"><GreenChargeTranslatedText text={"Real road routes"} fallback={"Real road routes"} /></h3>
          <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"Journey distances calculated using road-network routing."} fallback={"Journey distances calculated using road-network routing."} /></p>
        </div>
        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <BatteryCharging size={22} className="text-brand" aria-hidden="true"/>
          <h3 className="mt-2 text-sm font-semibold"><GreenChargeTranslatedText text={"Personalised charging stops"} fallback={"Personalised charging stops"} /></h3>
          <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"Charging requirements based on your vehicle and battery settings."} fallback={"Charging requirements based on your vehicle and battery settings."} /></p>
        </div>
        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <Leaf size={22} className="text-brand" aria-hidden="true"/>
          <h3 className="mt-2 text-sm font-semibold"><GreenChargeTranslatedText text={"Cleaner charging"} fallback={"Cleaner charging"} /></h3>
          <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"Optimisation using available UK electricity generation forecasts."} fallback={"Optimisation using available UK electricity generation forecasts."} /></p>
        </div>
        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <CalendarCheck size={22} className="text-brand" aria-hidden="true"/>
          <h3 className="mt-2 text-sm font-semibold"><GreenChargeTranslatedText text={"Demonstration reservations"} fallback={"Demonstration reservations"} /></h3>
          <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"Plan charging sessions using the GreenChargeUK reservation system."} fallback={"Plan charging sessions using the GreenChargeUK reservation system."} /></p>
        </div>
      </div>
    </section>);
}
function JourneyMapFallback() {
    return (<div className="app-card flex min-h-64 flex-col items-center justify-center gap-3" role="status">
      <LoaderCircle size={30} className="animate-spin text-brand motion-reduce:animate-none" aria-hidden="true"/>
      <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Loading journey map…"} fallback={"Loading journey map…"} /></p>
    </div>);
}
export function JourneyPlannerPage() {
  const greenChargeT = useGreenChargeTranslation();

    const headingId = useId();
    const navigate = useNavigate();
    const { settings, reducedMotion, } = useSettings();
    const planner = useJourneyPlanner({
        preferredOperators: settings.chargers.preferredOperators,
    });
    const chargerFilters = useChargerFilters(settings.country);
    const [configurationOpen, setConfigurationOpen,] = useState(() => !planner.hasResult);
    const [activeSection, setActiveSection,] = useState<ResultSection>(() => planner.hasResult ? 'charging' : 'summary');
    const [selectedChargerId, setSelectedChargerId,] = useState<string | null>(null);
    const [selectedReservationStop, setSelectedReservationStop,] = useState<JourneyChargingStop | null>(null);
    const configurationRef = useRef<HTMLDivElement>(null);
    const resultsRef = useRef<HTMLDivElement>(null);
    const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
    const validationRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<HTMLDivElement>(null);
    const reservationRef = useRef<HTMLDivElement>(null);
    const reservationHeadingRef = useRef<HTMLHeadingElement>(null);
    const plan = planner.data;
    const operators = chargerFilters.data?.operators ?? [];
    const singleColumn = settings.accessibility.simplifiedInterface ||
        settings.accessibility.fontScale >= 150;
    const scrollTo = (element: HTMLElement | null): void => {
        element?.scrollIntoView({
            behavior: reducedMotion
                ? 'instant'
                : 'smooth',
            block: 'start',
        });
    };
    const showConfiguration = (): void => {
        setConfigurationOpen(true);
        requestAnimationFrame(() => {
            scrollTo(configurationRef.current);
        });
    };
    const showResults = (): void => {
        requestAnimationFrame(() => {
            scrollTo(resultsRef.current);
            resultsHeadingRef.current?.focus({
                preventScroll: true,
            });
        });
    };
    const showValidation = (): void => {
        setConfigurationOpen(true);
        requestAnimationFrame(() => {
            scrollTo(validationRef.current);
            validationRef.current?.focus({
                preventScroll: true,
            });
        });
    };
    const handlePlanResult = (result: JourneyPlanResponse): void => {
        setSelectedChargerId(null);
        setSelectedReservationStop(null);
        setActiveSection('summary');
        if (result.status !== 'infeasible' &&
            result.summary.destinationReachable &&
            result.summary.reserveMaintained) {
            setConfigurationOpen(false);
        }
        showResults();
    };
    const handlePlan = async (): Promise<void> => {
        if (planner.isLoading) {
            return;
        }
        const validationIssues = planner.validate();
        if (validationIssues.length > 0) {
            showValidation();
            return;
        }
        setSelectedReservationStop(null);
        requestAnimationFrame(() => {
            scrollTo(resultsRef.current);
        });
        const result = await planner.plan();
        if (result) {
            handlePlanResult(result);
        }
    };
    const handleRetry = async (): Promise<void> => {
        if (planner.isLoading) {
            return;
        }
        const validationIssues = planner.validate();
        if (validationIssues.length > 0) {
            showValidation();
            return;
        }
        setSelectedReservationStop(null);
        const result = await planner.retry();
        if (result) {
            handlePlanResult(result);
        }
    };
    const handleReset = (): void => {
        planner.reset();
        setSelectedChargerId(null);
        setSelectedReservationStop(null);
        setActiveSection('summary');
        showConfiguration();
    };
    const handleClearResults = (): void => {
        planner.clearResult();
        setSelectedChargerId(null);
        setSelectedReservationStop(null);
        setActiveSection('summary');
        showConfiguration();
    };
    const handleSectionChange = (section: ResultSection): void => {
        setActiveSection(section);
    };
    const handleShowChargerOnMap = (chargerId: string): void => {
        setSelectedChargerId(chargerId);
        setActiveSection('map');
        requestAnimationFrame(() => {
            scrollTo(mapRef.current);
        });
    };
    const handleChargerDetails = (chargerId: string): void => {
        setSelectedChargerId(chargerId);
        navigate(`/chargers?chargerId=${encodeURIComponent(chargerId)}`);
    };
    const handleReserve = (stop: JourneyChargingStop): void => {
        if (planner.isStale ||
            planner.isLoading ||
            !plan ||
            plan.status === 'infeasible' ||
            !plan.summary.destinationReachable ||
            !plan.summary.reserveMaintained ||
            !stop.simulatedReservationAvailable ||
            Date.parse(stop.chargingStartsAt) <= Date.now()) {
            return;
        }
        setSelectedReservationStop(stop);
        requestAnimationFrame(() => {
            scrollTo(reservationRef.current);
            reservationHeadingRef.current?.focus({
                preventScroll: true,
            });
        });
    };
    const continueToReservation = (): void => {
        const stop = selectedReservationStop;
        if (!stop ||
            planner.isStale ||
            planner.isLoading ||
            !plan ||
            plan.status === 'infeasible' ||
            !plan.summary.destinationReachable ||
            !plan.summary.reserveMaintained ||
            !stop.simulatedReservationAvailable ||
            Date.parse(stop.chargingStartsAt) <= Date.now()) {
            return;
        }
        const durationHours = Math.max(1, Math.ceil((Date.parse(stop.chargingEndsAt) -
            Date.parse(stop.chargingStartsAt)) / 3600000));
        if (!Number.isFinite(durationHours) ||
            durationHours > 6) {
            return;
        }
        const parameters = new URLSearchParams({
            chargerId: stop.charger.chargerId,
            startsAt: stop.chargingStartsAt,
            durationHours: String(durationHours),
        });
        navigate(`/reservations?${parameters.toString()}`);
    };
    const renderResultSection = (result: JourneyPlanResponse) => {
        switch (activeSection) {
            case 'summary':
                return (<JourneySummary plan={result} isStale={planner.isStale} executionTimeMs={planner.executionTimeMs} compact={singleColumn}/>);
            case 'map':
                return (<div ref={mapRef} className="min-w-0 scroll-mt-24">
            <ErrorBoundary sectionName={greenChargeT("Journey map")}>
              <Suspense fallback={<JourneyMapFallback />}>
                <JourneyMap plan={result} isStale={planner.isStale} compact={singleColumn} selectedChargerId={selectedChargerId} onSelectCharger={setSelectedChargerId} onViewChargerDetails={handleChargerDetails}/>
              </Suspense>
            </ErrorBoundary>
          </div>);
            case 'charging':
                return (<JourneyChargingStops plan={result} isStale={planner.isStale} isLoading={planner.isLoading} compact={singleColumn} selectedChargerId={selectedChargerId} onSelectCharger={handleChargerDetails} onShowMap={handleShowChargerOnMap} onReserve={handleReserve}/>);
            case 'battery':
                return (<JourneyBatteryChart plan={result} isStale={planner.isStale} compact={singleColumn}/>);
            case 'timeline':
                return (<JourneyTimeline plan={result} isStale={planner.isStale} compact={singleColumn} selectedChargerId={selectedChargerId} onSelectCharger={handleChargerDetails} onShowMap={handleShowChargerOnMap}/>);
        }
    };
    return (<div className="journey-planner-page min-w-0 space-y-6" aria-labelledby={headingId}>
      {/* PAGE HERO */}
      <section className="app-hero min-w-0 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-3 inline-flex items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-xs font-medium">
              <Leaf size={16} className="text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Intelligent EV travel planning"} fallback={"Intelligent EV travel planning"} /></div>
            <h1 id={headingId} className="wrap-break-word text-2xl font-bold sm:text-3xl"><GreenChargeTranslatedText text={"Journey Planner"} fallback={"Journey Planner"} /></h1>
            <p className="mt-3 max-w-2xl text-sm text-muted sm:text-base"><GreenChargeTranslatedText text={"Plan longer electric vehicle journeys with compatible charging stations, personalised battery estimates and cleaner charging opportunities."} fallback={"Plan longer electric vehicle journeys with compatible charging stations, personalised battery estimates and cleaner charging opportunities."} /></p>
          </div>
          <div className="rounded-2xl border border-primary/20 bg-primary/10 p-5 text-brand">
            <Route size={46} aria-hidden="true"/>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-xs">
            <MapPin size={16} aria-hidden="true"/><GreenChargeTranslatedText text={"United Kingdom"} fallback={"United Kingdom"} /></span>
          <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-xs">
            <BatteryCharging size={16} aria-hidden="true"/><GreenChargeTranslatedText text={"Personalised battery simulation"} fallback={"Personalised battery simulation"} /></span>
          <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-xs">
            <Leaf size={16} aria-hidden="true"/><GreenChargeTranslatedText text={"UK energy forecasts"} fallback={"UK energy forecasts"} /></span>
        </div>
      </section>
      <SavedJourneys journeys={planner.savedJourneys} activeJourneyId={planner.activeJourneyId} storageError={planner.storageError} disabled={planner.isLoading} onOpen={(journey) => {
            if (planner.openSavedJourney(journey)) {
                handlePlanResult(journey.plan);
                setConfigurationOpen(false);
                setActiveSection('charging');
            }
        }} onDelete={(id) => {
            if (planner.deleteSavedJourney(id) && id === planner.activeJourneyId) {
                setSelectedChargerId(null);
                setSelectedReservationStop(null);
                setActiveSection('summary');
                setConfigurationOpen(true);
            }
        }}/>
      {/* CONFIGURATION SECTION */}
      <div ref={configurationRef} className="min-w-0 scroll-mt-24 space-y-4">
        <div className="app-card flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold"><GreenChargeTranslatedText text={"Configure your journey"} fallback={"Configure your journey"} /></h2>
            <p className="mt-1 text-xs text-muted"><GreenChargeTranslatedText text={"Locations, vehicle and planning preferences"} fallback={"Locations, vehicle and planning preferences"} /></p>
          </div>
          <button type="button" className="app-button min-h-11" aria-expanded={configurationOpen} aria-controls="journey-configuration-content" onClick={() => setConfigurationOpen((previous) => !previous)}>
            {configurationOpen ? (<ChevronUp size={18} aria-hidden="true"/>) : (<ChevronDown size={18} aria-hidden="true"/>)}
            {configurationOpen
            ? greenChargeT("Hide configuration")
            : greenChargeT("Edit configuration")}
          </button>
        </div>
        {/* VALIDATION SUMMARY */}
        {planner.validationIssues.length > 0 && (<div ref={validationRef} tabIndex={-1} role="alert" className="app-card scroll-mt-24 space-y-3 border-danger">
            <div className="flex items-start gap-2 text-danger">
              <AlertTriangle size={22} className="shrink-0" aria-hidden="true"/>
              <h3 className="font-semibold"><GreenChargeTranslatedText text={"Review your journey configuration"} fallback={"Review your journey configuration"} /></h3>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-sm">
              {planner.validationIssues.map((issue, index) => (<li key={`${issue.field}-${index}`} className="wrap-break-word">
                    {issue.message}
                  </li>))}
            </ul>
          </div>)}
        {/* CONFIGURATION CONTENT */}
        <div id="journey-configuration-content" hidden={!configurationOpen} className="min-w-0 space-y-5">
          <JourneyLocationConfiguration origin={planner.form.origin} destination={planner.form.destination} waypoints={planner.form.waypoints} departureAt={planner.form.departureAt} onOriginChange={planner.setOrigin} onDestinationChange={planner.setDestination} onSwapLocations={planner.swapLocations} onDepartureChange={planner.setDepartureAt} onResetDeparture={planner.resetDeparture} onAddWaypoint={planner.addWaypoint} onRemoveWaypoint={planner.removeWaypoint} onWaypointLocationChange={planner.updateWaypointLocation} onWaypointDurationChange={planner.updateWaypointDuration} onMoveWaypoint={planner.moveWaypoint} validationIssues={planner.validationIssues} disabled={planner.isLoading} compact={singleColumn}/>
          <VehicleConfiguration vehicle={planner.form.vehicle} onChange={planner.updateVehicle} validationIssues={planner.validationIssues} disabled={planner.isLoading} compact={singleColumn}/>
          <JourneyPreferences preferences={planner.form.preferences} maximumVehicleChargingPowerKw={planner.form.vehicle
            .maximumChargingPowerKw} operators={operators} operatorsLoading={chargerFilters.status === 'loading'} operatorsError={chargerFilters.status === 'error'} onChange={planner.updatePreferences} validationIssues={planner.validationIssues} disabled={planner.isLoading} compact={singleColumn}/>
        </div>
        {/* PLANNING ACTIONS */}
        <section className="app-card space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-semibold"><GreenChargeTranslatedText text={"Ready to plan?"} fallback={"Ready to plan?"} /></h2>
              <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Calculate a journey using your current configuration."} fallback={"Calculate a journey using your current configuration."} /></p>
            </div>
            {planner.canPlan && (<span className="inline-flex items-center gap-2 text-sm font-medium text-success">
                <CheckCircle2 size={18} aria-hidden="true"/><GreenChargeTranslatedText text={"Locations confirmed"} fallback={"Locations confirmed"} /></span>)}
          </div>
          {!planner.canPlan &&
            !planner.isLoading && (<div className="status-message status-info">
                <Info size={18} className="shrink-0" aria-hidden="true"/>
                <p className="text-sm"><GreenChargeTranslatedText text={"Confirm your starting point, destination and any intermediate locations before planning."} fallback={"Confirm your starting point, destination and any intermediate locations before planning."} /></p>
              </div>)}
          {planner.isStale && (<div className="status-message status-warning">
              <AlertTriangle size={18} className="shrink-0" aria-hidden="true"/>
              <p className="text-sm"><GreenChargeTranslatedText text={"Your configuration has changed. Recalculate to update the previous journey result."} fallback={"Your configuration has changed. Recalculate to update the previous journey result."} /></p>
            </div>)}
          <div className={singleColumn
            ? 'grid grid-cols-1 gap-3'
            : 'flex flex-wrap gap-3'}>
            <button type="button" className="app-button-primary min-h-11 flex-1 justify-center" disabled={planner.isLoading} onClick={() => {
            void handlePlan();
        }}>
              {planner.isLoading ? (<LoaderCircle size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true"/>) : (<Navigation size={20} aria-hidden="true"/>)}
              {planner.isLoading
            ? greenChargeT("Planning journey…")
            : planner.hasResult
                ? greenChargeT("Recalculate journey")
                : greenChargeT("Plan my journey")}
            </button>
            {planner.isLoading ? (<button type="button" className="app-button min-h-11 justify-center" onClick={planner.cancel}>
                <X size={18} aria-hidden="true"/><GreenChargeTranslatedText text={"Cancel"} fallback={"Cancel"} /></button>) : (<button type="button" className="app-button min-h-11 justify-center" onClick={handleReset}>
                <RotateCcw size={18} aria-hidden="true"/><GreenChargeTranslatedText text={"New journey"} fallback={"New journey"} /></button>)}
          </div>
        </section>
      </div>
      {/* RESULTS SECTION */}
      <div ref={resultsRef} className="min-w-0 scroll-mt-24 space-y-5">
        <h2 ref={resultsHeadingRef} tabIndex={-1} className="text-xl font-bold"><GreenChargeTranslatedText text={"Journey results"} fallback={"Journey results"} /></h2>
        {/* LOADING STATE */}
        {planner.isLoading && (<PlanningLoading onCancel={planner.cancel}/>)}
        {/* REQUEST ERROR */}
        {planner.isError &&
            planner.error &&
            planner.validationIssues.length === 0 && (<section role="alert" className="app-card space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle size={25} className="shrink-0 text-danger" aria-hidden="true"/>
                <div className="min-w-0">
                  <h3 className="font-semibold"><GreenChargeTranslatedText text={"Journey calculation failed"} fallback={"Journey calculation failed"} /></h3>
                  <p className="mt-2 wrap-break-word text-sm text-muted">
                    {planner.error.message}
                  </p>
                  {planner.error.status === 429 && (<p className="mt-2 text-sm"><GreenChargeTranslatedText text={"The routing service is currently busy. Please try again shortly."} fallback={"The routing service is currently busy. Please try again shortly."} /></p>)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="app-button-primary min-h-11" disabled={!planner.canRetry} onClick={() => {
                void handleRetry();
            }}>
                  <RotateCcw size={17} aria-hidden="true"/><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
                <button type="button" className="app-button min-h-11" onClick={showConfiguration}><GreenChargeTranslatedText text={"Edit configuration"} fallback={"Edit configuration"} /></button>
              </div>
            </section>)}
        {/* EMPTY RESULTS */}
        {!plan &&
            !planner.isLoading &&
            !planner.isError && (<EmptyJourneyResults />)}
        {/* EXISTING RESULTS */}
        {plan && (<div className="min-w-0 space-y-4" aria-busy={planner.isLoading}>
            {planner.isLoading && (<div className="status-message status-info">
                <Clock size={18} className="shrink-0" aria-hidden="true"/>
                <p className="text-sm"><GreenChargeTranslatedText text={"Showing the previous journey while updated results are being calculated."} fallback={"Showing the previous journey while updated results are being calculated."} /></p>
              </div>)}
            <section className="app-card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Calculated journey"} fallback={"Calculated journey"} /></p>
                  <p className="mt-1 wrap-break-word font-semibold">
                    {plan.origin.displayName}
                    {' → '}
                    {plan.destination.displayName}
                  </p>
                </div>
                <button type="button" className="app-button min-h-11" disabled={planner.isLoading} onClick={handleClearResults}>
                  <X size={16} aria-hidden="true"/><GreenChargeTranslatedText text={"Clear result"} fallback={"Clear result"} /></button>
              </div>
              <nav aria-label={greenChargeT("Journey result sections")} className="flex flex-wrap gap-2">
                {RESULT_SECTIONS.map((section) => (<button key={section.id} type="button" aria-pressed={activeSection ===
                    section.id} className={[
                    'app-button min-h-11',
                    activeSection === section.id
                        ? 'border-primary bg-primary/10 text-brand'
                        : '',
                ].join(' ')} onClick={() => handleSectionChange(section.id)}>
                      {greenChargeT(section.label)}
                    </button>))}
              </nav>
            </section>
            <ErrorBoundary key={`${plan.calculatedAt}:${activeSection}`} sectionName={greenChargeT("Journey results")}>
              {renderResultSection(plan)}
            </ErrorBoundary>
            {/* RESERVATION HANDOFF */}
            {selectedReservationStop &&
                !planner.isStale &&
                !planner.isLoading && (<section ref={reservationRef} className="app-card scroll-mt-24 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 ref={reservationHeadingRef} tabIndex={-1} className="flex items-center gap-2 font-semibold">
                        <CalendarCheck size={21} className="shrink-0 text-brand" aria-hidden="true"/><GreenChargeTranslatedText text={"Prepare demo reservation"} fallback={"Prepare demo reservation"} /></h3>
                      <p className="mt-2 wrap-break-word text-sm text-muted">
                        {selectedReservationStop
                    .charger.chargerName}
                      </p>
                    </div>
                    <button type="button" className="app-icon-button" aria-label={greenChargeT("Close reservation preview")} onClick={() => setSelectedReservationStop(null)}>
                      <X size={19} aria-hidden="true"/>
                    </button>
                  </div>
                  <div className="status-message status-info">
                    <Info size={18} className="shrink-0" aria-hidden="true"/>
                    <p className="text-sm"><GreenChargeTranslatedText text={"Continue to the reservation page to review the charging station, start time and reservation duration. No reservation has been created yet."} fallback={"Continue to the reservation page to review the charging station, start time and reservation duration. No reservation has been created yet."} /></p>
                  </div>
                  <button type="button" className="app-button-primary min-h-11 w-full justify-center" onClick={continueToReservation}>
                    <CalendarCheck size={18} aria-hidden="true"/><GreenChargeTranslatedText text={"Continue to reservations"} fallback={"Continue to reservations"} /></button>
                </section>)}
          </div>)}
      </div>
      {/* GENERAL INFORMATION */}
      <section className="app-card space-y-3">
        <div className="flex items-center gap-2">
          <CarFront size={21} className="text-brand" aria-hidden="true"/>
          <h2 className="font-semibold"><GreenChargeTranslatedText text={"About journey planning"} fallback={"About journey planning"} /></h2>
        </div>
        <p className="text-sm text-muted"><GreenChargeTranslatedText text={"GreenChargeUK combines road routing, charging station catalogue information, vehicle battery simulation and UK electricity generation forecasts."} fallback={"GreenChargeUK combines road routing, charging station catalogue information, vehicle battery simulation and UK electricity generation forecasts."} /></p>
        <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Journey recommendations are estimates, not guarantees of actual vehicle range, traffic conditions or charging station availability. All reservations are demonstration reservations within GreenChargeUK."} fallback={"Journey recommendations are estimates, not guarantees of actual vehicle range, traffic conditions or charging station availability. All reservations are demonstration reservations within GreenChargeUK."} /></p>
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Data providers: Open Charge Map, OSRM, OpenStreetMap and the UK Carbon Intensity API."} fallback={"Data providers: Open Charge Map, OSRM, OpenStreetMap and the UK Carbon Intensity API."} /></p>
      </section>
    </div>);
}
export default JourneyPlannerPage;
