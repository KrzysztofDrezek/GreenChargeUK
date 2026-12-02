import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  MapPin,
  Zap,
  LocateFixed,
  Maximize,
  Expand,
} from 'lucide-react';
import { useSettings } from '../../hooks/useSettings';
import {
  CHARGER_ACCESS_CATEGORIES,
  CHARGER_ACCESS_LABELS,
  CHARGER_ACCESS_SYMBOLS,
} from '../../types/charger.types';
import type {
  ChargerSearchItem,
  ChargerAccessCategory,
  Coordinates,
} from '../../types/charger.types';
import {
  formatPower,
  formatDistance,
  formatNumber,
} from '../../utils/formatters';
import 'leaflet/dist/leaflet.css';
// ============================================
// GREENCHARGE UK
// Interactive Charger Map
// ============================================
const UK_CENTRE: L.LatLngTuple = [
  54.5,
  -3.2,
];
const DEFAULT_ZOOM = 6;
const TILE_URL =
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const EMPTY_FOCUS_CHARGERS: readonly ChargerSearchItem[] = [];
const EMPTY_ROUTE:
  readonly (readonly [number, number])[] = [];
// ============================================
// MAP VIEWPORT TYPES
// ============================================
export interface MapViewport {
  north: number;
  south: number;
  east: number;
  west: number;
  zoom: number;
  centre: Coordinates;
}
export interface ChargerMapProps {
  chargers: readonly ChargerSearchItem[];
  selectedChargerId?: string | null;
  focusChargers?: readonly ChargerSearchItem[];
  userLocation?: Coordinates | null;
  routeCoordinates?:
    readonly (readonly [number, number])[];
  onSelectCharger?: (
    charger: ChargerSearchItem,
  ) => void;
  onViewportChange?: (
    viewport: MapViewport,
  ) => void;
  onExpand?: () => void;
  initialViewport?: MapViewport | null;

  isLoading?: boolean;
  height?: string;
  autoFit?: boolean;
  fitKey?: string;
}

type AccessPalette = Record<
  ChargerAccessCategory,
  string
>;

// ============================================
// ACCESSIBILITY COLOURS
// ============================================

function readAccessPalette(): AccessPalette {
  const styles = getComputedStyle(
    document.documentElement,
  );

  return {
    public:
      styles.getPropertyValue(
        '--access-public',
      ).trim() || '#22c55e',

    membership:
      styles.getPropertyValue(
        '--access-membership',
      ).trim() || '#f59e0b',

    prior_notice:
      styles.getPropertyValue(
        '--access-prior-notice',
      ).trim() || '#3b82f6',

    restricted:
      styles.getPropertyValue(
        '--access-restricted',
      ).trim() || '#94a3b8',

    unknown:
      styles.getPropertyValue(
        '--access-unknown',
      ).trim() || '#a855f7',
  };
}

function useAccessPalette(): AccessPalette {
  const [palette, setPalette] =
    useState(readAccessPalette);

  useEffect(() => {
    const observer = new MutationObserver(
      () => {
        setPalette(readAccessPalette());
      },
    );

    observer.observe(
      document.documentElement,
      {
        attributes: true,

        attributeFilter: [
          'data-theme',
          'data-colour-vision',
          'data-high-contrast',
          'data-forced-colours',
        ],
      },
    );

    return () => observer.disconnect();
  }, []);

  return palette;
}

// ============================================
// COORDINATE VALIDATION
// ============================================

