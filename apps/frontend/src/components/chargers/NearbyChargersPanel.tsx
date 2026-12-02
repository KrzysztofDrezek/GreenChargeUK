import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useRef,
  useState,
} from 'react';

import {
  AlertCircle,
  CarFront,
  Info,
  Navigation,
  Search,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  useRecommendedChargers,
  useChargerRoute,
} from '../../hooks/useRouting';

import { formatDistance } from '../../utils/formatters';

import LocationSearch from '../common/LocationSearch';
import LocationPickerDialog from '../common/LocationPickerDialog';

import RecommendedChargers from './RecommendedChargers';
import ChargerRoutePanel from './ChargerRoutePanel';

import {
  ROUTING_LIMITS,
  ROUTING_RADIUS_OPTIONS,
  ROUTING_SORT_LABELS,
} from '../../types/routing.types';

import type {
  RoutingSortBy,
  RecommendedChargersQuery,
  ChargerRouteResponse,
  RoutedCharger,
} from '../../types/routing.types';

import type {
  ChargerAccessCategory,
} from '../../types/charger.types';

import type {
  SelectedLocation,
} from '../../types/geocoding.types';

// ============================================
// COMPONENT PROPS
// ============================================

export interface NearbyChargersPanelProps {
  onSelectCharger?: (chargerId: string) => void;
  onReserve?: (chargerId: string) => void;

  onShowRoute?: (route: ChargerRouteResponse) => void;

  onLocationChange?: (
    location: SelectedLocation | null,
  ) => void;

  onRouteChange?: (
    route: ChargerRouteResponse | null,
  ) => void;

  onRecommendationsChange?: (
    chargers: RoutedCharger[],
  ) => void;

  chargingStartsAt?: string | null;
  initialLocation?: SelectedLocation | null;

  operators?: string[];
  accessCategories?: ChargerAccessCategory[];
  connectorType?: string;
  minPowerKw?: number | null;

  compact?: boolean;
}

// ============================================
// COMPONENT
// ============================================

