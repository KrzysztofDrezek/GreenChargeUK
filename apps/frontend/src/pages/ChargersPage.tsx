import { useAppTranslation as useGreenChargeTranslation } from '../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../i18n/TranslatedText';
import {
  Suspense,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Map as MapIcon,
  List,
  Search,
  SlidersHorizontal,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
  LoaderCircle,
  Expand,
} from 'lucide-react';
import { useSettings } from '../hooks/useSettings';
import ChargerMap from '../components/chargers/ProtectedChargerMap';
import {
  useChargers,
  useChargerFilters,
  useFullChargerCatalogue,
} from '../hooks/useChargers';
import ChargerList from '../components/chargers/ChargerList';
import ChargerFilters from '../components/chargers/ChargerFilters';
import ChargerDetails from '../components/chargers/ChargerDetails';
import ChargerMapDialog from '../components/chargers/ChargerMapDialog';
import NearbyChargersPanel from '../components/chargers/NearbyChargersPanel';
import type { ChargerRouteResponse, RoutedCharger } from '../types/routing.types';
import type { SelectedLocation } from '../types/geocoding.types';
import type {
  MapViewport,
} from '../components/chargers/ChargerMap';
import {
  createDefaultChargerFilters,
  countActiveChargerFilters,
} from '../utils/chargerFilters.utils';
import type {
  ChargerFilterValues,
} from '../utils/chargerFilters.utils';
import {
  CHARGER_PAGINATION,
} from '../types/charger.types';
import type {
  ChargerSearchQuery,
  ChargerSearchItem,
} from '../types/charger.types';
import { formatNumber } from '../utils/formatters';
import { parseReservationHandoff } from '../utils/reservation.utils';
import '../styles/chargers.css';
// CONFIGURATION
const PAGE_SIZE = CHARGER_PAGINATION.defaultPageSize;
const EMPTY_CHARGERS: ChargerSearchItem[] = [];
interface SavedViewport {
  queryKey: string;
  viewport: MapViewport;
}
// SPATIAL FILTERING
function isChargerInsideViewport(
  charger: ChargerSearchItem,
  viewport: MapViewport,
): boolean {
  const latitude = charger.latitude;
  const longitude = charger.longitude;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return false;
  }
  if (
    latitude < viewport.south ||
    latitude > viewport.north
  ) {
    return false;
  }
  // Support wrapped Leaflet longitudes.
  const centre =
    (viewport.west + viewport.east) / 2;
  const adjustedLongitude =
    longitude +
    Math.round((centre - longitude) / 360) * 360;
  return (
    adjustedLongitude >= viewport.west &&
    adjustedLongitude <= viewport.east
  );
}
// CHARGERS PAGE
export default function ChargersPage() {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    reducedMotion,
    updateChargerPreferences,
  } = useSettings();
  const language = settings.language;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] =
    useSearchParams();
  const search = searchParams.get('search') ?? '';
  const [searchDraft, setSearchDraft] = useState({
    source: search,
    value: search,
  });
  const searchInput =
    searchDraft.source === search
      ? searchDraft.value
      : search;
  const [filterValues, setFilterValues] =
    useState(createDefaultChargerFilters);
  const [filtersOpen, setFiltersOpen] =
    useState(false);
  const [mapDialogOpen, setMapDialogOpen] =
    useState(false);
  const [nearbyOpen, setNearbyOpen] = useState(false);
  const [routeMap, setRouteMap] = useState<ChargerRouteResponse | null>(null);
  const [nearbyLocation, setNearbyLocation] = useState<SelectedLocation | null>(null);
  const [recommendations, setRecommendations] = useState<RoutedCharger[]>([]);
  const mapSectionRef = useRef<HTMLDivElement>(null);
  const [searchVisibleArea, setSearchVisibleArea] =
    useState(true);

  const [savedViewport, setSavedViewport] =
    useState<SavedViewport | null>(null);

  const [selectedChargerId, setSelectedChargerId] =
    useState<string | null>(() => parseReservationHandoff(searchParams)?.chargerId ?? null);

  const [pagination, setPagination] = useState({
    key: '',
    page: 0,
  });

  // ACCESSIBLE MAP DISPLAY

  const preferSeparateMap =
    settings.accessibility.simplifiedInterface ||
    settings.accessibility.fontScale >= 150;

  const mapViewSelected =
    settings.chargers.defaultView === 'map';

  const showInlineMap =
    mapViewSelected &&
    !preferSeparateMap &&
    !mapDialogOpen;

  const mapContextActive =
    mapViewSelected || mapDialogOpen;

  // BASE SEARCH QUERY

  const baseQuery: ChargerSearchQuery = {
    countryCode: settings.country,
    search: search || undefined,

    operators:
      filterValues.operators.length > 0
        ? filterValues.operators
        : undefined,

    accessCategories:
      filterValues.accessCategories.length > 0
        ? filterValues.accessCategories
        : undefined,

    connectorType:
      filterValues.connectorType || undefined,

    minPowerKw:
      filterValues.minPowerKw ?? undefined,

    sortBy: filterValues.sortBy,
    sortDirection: filterValues.sortDirection,
  };

  const queryKey = JSON.stringify(baseQuery);

  const viewport =
    savedViewport?.queryKey === queryKey
      ? savedViewport.viewport
      : null;

  const useSpatialFiltering =
    mapContextActive && searchVisibleArea;

  // DATA HOOKS

  const filters =
    useChargerFilters(settings.country);

  const mapCatalogue =
    useFullChargerCatalogue(
      baseQuery,
      mapContextActive,
    );

  const mapChargers =
    mapCatalogue.data ?? EMPTY_CHARGERS;
  // Preserve catalogue markers and include recommendations outside the text search.
  const displayedMapChargers = useMemo(() => {
    const stations = new Map<string, ChargerSearchItem>();
    for (const charger of mapChargers) stations.set(charger.id, charger);
    for (const charger of recommendations) stations.set(charger.id, charger);
    return [...stations.values()];
  }, [mapChargers, recommendations]);

  // VISIBLE CHARGERS

  const visibleChargers = useMemo(() => {
    if (!viewport || !useSpatialFiltering) {
      return mapChargers;
    }

    return mapChargers.filter((charger) =>
      isChargerInsideViewport(charger, viewport),
    );
  }, [
    mapChargers,
    viewport,
    useSpatialFiltering,
  ]);

  const localResultsAvailable =
    useSpatialFiltering &&
    mapCatalogue.data !== null;

  const paginationKey = JSON.stringify({
    queryKey,
    mode: useSpatialFiltering ? 'viewport' : 'catalogue',
    bounds: useSpatialFiltering ? viewport : null,
  });

  const requestedPage =
    pagination.key === paginationKey
      ? pagination.page
      : 0;

  const catalogue = useChargers(
    {
      ...baseQuery,
      limit: PAGE_SIZE,
      offset: requestedPage * PAGE_SIZE,
    },
    !localResultsAvailable,
  );

  const total =
    localResultsAvailable
      ? visibleChargers.length
      : catalogue.data?.total ?? 0;

  const pageCount =
    Math.max(1, Math.ceil(total / PAGE_SIZE));

  const page = Math.min(
    requestedPage,
    pageCount - 1,
  );

  const chargers =
    localResultsAvailable
      ? visibleChargers.slice(
          page * PAGE_SIZE,
          (page + 1) * PAGE_SIZE,
        )
      : catalogue.data?.chargers ?? EMPTY_CHARGERS;

  const listLoading =
    localResultsAvailable
      ? false
      : catalogue.isLoading;

  const activeFilterCount =
    countActiveChargerFilters(filterValues);

  const isFetching =
    catalogue.isLoading ||
    catalogue.isRefreshing ||
    filters.isLoading ||
    filters.isRefreshing ||
    mapCatalogue.isLoading ||
    mapCatalogue.isRefreshing;

  // PAGE ACTIONS

  function resetPagination(): void {
    setPagination({ key: '', page: 0 });
  }

  function applySearch(): void {
    const nextParams =
      new URLSearchParams(searchParams);

    nextParams.delete('chargerId');
    const value = searchInput.trim();

    if (value) {
      nextParams.set('search', value);
    } else {
      nextParams.delete('search');
    }

    setSearchDraft({
      source: value,
      value,
    });

    resetPagination();
    setSearchParams(nextParams);
  }

  function clearSearch(): void {
    const nextParams =
      new URLSearchParams(searchParams);

    nextParams.delete('search');
    nextParams.delete('chargerId');
    setSearchDraft({
      source: '',
      value: '',
    });

    resetPagination();
    setSearchParams(nextParams);
  }

  function updateFilters(
    values: ChargerFilterValues,
  ): void {
    setFilterValues(values);
    resetPagination();
  }

  function refreshCatalogue(): void {
    filters.refresh();
    catalogue.refresh();

    if (mapContextActive) {
      mapCatalogue.refresh();
    }
  }

  function changePage(nextPage: number): void {
    setPagination({
      key: paginationKey,
      page: Math.max(
        0,
        Math.min(nextPage, pageCount - 1),
      ),
    });
  }

  function handleViewportChange(
    nextViewport: MapViewport,
  ): void {
    setSavedViewport({
      queryKey,
      viewport: nextViewport,
    });
  }

  function selectCharger(
    charger: ChargerSearchItem,
  ): void {
    setMapDialogOpen(false);
    setSelectedChargerId(charger.id);
  }

  function reserveCharger(charger: string | { id: string }): void {
    const id = typeof charger === 'string' ? charger : charger.id;
    navigate(`/reservations?chargerId=${encodeURIComponent(id)}`);
  }
  function openMap(): void {
    updateChargerPreferences({
      defaultView: 'map',
    });

    setMapDialogOpen(true);
  }

  function selectMapView(): void {
    updateChargerPreferences({
      defaultView: 'map',
    });

    if (preferSeparateMap) {
      setMapDialogOpen(true);
    }
  }

  function selectListView(): void {
    setMapDialogOpen(false);

    updateChargerPreferences({
      defaultView: 'list',
    });

    resetPagination();
  }

  function toggleNearby(): void {
    if (nearbyOpen) {
      setRouteMap(null);
      setNearbyLocation(null);
      setRecommendations([]);
    }
    setNearbyOpen(!nearbyOpen);
  }

  function handleNearbyRoute(route: ChargerRouteResponse | null): void {
    setRouteMap(route);
    if (route) updateChargerPreferences({ defaultView: 'map' });
  }

  function handleShowRoute(route: ChargerRouteResponse): void {
    handleNearbyRoute(route);
    if (preferSeparateMap) {
      setMapDialogOpen(true);
      return;
    }
    setMapDialogOpen(false);
    window.requestAnimationFrame(() => {
      mapSectionRef.current?.scrollIntoView({
        behavior: reducedMotion ? 'instant' : 'smooth', block: 'start',
      });
    });
  }

  // SHARED MAP PROPERTIES

  const mapProps = {
    chargers: displayedMapChargers,
    selectedChargerId: selectedChargerId ?? routeMap?.chargerId ?? null,
    initialViewport: routeMap ? null : viewport,
    userLocation: routeMap?.origin ?? nearbyLocation ?? undefined,
    routeCoordinates: routeMap?.geometry.coordinates ?? [],
    onSelectCharger: selectCharger,
    onViewportChange: handleViewportChange,
    autoFit: true,
    fitKey: routeMap ? `route:${routeMap.chargerId}:${routeMap.calculatedAt}` : queryKey,

    isLoading:
      mapCatalogue.isLoading ||
      mapCatalogue.isRefreshing,
  };

  // PAGE RENDER

  return (
    <section className="chargers-page flex flex-col gap-6">

      {/* PAGE HEADER */}

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold"><GreenChargeTranslatedText text={"Find Chargers"} fallback={"Find Chargers"} /></h1>

          <p className="text-muted mt-2"><GreenChargeTranslatedText text={"Discover electric vehicle charging stations across the United Kingdom."} fallback={"Discover electric vehicle charging stations across the United Kingdom."} /></p>
        </div>

        <button
          type="button"
          className="app-button"
          onClick={refreshCatalogue}
          disabled={isFetching}
        >
          <RefreshCw
            size={18}
            aria-hidden="true"
            className={
              isFetching && !reducedMotion
                ? 'animate-spin'
                : undefined
            }
          />

          {isFetching ? greenChargeT("Updating...") : greenChargeT("Refresh data")}
        </button>
      </header>

      {/* NEARBY SEARCH */}
      <div className="app-card flex flex-col gap-3 p-5">
        <button type="button" className="app-button" aria-expanded={nearbyOpen}
          aria-controls="nearby-chargers-panel" onClick={toggleNearby}>
          <MapIcon size={18} aria-hidden="true" />
          {nearbyOpen ? greenChargeT("Hide nearby charger search") : greenChargeT("Find chargers near a location")}
        </button>
        <div id="nearby-chargers-panel" hidden={!nearbyOpen}>
          {nearbyOpen && <NearbyChargersPanel
            operators={filterValues.operators}
            accessCategories={filterValues.accessCategories}
            connectorType={filterValues.connectorType}
            minPowerKw={filterValues.minPowerKw}
            onSelectCharger={(id) => setSelectedChargerId(id)}
            onReserve={reserveCharger}
            onLocationChange={setNearbyLocation}
            onRecommendationsChange={setRecommendations}
            onRouteChange={handleNearbyRoute}
            onShowRoute={handleShowRoute}
          />}
        </div>
      </div>

      {/* SEARCH */}

      <div className="app-card p-5 flex flex-col gap-4">
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            applySearch();
          }}
        >
          <div className="flex-1 min-w-0">
            <label
              htmlFor="charger-search"
              className="sr-only"
            ><GreenChargeTranslatedText text={"Search charging stations"} fallback={"Search charging stations"} /></label>

            <input
              id="charger-search"
              type="search"
              className="app-input w-full"
              placeholder={greenChargeT("Search by name, city or postcode...")}
              value={searchInput}
              onChange={(event) =>
                setSearchDraft({
                  source: search,
                  value: event.target.value,
                })
              }
            />
          </div>

          <button
            type="submit"
            className="app-button app-button-primary"
          >
            <Search size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Search"} fallback={"Search"} /></button>

          {search && (
            <button
              type="button"
              className="app-button"
              onClick={clearSearch}
            >
              <X size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Clear"} fallback={"Clear"} /></button>
          )}
        </form>

        {/* VIEW CONTROLS */}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className="app-button"
            aria-expanded={filtersOpen}
            aria-controls="charger-filters-panel"
            onClick={() =>
              setFiltersOpen((current) => !current)
            }
          >
            <SlidersHorizontal
              size={18}
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Filters"} fallback={"Filters"} />{activeFilterCount > 0 && (
              <span className="text-brand font-bold">
                ({activeFilterCount})
              </span>
            )}
          </button>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={greenChargeT("Charging station display")}
          >
            <button
              type="button"
              className={
                mapViewSelected
                  ? 'app-button app-button-primary'
                  : 'app-button'
              }
              aria-pressed={mapViewSelected}
              onClick={selectMapView}
            >
              <MapIcon size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Map"} fallback={"Map"} /></button>

            <button
              type="button"
              className={
                !mapViewSelected
                  ? 'app-button app-button-primary'
                  : 'app-button'
              }
              aria-pressed={!mapViewSelected}
              onClick={selectListView}
            >
              <List size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"List"} fallback={"List"} /></button>

            <button
              type="button"
              className="app-button"
              onClick={openMap}
            >
              <Expand size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Open map"} fallback={"Open map"} /></button>
          </div>
        </div>

        {/* SPATIAL FILTER CONTROL */}

        {mapContextActive && (
          <label className="flex flex-wrap items-center gap-3 cursor-pointer rounded-lg border border-line p-3">
            <input
              type="checkbox"
              className="size-5 accent-primary shrink-0"
              checked={searchVisibleArea}
              onChange={(event) => {
                setSearchVisibleArea(
                  event.target.checked,
                );

                resetPagination();
              }}
            />

            <span className="font-medium"><GreenChargeTranslatedText text={"Search within visible map area"} fallback={"Search within visible map area"} /></span>
          </label>
        )}
      </div>

      {/* FILTERS */}

      <div
        id="charger-filters-panel"
        hidden={!filtersOpen}
      >
        {filtersOpen && (
          <ChargerFilters
            values={filterValues}
            options={filters.data}
            onChange={updateFilters}
            isLoading={filters.isLoading}
          />
        )}
      </div>

      {/* API ERRORS */}

      {(catalogue.isError ||
        filters.isError ||
        mapCatalogue.isError) && (
        <div
          className="status-message status-warning"
          role="alert"
        >
          <AlertCircle
            size={21}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Some charging station data could not be loaded."} fallback={"Some charging station data could not be loaded."} /></p>

            {[
              catalogue.error,
              filters.error,
              mapCatalogue.error,
            ].filter(Boolean).map((error, index) => (
              <p key={index} className="mt-1">
                {error?.message}
              </p>
            ))}

            <button
              type="button"
              className="app-button mt-3"
              onClick={refreshCatalogue}
              disabled={isFetching}
            ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          </div>
        </div>
      )}

      {/* RESULTS SUMMARY */}

      <div
        className="flex flex-wrap items-center justify-between gap-3"
        role="status"
        aria-live="polite"
      >
        <div>
          <p className="font-semibold">
            {listLoading
              ? greenChargeT("Loading charging stations...")
              : localResultsAvailable || catalogue.data
                ? greenChargeT("{{value0}} charging stations found", { value0: String(formatNumber(total, language)) })
                : greenChargeT("Charging station results unavailable")}
          </p>

          {localResultsAvailable && viewport && (
            <p className="text-muted text-sm mt-1"><GreenChargeTranslatedText text={"Showing stations within the visible map area."} fallback={"Showing stations within the visible map area."} /></p>
          )}

          {useSpatialFiltering &&
            !localResultsAvailable &&
            !mapCatalogue.isError && (
              <p className="text-muted text-sm mt-1"><GreenChargeTranslatedText text={"Map area filtering will be available when the catalogue has loaded."} fallback={"Map area filtering will be available when the catalogue has loaded."} /></p>
            )}

          {useSpatialFiltering &&
            !localResultsAvailable &&
            mapCatalogue.isError && (
              <p className="text-muted text-sm mt-1"><GreenChargeTranslatedText text={"Map area filtering unavailable. Showing catalogue results."} fallback={"Map area filtering unavailable. Showing catalogue results."} /></p>
            )}
        </div>

        {filters.data && (
          <p className="text-muted"><GreenChargeTranslatedText text={"UK catalogue:"} fallback={"UK catalogue:"} />{' '}
            {formatNumber(
              filters.data.stationCount,
              language,
            )}
            {<GreenChargeTranslatedText text={"stations"} fallback={" stations"} />}
          </p>
        )}
      </div>

      {/* MAP DOWNLOAD PROGRESS */}

      {mapContextActive &&
        (mapCatalogue.isLoading ||
          mapCatalogue.isRefreshing) && (
          <div className="charger-catalogue-progress">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium"><GreenChargeTranslatedText text={"Loading map catalogue"} fallback={"Loading map catalogue"} /></span>

              {mapCatalogue.progress.total > 0 && (
                <span className="font-semibold tabular-nums">
                  {mapCatalogue.progress.percentage}%
                </span>
              )}
            </div>

            <progress
              max={100}
              value={
                mapCatalogue.progress.total > 0
                  ? mapCatalogue.progress.percentage
                  : undefined
              }
              aria-label={greenChargeT("Map catalogue download progress")}
            />

            <p className="text-muted text-sm">
              {mapCatalogue.progress.total > 0
                ? greenChargeT("{{value0}} of {{value1}} stations loaded", { value0: String(formatNumber(
                    mapCatalogue.progress.loaded,
                    language,
                  )), value1: String(formatNumber(
                    mapCatalogue.progress.total,
                    language,
                  )) })
                : greenChargeT("Retrieving station catalogue...")}
            </p>
          </div>
        )}

      {/* SEPARATE MAP ACCESS */}

      {preferSeparateMap &&
        mapViewSelected &&
        !mapDialogOpen && (
          <div className="app-card p-5 flex flex-col gap-3">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Interactive map"} fallback={"Interactive map"} /></p>

            <p className="text-muted"><GreenChargeTranslatedText text={"Open the map in a separate window for a larger and more accessible view."} fallback={"Open the map in a separate window for a larger and more accessible view."} /></p>

            <button
              type="button"
              className="app-button app-button-primary w-full"
              onClick={openMap}
            >
              <Expand size={20} aria-hidden="true" /><GreenChargeTranslatedText text={"Open interactive map"} fallback={"Open interactive map"} /></button>
          </div>
        )}

      {/* MAP AND LIST */}

      <div
        className={
          showInlineMap
            ? 'chargers-results-layout has-map'
            : 'chargers-results-layout'
        }
      >
        {showInlineMap && (
          <div ref={mapSectionRef} className="chargers-map-column scroll-mt-48">
            <Suspense
              fallback={
                <div
                  className="app-card p-8 flex flex-col items-center justify-center gap-3"
                  role="status"
                  style={{ minHeight: '400px' }}
                >
                  <LoaderCircle
                    size={32}
                    className={
                      reducedMotion
                        ? 'text-brand'
                        : 'text-brand animate-spin'
                    }
                    aria-hidden="true"
                  />

                  <p className="text-muted">
                    Initialising interactive map...
                  </p>
                </div>
              }
            >
              <ChargerMap
                {...mapProps}
                onExpand={openMap}
                height="600px"
              />
            </Suspense>
          </div>
        )}

        {/* DYNAMIC STATION LIST */}

        <div className="chargers-list-column flex flex-col gap-4">
          <div
            className={
              showInlineMap
                ? 'chargers-list-scroll'
                : undefined
            }
          >
            {localResultsAvailable ||
              catalogue.data ||
              listLoading ? (
              <ChargerList
                chargers={chargers}
                selectedChargerId={selectedChargerId}
                onSelectCharger={selectCharger}
                isLoading={listLoading}
                compact={showInlineMap}
              />
            ) : (
              <div className="app-card p-6">
                <p className="text-muted"><GreenChargeTranslatedText text={"Charging station results are currently unavailable."} fallback={"Charging station results are currently unavailable."} /></p>
              </div>
            )}
          </div>

          {/* PAGINATION */}

          {total > 0 && (
            <nav
              className="flex flex-wrap items-center justify-center gap-3"
              aria-label={greenChargeT("Charging station results pages")}
            >
              <button
                type="button"
                className="app-button"
                disabled={page === 0 || listLoading}
                onClick={() => changePage(page - 1)}
              >
                <ChevronLeft
                  size={18}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Previous"} fallback={"Previous"} /></button>

              <span className="font-medium tabular-nums"><GreenChargeTranslatedText text={"Page"} fallback={"Page "} />{page + 1}<GreenChargeTranslatedText text={"of"} fallback={" of "} />{pageCount}
              </span>

              <button
                type="button"
                className="app-button"
                disabled={
                  page >= pageCount - 1 ||
                  listLoading
                }
                onClick={() => changePage(page + 1)}
              ><GreenChargeTranslatedText text={"Next"} fallback={"Next"} /><ChevronRight
                  size={18}
                  aria-hidden="true"
                />
              </button>
            </nav>
          )}
        </div>
      </div>

      {/* EXPANDED MAP */}

      <ChargerMapDialog
        {...mapProps}
        isOpen={mapDialogOpen}
        onClose={() => setMapDialogOpen(false)}
      />
      {/* STATION DETAILS */}
      <ChargerDetails
        chargerId={selectedChargerId}
        onClose={() => setSelectedChargerId(null)}
        onReserve={reserveCharger}
      />
      {/* ATTRIBUTION */}
      <footer className="text-muted text-sm">
        <p><GreenChargeTranslatedText text={"Charging station data provided by"} fallback={"Charging station data provided by"} />{' '}
          <a
            href="https://openchargemap.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Open Charge Map
          </a>
          .
        </p>
        <p className="mt-2"><GreenChargeTranslatedText text={"Station access categories do not indicate real-time availability. Charging prices and operating conditions should be verified with the charging operator."} fallback={"Station access categories do not indicate real-time availability. Charging prices and operating conditions should be verified with the charging operator."} /></p>
      </footer>
    </section>
  );
}