function isValidPosition(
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

// ============================================
// MAP VIEWPORT TRACKING
// ============================================

interface ViewportTrackerProps {
  onChange?: (
    viewport: MapViewport,
  ) => void;
}

function ViewportTracker({
  onChange,
}: ViewportTrackerProps) {
  const map = useMap();

  const lastViewportKey =
    useRef<string | null>(null);

  const callbackRef =
    useRef(onChange);

  useEffect(() => {
    callbackRef.current = onChange;
  }, [onChange]);

  function reportViewport(): void {
    const bounds = map.getBounds();
    const centre = map.getCenter();

    const viewport: MapViewport = {
      north: bounds.getNorth(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      west: bounds.getWest(),
      zoom: map.getZoom(),

      centre: {
        latitude: centre.lat,
        longitude: centre.lng,
      },
    };

    const key = JSON.stringify(viewport);

    if (lastViewportKey.current === key) {
      return;
    }

    lastViewportKey.current = key;

    callbackRef.current?.(viewport);
  }

  useMapEvents({
    moveend: reportViewport,
    zoomend: reportViewport,
    resize: reportViewport,
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const bounds = map.getBounds();
      const centre = map.getCenter();

      const viewport: MapViewport = {
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
        zoom: map.getZoom(),

        centre: {
          latitude: centre.lat,
          longitude: centre.lng,
        },
      };

      const key = JSON.stringify(viewport);

      if (lastViewportKey.current !== key) {
        lastViewportKey.current = key;
        callbackRef.current?.(viewport);
      }
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [map]);

  return null;
}

// ============================================
// MAP BOUNDS
// ============================================

function createMapBounds(
  chargers: readonly ChargerSearchItem[],
  userLocation: Coordinates | null,
  route: readonly L.LatLngTuple[],
): L.LatLngBounds {
  const bounds = L.latLngBounds([]);

  for (const charger of chargers) {
    bounds.extend([
      charger.latitude,
      charger.longitude,
    ]);
  }

  if (userLocation) {
    bounds.extend([
      userLocation.latitude,
      userLocation.longitude,
    ]);
  }

  for (const position of route) {
    bounds.extend(position);
  }

  return bounds;
}

// ============================================
// MAP CONTROLS
// ============================================

interface MapControlsProps {
  chargers: readonly ChargerSearchItem[];
  focusChargers: readonly ChargerSearchItem[];
  userLocation: Coordinates | null;
  route: L.LatLngTuple[];
  reducedMotion: boolean;
  autoFit: boolean;
  fitKey: string;
  isLoading: boolean;
  preserveInitialViewport: boolean;
}

function MapControls({
  chargers,
  focusChargers,
  userLocation,
  route,
  reducedMotion,
  autoFit,
  fitKey,
  isLoading,
  preserveInitialViewport,
}: MapControlsProps) {
  const greenChargeT = useGreenChargeTranslation();

  const map = useMap();
  const hasRoute = route.length >= 2;
  const hasRecommendations = focusChargers.length > 0;
  const focusKey = hasRoute
    ? JSON.stringify(['route', fitKey, route, userLocation])
    : hasRecommendations
      ? JSON.stringify(['nearby', userLocation, focusChargers.map(
          (charger) => [charger.id, charger.latitude, charger.longitude],
        )])
      : userLocation
        ? JSON.stringify(['location', userLocation.latitude, userLocation.longitude])
        : `catalogue:${fitKey}`;
  const previousFitKey = useRef<string | null>(
    preserveInitialViewport && !hasRoute && !userLocation && !hasRecommendations
      ? focusKey
      : null,
  );
  const allBounds = useMemo(
    () => createMapBounds(chargers, userLocation, route),
    [chargers, userLocation, route],
  );
  const focusBounds = useMemo(() => {
    if (hasRoute) {
      return createMapBounds([], userLocation, route);
    }
    if (hasRecommendations) {
      return createMapBounds(focusChargers, userLocation, []);
    }
    if (userLocation) {
      return createMapBounds([], userLocation, []);
    }
    return allBounds;
  }, [hasRoute, hasRecommendations, focusChargers, userLocation, route, allBounds]);
  const focusZoom = hasRoute ? 16 : hasRecommendations ? 14 : userLocation ? 13 : 15;
  function fitBounds(bounds: L.LatLngBounds, maxZoom: number): void {
    map.stop();
    map.invalidateSize({ animate: false, pan: false });
    if (!bounds.isValid()) {
      map.setView(UK_CENTRE, DEFAULT_ZOOM, { animate: !reducedMotion });
      return;
    }
    map.fitBounds(bounds, {
      padding: [40, 40], maxZoom, animate: !reducedMotion,
    });
  }
  useEffect(() => {
    // Route and location fitting must not wait for the full catalogue.
    if (!autoFit || (!hasRoute && !hasRecommendations && !userLocation && isLoading) ||
        !focusBounds.isValid() || previousFitKey.current === focusKey) {
      return;
    }
    previousFitKey.current = focusKey;
    map.stop();
    map.invalidateSize({ animate: false, pan: false });
    map.fitBounds(focusBounds, {
      padding: [40, 40],
      maxZoom: focusZoom,
      animate: !reducedMotion,
    });
  }, [map, autoFit, hasRoute, hasRecommendations, userLocation, isLoading,
    focusBounds, focusKey, focusZoom, reducedMotion]);
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false, pan: false, debounceMoveend: true });
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return (
    <div
      className="absolute top-3 right-3 flex flex-col items-end gap-2"
      style={{ zIndex: 1000 }}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {hasRoute && (
        <button type="button" className="app-button bg-surface min-h-11"
          onClick={() => fitBounds(focusBounds, focusZoom)}>
          <Maximize size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Fit route"} fallback={"Fit route"} /></button>
      )}
      {!hasRoute && hasRecommendations && (
        <button type="button" className="app-button bg-surface min-h-11"
          onClick={() => fitBounds(focusBounds, focusZoom)}>
          <Maximize size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Fit recommendations"} fallback={"Fit recommendations"} /></button>
      )}
      <button type="button" className="app-icon-button bg-surface min-h-11 min-w-11"
        aria-label={greenChargeT("Fit all map results")} title={greenChargeT("Fit all results")}
        onClick={() => fitBounds(allBounds, 15)}>
        <Maximize size={20} aria-hidden="true" />
      </button>
      {userLocation && (
        <button type="button" className="app-icon-button bg-surface min-h-11 min-w-11"
          aria-label={greenChargeT("Centre map on your location")} title={greenChargeT("Your location")}
          onClick={() => {
            map.stop();
            map.setView([userLocation.latitude, userLocation.longitude], 13,
              { animate: !reducedMotion });
          }}>
          <LocateFixed size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

// ============================================
// MAXIMUM CHARGING POWER
// ============================================

function getMaximumPower(
  charger: ChargerSearchItem,
): number | null {
  const powers = charger.connectors
    .map((connector) => connector.powerKw)
    .filter(
      (power): power is number =>
        power !== null &&
        Number.isFinite(power) &&
        power > 0,
    );

  return powers.length > 0
    ? Math.max(...powers)
    : null;
}

// ============================================
// MARKER APPEARANCE
// ============================================

function getMarkerAppearance(
  category: ChargerAccessCategory,
  colour: string,
  selected: boolean,
  highContrast: boolean,
): {
  radius: number;
  pathOptions: L.PathOptions;
} {
  const baseRadius =
    category === 'membership'
      ? 6
      : category === 'prior_notice'
        ? 7
        : 5;

  return {
    radius:
      selected
        ? 11
        : highContrast
          ? baseRadius + 2
          : baseRadius,

    pathOptions: {
      color:
        selected || highContrast
          ? '#111827'
          : '#ffffff',

      weight:
        selected
          ? 3
          : highContrast
            ? 2
            : category === 'membership'
              ? 2
              : 1,

      fillColor: colour,

      fillOpacity:
        category === 'restricted'
          ? 0.55
          : 0.95,

      opacity: 1,

      dashArray:
        category === 'restricted'
          ? '3 2'
          : category === 'unknown'
            ? '1 3'
            : category === 'prior_notice'
              ? '4 2'
              : undefined,
    },
  };
}

// ============================================
// MAP COMPONENT
// ============================================

export default function ChargerMap({
  chargers,
  selectedChargerId = null,
  focusChargers = EMPTY_FOCUS_CHARGERS,
  userLocation = null,
  routeCoordinates = EMPTY_ROUTE,
  onSelectCharger,
  onViewportChange,
  onExpand,
  initialViewport = null,
  isLoading = false,
  height = '600px',
  autoFit = true,
  fitKey,
}: ChargerMapProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    resolvedDistanceUnit,
    reducedMotion,
  } = useSettings();

  const language = settings.language;

  const palette = useAccessPalette();

  const validChargers = useMemo(
    () =>
      chargers.filter((charger) =>
        isValidPosition(
          charger.latitude,
          charger.longitude,
        ),
      ),

    [chargers],
  );

  const validFocusChargers = useMemo(
    () => focusChargers.filter((charger) =>
      isValidPosition(charger.latitude, charger.longitude)),
    [focusChargers],
  );

  const validUserLocation =
    userLocation &&
    isValidPosition(
      userLocation.latitude,
      userLocation.longitude,
    )
      ? userLocation
      : null;

  // OSRM returns longitude, latitude.
  // Leaflet requires latitude, longitude.

  const route = useMemo<L.LatLngTuple[]>(
    () =>
      routeCoordinates
        .filter(([longitude, latitude]) =>
          isValidPosition(
            latitude,
            longitude,
          ),
        )
        .map(([longitude, latitude]) => [
          latitude,
          longitude,
        ]),

    [routeCoordinates],
  );

  const markers = useMemo(
    () =>
      validChargers.map((charger) => ({
        charger,

        category:
          charger.access?.category ??
          'unknown',

        maximumPower:
          getMaximumPower(charger),
      })),

    [validChargers],
  );

  const automaticFitKey = useMemo(
    () =>
      JSON.stringify({
        chargers: validChargers.map(
          (charger) => [
            charger.id,
            charger.latitude,
            charger.longitude,
          ],
        ),

        userLocation: validUserLocation,

        route,
      }),

    [
      validChargers,
      validUserLocation,
      route,
    ],
  );

  // Preserve the map position when opening
  // or closing the expanded map dialog.

  const initialCentre: L.LatLngTuple =
    initialViewport
      ? [
          initialViewport.centre.latitude,
          initialViewport.centre.longitude,
        ]
      : UK_CENTRE;

  const initialZoom =
    initialViewport?.zoom ??
    DEFAULT_ZOOM;

  // ==========================================
  // MAP RENDER
  // ==========================================

  return (
    <section className="app-card overflow-hidden">

      {/* MAP HEADER */}

      <header className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <MapPin
            size={22}
            className="text-brand shrink-0"
            aria-hidden="true"
          />

          <h2 className="text-lg font-bold"><GreenChargeTranslatedText text={"Charging Station Map"} fallback={"Charging Station Map"} /></h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className="text-muted text-sm"
            role="status"
          >
            {isLoading
              ? greenChargeT("Loading charging stations...")
              : greenChargeT("{{value0}} stations on map", { value0: String(formatNumber(
                  markers.length,
                  language,
                )) })}
          </span>

          {onExpand && (
            <button
              type="button"
              className="app-button"
              onClick={onExpand}
            >
              <Expand
                size={18}
                aria-hidden="true"
              /><GreenChargeTranslatedText text={"Expand map"} fallback={"Expand map"} /></button>
          )}
        </div>
      </header>

      {/* ACCESS LEGEND */}

      <div className="flex flex-wrap gap-x-5 gap-y-3 px-4 pb-4">
        {CHARGER_ACCESS_CATEGORIES.map(
          (category) => (
            <span
              key={category}
              className="flex items-center gap-2 text-sm font-medium"
            >
              <span
                aria-hidden="true"
                className="flex items-center justify-center rounded-sm shrink-0"
                style={{
                  backgroundColor:
                    palette[category],
                  color: '#000000',
                  width: '20px',
                  height: '20px',
                }}
              >
                {CHARGER_ACCESS_SYMBOLS[
                  category
                ]}
              </span>

              {CHARGER_ACCESS_LABELS[
                category
              ]}
            </span>
          ),
        )}
      </div>

      {/* LEAFLET MAP */}

      <div
        className="relative isolate w-full"
        aria-label={greenChargeT("Interactive charging station map")}
        role="region"
        aria-busy={isLoading}
      >
        <MapContainer
          center={initialCentre}
          zoom={initialZoom}
          minZoom={4}
          maxZoom={19}
          preferCanvas
          scrollWheelZoom
          touchZoom
          doubleClickZoom
          keyboard
          dragging
          zoomAnimation={!reducedMotion}
          fadeAnimation={!reducedMotion}
          markerZoomAnimation={!reducedMotion}
          style={{
            width: '100%',
            height,
            background: '#e5e7eb',
          }}
        >
          <TileLayer
            url={TILE_URL}
            attribution={TILE_ATTRIBUTION}
            maxZoom={19}
          />

          {/* ROAD ROUTE */}

          {route.length >= 2 && (
            <Polyline
              positions={route}
              pathOptions={{
                color: '#2563eb',
                weight: 5,
                opacity: 0.9,
                interactive: false,
              }}
            />
          )}

          {/* CHARGER MARKERS */}

          {markers.map(({
            charger,
            category,
            maximumPower,
          }) => {
            const selected =
              selectedChargerId === charger.id;

            const appearance =
              getMarkerAppearance(
                category,
                palette[category],
                selected,
                settings.accessibility.highContrast,
              );

            return (
              <CircleMarker
                key={charger.id}
                center={[
                  charger.latitude,
                  charger.longitude,
                ]}
                radius={appearance.radius}
                pathOptions={
                  appearance.pathOptions
                }
              >
                <Popup>
                  <div
                    className="flex flex-col gap-2"
                    style={{
                      minWidth: '180px',
                      maxWidth: '240px',
                    }}
                  >
                    <strong className="text-base">
                      {charger.name}
                    </strong>

                    <span>
                      {charger.operator ??
                        greenChargeT("Unknown operator")}
                    </span>

                    <span className="wrap-break-word">
                      {[
                        charger.address,
                        charger.city,
                        charger.postcode,
                      ].filter(Boolean).join(', ') ||
                        greenChargeT("Address unavailable")}
                    </span>

                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        style={{
                          color: palette[category],
                        }}
                      >
                        {CHARGER_ACCESS_SYMBOLS[
                          category
                        ]}
                      </span>

                      {CHARGER_ACCESS_LABELS[
                        category
                      ]}
                    </span>

                    <span className="flex items-center gap-2 font-semibold">
                      <Zap
                        size={16}
                        aria-hidden="true"
                      />

                      {maximumPower === null
                        ? greenChargeT("Power unknown")
                        : formatPower(
                            maximumPower,
                            language,
                          )}
                    </span>

                    {charger.distanceKm !== null &&
                      Number.isFinite(
                        charger.distanceKm,
                      ) && (
                        <span>
                          {formatDistance(
                            charger.distanceKm,
                            resolvedDistanceUnit,
                            language,
                          )}

                          {<GreenChargeTranslatedText text={"straight-line distance"} fallback={" straight-line distance"} />}
                        </span>
                      )}

                    {onSelectCharger && (
                      <button
                        type="button"
                        className="app-button app-button-primary w-full mt-2"
                        onClick={() =>
                          onSelectCharger(charger)
                        }
                      ><GreenChargeTranslatedText text={"View details"} fallback={"View details"} /></button>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {/* USER LOCATION */}

          {validUserLocation && (
            <CircleMarker
              center={[
                validUserLocation.latitude,
                validUserLocation.longitude,
              ]}
              radius={10}
              pathOptions={{
                color: '#ffffff',
                weight: 3,
                fillColor: '#2563eb',
                fillOpacity: 1,
              }}
            >
              <Popup><GreenChargeTranslatedText text={"Your location"} fallback={"Your location"} /></Popup>
            </CircleMarker>
          )}

          {/* VIEWPORT SYNCHRONISATION */}

          <ViewportTracker
            onChange={onViewportChange}
          />

          {/* MAP CONTROLS */}

          <MapControls
            chargers={validChargers}
            focusChargers={validFocusChargers}
            userLocation={validUserLocation}
            route={route}
            reducedMotion={reducedMotion}
            autoFit={autoFit}
            fitKey={
              fitKey ??
              automaticFitKey
            }
            isLoading={isLoading}
            preserveInitialViewport={
              initialViewport !== null
            }
          />
        </MapContainer>
      </div>

      {/* MAP INFORMATION */}

      <footer className="p-4 text-sm text-muted">
        <p><GreenChargeTranslatedText text={"Use your mouse wheel, touch gestures or map controls to zoom."} fallback={"Use your mouse wheel, touch gestures or map controls to zoom."} /></p>

        <p className="mt-2"><GreenChargeTranslatedText text={"Select a charging station to view its details. Use the list view for keyboard-accessible station browsing."} fallback={"Select a charging station to view its details. Use the list view for keyboard-accessible station browsing."} /></p>

        <p className="mt-2"><GreenChargeTranslatedText text={"Marker colours represent access categories, not live charger availability."} fallback={"Marker colours represent access categories, not live charger availability."} /></p>
      </footer>
    </section>
  );
}