export default function NearbyChargersPanel({
  onSelectCharger,
  onReserve,
  onShowRoute,
  onLocationChange,
  onRouteChange,
  onRecommendationsChange,

  chargingStartsAt = null,
  initialLocation = null,

  operators,
  accessCategories,
  connectorType,
  minPowerKw,

  compact = false,
}: NearbyChargersPanelProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    resolvedDistanceUnit,
    reducedMotion,
  } = useSettings();

  const language = settings.language;

  const recommended = useRecommendedChargers();
  const chargerRouting = useChargerRoute();

  const routePanelRef =
    useRef<HTMLElement | null>(null);

  // ==========================================
  // LOCAL STATE
  // ==========================================

  const [location, setLocation] =
    useState<SelectedLocation | null>(
      initialLocation,
    );

  const [locationRevision, setLocationRevision] =
    useState(0);

  const [isMapPickerOpen, setIsMapPickerOpen] =
    useState(false);

  const [radiusKm, setRadiusKm] =
    useState<number>(
      ROUTING_LIMITS.defaultRadiusKm,
    );

  const [candidateLimit, setCandidateLimit] =
    useState<number>(
      ROUTING_LIMITS.defaultCandidateLimit,
    );

  const [sortBy, setSortBy] =
    useState<RoutingSortBy>('duration');

  const [preferredOnly, setPreferredOnly] =
    useState(false);

  const [selectedChargerId, setSelectedChargerId] =
    useState<string | null>(null);

  const [bufferMinutes, setBufferMinutes] =
    useState<number>(
      ROUTING_LIMITS.defaultBufferMinutes,
    );

  const preferredOperators =
    settings.chargers.preferredOperators;

  const selectedCharger =
    recommended.chargers.find(
      (charger) =>
        charger.id === selectedChargerId,
    ) ?? null;

  const isBusy =
    recommended.isLoading ||
    chargerRouting.isLoading;

  // ==========================================
  // OPERATOR FILTERS
  // ==========================================

  const effectiveOperators =
    preferredOnly
      ? preferredOperators.filter(
          (operator) =>
            !operators?.length ||
            operators.some(
              (selected) =>
                selected.trim().toLowerCase() ===
                operator.trim().toLowerCase(),
            ),
        )
      : operators ?? [];

  const hasOperatorConflict =
    preferredOnly &&
    effectiveOperators.length === 0;

  const canSearch =
    location !== null &&
    !isBusy &&
    !hasOperatorConflict;

  // ==========================================
  // CURRENT SEARCH QUERY
  // ==========================================

  const currentQuery:
    RecommendedChargersQuery | null =
    location
      ? {
          latitude: location.latitude,
          longitude: location.longitude,

          countryCode: 'GB',

          radiusKm,
          limit: candidateLimit,
          sortBy,

          ...(effectiveOperators.length > 0
            ? { operators: effectiveOperators }
            : {}),

          ...(accessCategories?.length
            ? { accessCategories }
            : {}),

          ...(connectorType
            ? { connectorType }
            : {}),

          ...(minPowerKw !== null &&
          minPowerKw !== undefined
            ? { minPowerKw }
            : {}),
        }
      : null;

  const searchSettingsChanged =
    recommended.lastQuery !== null &&
    JSON.stringify(recommended.lastQuery) !==
      JSON.stringify(currentQuery);

  // ==========================================
  // SCROLL TO ROUTE PANEL
  // ==========================================

  function scrollToRoutePanel(): void {
    window.requestAnimationFrame(() => {
      const panel = routePanelRef.current;

      if (!panel) {
        return;
      }

      panel.focus({
        preventScroll: true,
      });

      panel.scrollIntoView({
        behavior: reducedMotion
          ? 'instant'
          : 'smooth',
        block: 'start',
      });
    });
  }

  // ==========================================
  // RESET ROUTING
  // ==========================================

  function resetRoute(): void {
    chargerRouting.reset();

    setSelectedChargerId(null);

    onRouteChange?.(null);
  }

  function resetSearch(): void {
    recommended.reset();

    onRecommendationsChange?.([]);

    resetRoute();
  }

  // ==========================================
  // LOCATION MANAGEMENT
  // ==========================================

  function handleLocationChange(
    nextLocation: SelectedLocation | null,
  ): void {
    setLocation(nextLocation);

    resetSearch();

    onLocationChange?.(nextLocation);
  }

  function handleMapLocation(
    nextLocation: SelectedLocation,
  ): void {
    handleLocationChange(nextLocation);

    setLocationRevision(
      (previous) => previous + 1,
    );

    setIsMapPickerOpen(false);
  }

  // ==========================================
  // SEARCH RECOMMENDED CHARGERS
  // ==========================================

  async function handleSearch(): Promise<void> {
    if (!canSearch || !currentQuery) {
      return;
    }

    resetRoute();

    onRecommendationsChange?.([]);

    const response =
      await recommended.search(currentQuery);

    if (response) {
      onRecommendationsChange?.(
        response.chargers,
      );
    }
  }

  // ==========================================
  // CHARGER DETAILS
  // ==========================================

  function handleSelectCharger(
    chargerId: string,
  ): void {
    onSelectCharger?.(chargerId);
  }

  // ==========================================
  // CALCULATE CHARGER ROUTE
  // ==========================================

  async function handleCalculateRoute(
    chargerId: string,
  ): Promise<void> {
    if (!location || recommended.isLoading) {
      return;
    }

    setSelectedChargerId(chargerId);

    onRouteChange?.(null);

    // Display the route panel immediately,
    // including its loading state.

    scrollToRoutePanel();

    const route =
      await chargerRouting.calculateRoute({
        chargerId,

        latitude: location.latitude,
        longitude: location.longitude,

        bufferMinutes,

        ...(chargingStartsAt
          ? { chargingStartsAt }
          : {}),
      });

    if (route) {
      onRouteChange?.(route);
    }
  }

  function handleRecalculateRoute(): void {
    if (!selectedChargerId) {
      return;
    }

    void handleCalculateRoute(
      selectedChargerId,
    );
  }

  // ==========================================
  // MAP ACTIONS
  // ==========================================

  function handleShowRoute(): void {
    if (chargerRouting.route) {
      onShowRoute?.(chargerRouting.route);
    }
  }

  function handleCancelRoute(): void {
    chargerRouting.cancel();

    onRouteChange?.(null);
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <section
      className="flex min-w-0 flex-col gap-5"
      aria-label={greenChargeT("Nearby charging stations")}
    >
      {/* LOCATION AND SEARCH SETTINGS */}

      <div className="app-card flex min-w-0 flex-col gap-4">
        <header className="flex min-w-0 items-start gap-3">
          <Navigation
            size={24}
            className="mt-1 shrink-0 text-primary"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <h2 className="text-lg font-semibold"><GreenChargeTranslatedText text={"Find chargers near you"} fallback={"Find chargers near you"} /></h2>

            <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Choose a location and compare charging stations by estimated driving time, distance or power."} fallback={"Choose a location and compare charging stations by estimated driving time, distance or power."} /></p>
          </div>
        </header>

        <LocationSearch
          key={locationRevision}
          label={greenChargeT("Starting location")}
          value={location}
          onChange={handleLocationChange}
          defaultCountry="GB"
          allowedCountries={['GB']}
          allowCountrySelection={false}
          allowGeolocation
          onPickOnMap={() => {
            setIsMapPickerOpen(true);
          }}
          disabled={isBusy}
          required
          compact={compact}
        />

        {/* SEARCH PARAMETERS */}

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-2">
            <span className="font-medium"><GreenChargeTranslatedText text={"Search radius"} fallback={"Search radius"} /></span>

            <select
              className="app-select w-full min-w-0"
              value={radiusKm}
              disabled={isBusy}
              onChange={(event) => {
                setRadiusKm(
                  Number(event.target.value),
                );
              }}
            >
              {ROUTING_RADIUS_OPTIONS.map(
                (radius) => (
                  <option key={radius} value={radius}>
                    {formatDistance(
                      radius,
                      resolvedDistanceUnit,
                      language,
                    )}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-2">
            <span className="font-medium"><GreenChargeTranslatedText text={"Sort recommendations"} fallback={"Sort recommendations"} /></span>

            <select
              className="app-select w-full min-w-0"
              value={sortBy}
              disabled={isBusy}
              onChange={(event) => {
                setSortBy(
                  event.target.value as RoutingSortBy,
                );
              }}
            >
              {Object.entries(
                ROUTING_SORT_LABELS,
              ).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-2">
            <span className="font-medium"><GreenChargeTranslatedText text={"Maximum recommendations"} fallback={"Maximum recommendations"} /></span>

            <select
              className="app-select w-full min-w-0"
              value={candidateLimit}
              disabled={isBusy}
              onChange={(event) => {
                setCandidateLimit(
                  Number(event.target.value),
                );
              }}
            >
              {[5, 10, 20, 30, 40, 50].map(
                (limit) => (
                  <option key={limit} value={limit}>
                    {limit}<GreenChargeTranslatedText text={"stations"} fallback={" stations"} /></option>
                ),
              )}
            </select>
          </label>

          <div className="flex min-w-0 flex-col justify-center gap-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={preferredOnly}
                disabled={
                  isBusy ||
                  preferredOperators.length === 0
                }
                onChange={(event) => {
                  setPreferredOnly(
                    event.target.checked,
                  );
                }}
              />

              <span className="font-medium"><GreenChargeTranslatedText text={"Preferred operators only"} fallback={"Preferred operators only"} /></span>
            </label>

            <p className="text-sm text-muted">
              {preferredOperators.length > 0
                ? greenChargeT("{{value0}} preferred operator(s) configured.", { value0: String(preferredOperators.length) })
                : greenChargeT("Configure preferred operators in Settings.")}
            </p>
          </div>
        </div>

        {/* CONFLICTING OPERATOR FILTERS */}

        {hasOperatorConflict && (
          <div
            className="status-message status-warning flex items-start gap-2"
            role="status"
          >
            <AlertCircle
              size={18}
              className="shrink-0"
              aria-hidden="true"
            />

            <p className="text-sm"><GreenChargeTranslatedText text={"No preferred operators match the current filters. Adjust your filters or disable preferred operators only."} fallback={"No preferred operators match the current filters. Adjust your filters or disable preferred operators only."} /></p>
          </div>
        )}

        {/* SEARCH ACTION */}

        <button
          type="button"
          className="app-button app-button-primary min-h-11 w-full"
          disabled={!canSearch}
          onClick={() => {
            void handleSearch();
          }}
        >
          <Search size={20} aria-hidden="true" />

          {recommended.isLoading
            ? greenChargeT("Finding charging stations...")
            : greenChargeT("Find recommended chargers")}
        </button>

        {!location && !isBusy && (
          <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Select a starting location to enable charger recommendations."} fallback={"Select a starting location to enable charger recommendations."} /></p>
        )}

        {/* SEARCH STATUS */}

        {searchSettingsChanged &&
          !recommended.isLoading &&
          recommended.data && (
            <div
              className="status-message status-warning flex items-start gap-2"
              role="status"
            >
              <AlertCircle
                size={18}
                className="shrink-0"
                aria-hidden="true"
              />

              <p className="text-sm"><GreenChargeTranslatedText text={"Search settings have changed. Run another search to update the recommendations."} fallback={"Search settings have changed. Run another search to update the recommendations."} /></p>
            </div>
          )}

        {/* LOCATION PRIVACY */}

        <div className="flex items-start gap-2 text-xs text-muted">
          <Info
            size={16}
            className="shrink-0"
            aria-hidden="true"
          />

          <p><GreenChargeTranslatedText text={"Location coordinates are sent to OSRM to calculate driving routes. Live traffic and real-time charger availability are not included. Charger coverage is currently limited to the UK."} fallback={"Location coordinates are sent to OSRM to calculate driving routes. Live traffic and real-time charger availability are not included. Charger coverage is currently limited to the UK."} /></p>
        </div>
      </div>

      {/* ROUTE PANEL — ABOVE RECOMMENDATIONS */}

      {selectedChargerId && (
        <section
          ref={routePanelRef}
          tabIndex={-1}
          aria-label={greenChargeT("Selected charging journey")}
          className="app-card flex min-w-0 flex-col gap-4 scroll-mt-48"
        >
          <div className="flex items-center gap-2">
            <CarFront
              size={20}
              className="text-primary"
              aria-hidden="true"
            />

            <span className="text-sm font-medium text-muted"><GreenChargeTranslatedText text={"Selected journey"} fallback={"Selected journey"} /></span>
          </div>

          <ChargerRoutePanel
            origin={location}
            chargerName={selectedCharger?.name}
            route={chargerRouting.route}
            isLoading={chargerRouting.isLoading}
            error={
              chargerRouting.error?.message ?? null
            }
            chargingStartsAt={chargingStartsAt}
            bufferMinutes={bufferMinutes}
            onBufferChange={setBufferMinutes}
            onCalculate={handleRecalculateRoute}
            onRetry={handleRecalculateRoute}
            onCancel={handleCancelRoute}
            onClear={resetRoute}
            onShowMap={
              onShowRoute ? handleShowRoute : undefined
            }
            onReserve={onReserve}
            compact={compact}
          />
        </section>
      )}

      {/* RECOMMENDED CHARGERS */}

      <div className="app-card min-w-0">
        <RecommendedChargers
          data={recommended.data}
          isLoading={recommended.isLoading}
          error={recommended.error?.message ?? null}
          selectedChargerId={selectedChargerId}
          onSelectCharger={
            onSelectCharger
              ? handleSelectCharger
              : undefined
          }
          onCalculateRoute={
            (chargerId) => {
              void handleCalculateRoute(chargerId);
            }
          }
          onRetry={() => {
            void handleSearch();
          }}
          onCancel={recommended.cancel}
          compact={compact}
        />
      </div>

      {/* LOCATION PICKER DIALOG */}

      <LocationPickerDialog
        isOpen={isMapPickerOpen}
        onClose={() => {
          setIsMapPickerOpen(false);
        }}
        onSelect={handleMapLocation}
        value={location}
        countryCode="GB"
        title={greenChargeT("Choose your starting location")}
      />
    </section>
  );
}
