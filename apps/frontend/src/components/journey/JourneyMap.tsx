import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import {
  AlertTriangle,
  BatteryCharging,
  Flag,
  Info,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Route,
  X,
  Zap,
} from 'lucide-react';

import L from 'leaflet';

import type {
  LatLngTuple,
} from 'leaflet';

import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';

import 'leaflet/dist/leaflet.css';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  formatDateTime,
  formatDistance,
  formatPercentage,
  formatPower,
  formatTravelDuration,
} from '../../utils/formatters';

import type {
  JourneyChargerCandidate,
  JourneyChargingStop,
  JourneyCoordinates,
  JourneyPlanResponse,
  JourneyRouteCoordinate,
} from '../../types/journey.types';

// ============================================
// PUBLIC PROPS
// ============================================

export interface JourneyMapProps {
  plan: JourneyPlanResponse;
  isStale?: boolean;
  compact?: boolean;
  selectedChargerId?: string | null;

  onSelectCharger?: (
    chargerId: string,
  ) => void;

  onViewChargerDetails?: (
    chargerId: string,
  ) => void;
}

// ============================================
// MAP CONFIGURATION
// ============================================

const UK_CENTRE: LatLngTuple = [
  54.5,
  -3.5,
];

const DEFAULT_ZOOM = 6;

const MAXIMUM_FIT_ZOOM = 15;

const MAP_TILE_URL =
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

const MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type RouteView =
  | 'planned'
  | 'original'
  | 'both';

const ROUTE_VIEW_OPTIONS: {
  value: RouteView;
  label: string;
}[] = [
  {
    value: 'planned',
    label: 'Planned route',
  },
  {
    value: 'original',
    label: 'Original route',
  },
  {
    value: 'both',
    label: 'Compare routes',
  },
];

// ============================================
// MAP COLOURS
// ============================================

interface MapPalette {
  planned: string;
  original: string;
  charging: string;
  waypoint: string;
  candidate: string;
  selected: string;
  surface: string;
  content: string;
}

const DEFAULT_PALETTE: MapPalette = {
  planned: '#15803d',
  original: '#64748b',
  charging: '#15803d',
  waypoint: '#2563eb',
  candidate: '#64748b',
  selected: '#d97706',
  surface: '#ffffff',
  content: '#172033',
};

function readMapPalette(): MapPalette {
  const styles = getComputedStyle(
    document.documentElement,
  );

  const getColour = (
    property: string,
    fallback: string,
  ): string => {
    const value = styles
      .getPropertyValue(property)
      .trim();

    return value || fallback;
  };

  return {
    planned: getColour(
      '--color-primary',
      DEFAULT_PALETTE.planned,
    ),

    original: getColour(
      '--color-muted',
      DEFAULT_PALETTE.original,
    ),

    charging: getColour(
      '--color-primary',
      DEFAULT_PALETTE.charging,
    ),

    waypoint: getColour(
      '--color-info',
      DEFAULT_PALETTE.waypoint,
    ),

    candidate: getColour(
      '--color-muted',
      DEFAULT_PALETTE.candidate,
    ),

    selected: getColour(
      '--color-warning',
      DEFAULT_PALETTE.selected,
    ),

    surface: getColour(
      '--color-surface',
      DEFAULT_PALETTE.surface,
    ),

    content: getColour(
      '--color-content',
      DEFAULT_PALETTE.content,
    ),
  };
}

function useMapPalette(): MapPalette {
  const [palette, setPalette] =
    useState<MapPalette>(
      readMapPalette,
    );

  useEffect(() => {
    const observer = new MutationObserver(
      () => {
        setPalette(readMapPalette());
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
          'style',
          'class',
        ],
      },
    );

    return () => {
      observer.disconnect();
    };
  }, []);

  return palette;
}

// ============================================
// COORDINATE CONVERSION
// ============================================

function isValidPosition(
  position: JourneyCoordinates,
): boolean {
  return (
    Number.isFinite(position.latitude) &&
    Number.isFinite(position.longitude) &&
    position.latitude >= -90 &&
    position.latitude <= 90 &&
    position.longitude >= -180 &&
    position.longitude <= 180
  );
}

function toMapPosition(
  position: JourneyCoordinates,
): LatLngTuple {
  return [
    position.latitude,
    position.longitude,
  ];
}

function toRoutePositions(
  coordinates:
    readonly JourneyRouteCoordinate[],
): LatLngTuple[] {
  return coordinates
    .filter(
      ([longitude, latitude]) =>
        isValidPosition({
          latitude,
          longitude,
        }),
    )
    .map(
      ([longitude, latitude]):
        LatLngTuple => [
          latitude,
          longitude,
        ],
    );
}

// ============================================
// CUSTOM MAP MARKERS
// ============================================

type MarkerShape =
  | 'circle'
  | 'square'
  | 'diamond';

function createMapMarker(
  label: string,
  colour: string,
  palette: MapPalette,
  shape: MarkerShape,
  selected = false,
): L.DivIcon {
  const safeLabel = label.replace(
    /[^A-Z0-9]/g,
    '',
  );

  const borderColour =
    selected
      ? palette.selected
      : palette.surface;

  const borderRadius =
    shape === 'circle'
      ? '50%'
      : shape === 'diamond'
        ? '5px'
        : '8px';

  const rotation =
    shape === 'diamond'
      ? 'rotate(45deg)'
      : 'none';

  const labelRotation =
    shape === 'diamond'
      ? 'rotate(-45deg)'
      : 'none';

  const size = selected ? 38 : 32;

  return L.divIcon({
    className: 'journey-map-marker',

    iconSize: [size, size],

    iconAnchor: [
      size / 2,
      size / 2,
    ],

    popupAnchor: [
      0,
      -(size / 2),
    ],

    html: `
      <div style="
        width:${size}px;
        height:${size}px;
        display:flex;
        align-items:center;
        justify-content:center;
        box-sizing:border-box;
        background:${colour};
        color:#ffffff;
        border:3px solid ${borderColour};
        border-radius:${borderRadius};
        transform:${rotation};
        box-shadow:0 2px 6px rgba(0,0,0,.35);
        font-size:14px;
        font-weight:700;
        line-height:1;
      ">
        <span style="
          display:block;
          transform:${labelRotation};
        ">${safeLabel}</span>
      </div>
    `,
  });
}

// ============================================
// MAP VIEWPORT CONTROLLER
// ============================================

interface MapViewportControllerProps {
  positions: readonly LatLngTuple[];
  fitKey: string;
  selectedPosition: LatLngTuple | null;
  selectionKey: string | null;
  reducedMotion: boolean;
}

function MapViewportController({
  positions,
  fitKey,
  selectedPosition,
  selectionKey,
  reducedMotion,
}: MapViewportControllerProps) {
  const map = useMap();

  const lastFitKey =
    useRef<string | null>(null);

  const lastSelectionKey =
    useRef<string | null>(null);

  useEffect(() => {
    if (
      lastFitKey.current === fitKey ||
      positions.length === 0
    ) {
      return;
    }

    lastFitKey.current = fitKey;

    const bounds = L.latLngBounds([
      ...positions,
    ]);

    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [35, 35],

        maxZoom: MAXIMUM_FIT_ZOOM,

        animate: !reducedMotion,
      });
    }
  }, [
    map,
    positions,
    fitKey,
    reducedMotion,
  ]);

  useEffect(() => {
    if (!selectionKey) {
      lastSelectionKey.current = null;

      return;
    }

    if (
      !selectedPosition ||
      lastSelectionKey.current === selectionKey
    ) {
      return;
    }

    lastSelectionKey.current = selectionKey;

    map.setView(
      selectedPosition,

      Math.max(
        map.getZoom(),
        13,
      ),

      {
        animate: !reducedMotion,
      },
    );
  }, [
    map,
    selectedPosition,
    selectionKey,
    reducedMotion,
  ]);

  useEffect(() => {
    const container =
      map.getContainer();

    const observer =
      new ResizeObserver(() => {
        map.invalidateSize({
          animate: false,
          pan: false,
        });
      });

    observer.observe(container);

    const frame =
      requestAnimationFrame(() => {
        map.invalidateSize({
          animate: false,
        });
      });

    return () => {
      observer.disconnect();

      cancelAnimationFrame(frame);
    };
  }, [map]);

  return null;
}

// ============================================
// CHARGING STATION POPUP
// ============================================

interface ChargerPopupProps {
  charger: JourneyChargerCandidate;
  stop?: JourneyChargingStop;
  stopNumber?: number;

  onViewDetails?: (
    chargerId: string,
  ) => void;
}

function ChargerPopup({
  charger,
  stop,
  stopNumber,
  onViewDetails,
}: ChargerPopupProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const language = settings.language;

  return (
    <div className="min-w-0 space-y-2">
      {stopNumber !== undefined && (
        <span className="text-xs font-semibold"><GreenChargeTranslatedText text={"Charging stop"} fallback={"Charging stop "} />{stopNumber}
        </span>
      )}

      <strong className="block wrap-break-word">
        {charger.chargerName}
      </strong>

      <div className="text-xs">
        {charger.operator ??
          greenChargeT("Unknown operator")}
      </div>

      <div className="text-xs"><GreenChargeTranslatedText text={"Compatible charging power:"} fallback={"Compatible charging power:"} />{' '}
        {
          formatPower(
            charger.maximumCompatiblePowerKw,
            language,
          )
        }
      </div>

      {stop ? (
        <>
          <div className="text-xs"><GreenChargeTranslatedText text={"Estimated arrival:"} fallback={"Estimated arrival:"} />{' '}
            {
              formatDateTime(
                stop.arrivalAt,
                language,
              )
            }
          </div>

          <div className="text-xs"><GreenChargeTranslatedText text={"Charging duration:"} fallback={"Charging duration:"} />{' '}
            {
              formatTravelDuration(
                stop.charging
                  .estimatedChargingMinutes,

                language,
              )
            }
          </div>

          <div className="text-xs"><GreenChargeTranslatedText text={"Battery:"} fallback={"Battery:"} />{' '}
            {
              formatPercentage(
                stop.batteryOnArrival
                  .socPercentage,

                language,
                1,
              )
            }

            {' → '}

            {
              formatPercentage(
                stop.batteryOnDeparture
                  .socPercentage,

                language,
                1,
              )
            }
          </div>

          {stop.energyForecast
            .averageCleanEnergyPercentage !== null && (
              <div className="text-xs"><GreenChargeTranslatedText text={"Forecast clean energy:"} fallback={"Forecast clean energy:"} />{' '}
                {
                  formatPercentage(
                    stop.energyForecast
                      .averageCleanEnergyPercentage,

                    language,
                    1,
                  )
                }
              </div>
            )}
        </>
      ) : (
        <>
          <div className="text-xs"><GreenChargeTranslatedText text={"Alternative candidate — not included in the planned journey."} fallback={"Alternative candidate — not included in the planned journey."} /></div>

          <div className="text-xs"><GreenChargeTranslatedText text={"Geographic distance from original route:"} fallback={"Geographic distance from original route:"} />{' '}
            {
              formatDistance(
                charger.distanceFromRouteKm,

                resolvedDistanceUnit,

                language,
              )
            }
          </div>
        </>
      )}

      {charger.requiresAccessConfirmation && (
        <div className="text-xs font-semibold"><GreenChargeTranslatedText text={"Access confirmation required."} fallback={"Access confirmation required."} /></div>
      )}

      {onViewDetails && (
        <button
          type="button"
          className="app-button min-h-11 w-full justify-center"
          onClick={() =>
            onViewDetails(
              charger.chargerId,
            )
          }
        ><GreenChargeTranslatedText text={"Station details"} fallback={"Station details"} /></button>
      )}

      <div className="text-xs"><GreenChargeTranslatedText text={"Live station availability is not verified."} fallback={"Live station availability is not verified."} /></div>
    </div>
  );
}

// ============================================
// LEAFLET MAP CONTENT
// ============================================

interface JourneyMapContentProps {
  plan: JourneyPlanResponse;
  routeView: RouteView;
  showCandidates: boolean;
  selectedChargerId: string | null;
  fitRevision: number;
  expanded: boolean;

  onSelectCharger?: (
    chargerId: string,
  ) => void;

  onViewChargerDetails?: (
    chargerId: string,
  ) => void;
}

function JourneyMapContent({
  plan,
  routeView,
  showCandidates,
  selectedChargerId,
  fitRevision,
  expanded,
  onSelectCharger,
  onViewChargerDetails,
}: JourneyMapContentProps) {
  const greenChargeT = useGreenChargeTranslation();

  const {
    reducedMotion,
  } = useSettings();

  const palette = useMapPalette();

  const originalPositions =
    toRoutePositions(
      plan.originalRoute
        .geometry.coordinates,
    );

  const plannedPositions =
    plan.plannedRoute
      ? toRoutePositions(
          plan.plannedRoute
            .geometry.coordinates,
        )
      : [];

  const showOriginal =
    routeView === 'original' ||
    routeView === 'both' ||
    plannedPositions.length === 0;

  const showPlanned =
    plannedPositions.length >= 2 &&
    (
      routeView === 'planned' ||
      routeView === 'both'
    );

  const selectedStopIds = new Set(
    plan.chargingStops.map(
      (stop) => stop.charger.chargerId,
    ),
  );

  const candidates =
    plan.candidates.filter(
      (candidate) =>
        !selectedStopIds.has(
          candidate.chargerId,
        ) &&
        isValidPosition(candidate),
    );

  const selectedCharger =
    plan.chargingStops.find(
      (stop) =>
        stop.charger.chargerId ===
        selectedChargerId,
    )?.charger ??
    candidates.find(
      (candidate) =>
        candidate.chargerId ===
        selectedChargerId,
    ) ??
    null;

  const selectedPosition =
    selectedCharger &&
    isValidPosition(selectedCharger)
      ? toMapPosition(selectedCharger)
      : null;

  const fitPositions: LatLngTuple[] = [
    ...(showOriginal
      ? originalPositions
      : []),

    ...(showPlanned
      ? plannedPositions
      : []),

    ...[
      plan.origin,
      plan.destination,
      ...plan.waypoints,
    ]
      .filter(isValidPosition)
      .map(toMapPosition),

    ...plan.chargingStops
      .map((stop) => stop.charger)
      .filter(isValidPosition)
      .map(toMapPosition),
  ];

  const fitKey = [
    plan.calculatedAt,
    routeView,
    fitRevision,
    expanded ? 'expanded' : 'inline',
  ].join(':');

  return (
    <MapContainer
      center={UK_CENTRE}
      zoom={DEFAULT_ZOOM}
      scrollWheelZoom={true}
      doubleClickZoom={true}
      touchZoom={true}
      dragging={true}
      keyboard={true}
      zoomControl={true}
      preferCanvas={true}
      className="w-full rounded-xl"
      style={{
        height: expanded
          ? 'clamp(15rem, 65dvh, 60rem)'
          : 'clamp(20rem, 55dvh, 38rem)',

        background:
          'var(--color-surface-secondary)',
      }}
    >
      <TileLayer
        url={MAP_TILE_URL}
        attribution={MAP_ATTRIBUTION}
        maxZoom={19}
      />

      <MapViewportController
        positions={fitPositions}
        fitKey={fitKey}
        selectedPosition={selectedPosition}
        selectionKey={selectedChargerId}
        reducedMotion={reducedMotion}
      />

      {/* ORIGINAL ROAD ROUTE */}

      {showOriginal &&
        originalPositions.length >= 2 && (
          <Polyline
            positions={originalPositions}
            pathOptions={{
              color: palette.original,
              weight: 5,
              opacity: 0.85,
              dashArray: '10 8',
            }}
          />
        )}

      {/* PLANNED ROAD ROUTE */}

      {showPlanned && (
        <>
          <Polyline
            positions={plannedPositions}
            pathOptions={{
              color: palette.surface,
              weight: 9,
              opacity: 0.8,
            }}
          />

          <Polyline
            positions={plannedPositions}
            pathOptions={{
              color: palette.planned,
              weight: 5,
              opacity: 1,
            }}
          />
        </>
      )}

      {/* ALTERNATIVE CHARGERS */}

      {candidates
        .filter(
          (candidate) =>
            showCandidates ||
            candidate.chargerId ===
              selectedChargerId,
        )
        .map((candidate) => (
          <CircleMarker
            key={candidate.chargerId}
            center={
              toMapPosition(candidate)
            }
            radius={
              selectedChargerId ===
                candidate.chargerId
                ? 9
                : 6
            }
            pathOptions={{
              color:
                selectedChargerId ===
                  candidate.chargerId
                  ? palette.selected
                  : palette.candidate,

              weight: 2,

              fillColor: palette.surface,

              fillOpacity: 0.9,
            }}
            eventHandlers={{
              click: () =>
                onSelectCharger?.(
                  candidate.chargerId,
                ),
            }}
          >
            <Popup>
              <ChargerPopup
                charger={candidate}
                onViewDetails={
                  onViewChargerDetails
                }
              />
            </Popup>
          </CircleMarker>
        ))}

      {/* ORIGIN MARKER */}

      {isValidPosition(plan.origin) && (
        <Marker
          position={
            toMapPosition(plan.origin)
          }
          icon={
            createMapMarker(
              'A',
              palette.planned,
              palette,
              'square',
            )
          }
          title={
            greenChargeT("Starting point: {{value0}}", { value0: String(plan.origin.displayName) })
          }
        >
          <Popup>
            <strong><GreenChargeTranslatedText text={"Starting point"} fallback={"Starting point"} /></strong>

            <div className="wrap-break-word">
              {plan.origin.displayName}
            </div>
          </Popup>
        </Marker>
      )}

      {/* WAYPOINT MARKERS */}

      {plan.waypoints.map(
        (waypoint, index) =>
          isValidPosition(waypoint) && (
            <Marker
              key={waypoint.id}
              position={
                toMapPosition(waypoint)
              }
              icon={
                createMapMarker(
                  `W${index + 1}`,
                  palette.waypoint,
                  palette,
                  'diamond',
                )
              }
              title={
                greenChargeT("Intermediate stop {{value0}}: {{value1}}", { value0: String(index + 1), value1: String(waypoint.displayName) })
              }
            >
              <Popup>
                <strong><GreenChargeTranslatedText text={"Intermediate stop"} fallback={"Intermediate stop "} />{index + 1}
                </strong>

                <div className="wrap-break-word">
                  {waypoint.displayName}
                </div>

                <div><GreenChargeTranslatedText text={"Planned stop:"} fallback={"Planned stop:"} />{' '}
                  {
                    waypoint
                      .stopDurationMinutes ?? 0
                  }
                  {greenChargeT("min")}
                </div>
              </Popup>
            </Marker>
          ),
      )}

      {/* CHARGING STOP MARKERS */}

      {plan.chargingStops.map(
        (stop, index) =>
          isValidPosition(stop.charger) && (
            <Marker
              key={
                `${stop.charger.chargerId}-${stop.index}`
              }
              position={
                toMapPosition(stop.charger)
              }
              icon={
                createMapMarker(
                  String(index + 1),
                  palette.charging,
                  palette,
                  'circle',

                  selectedChargerId ===
                    stop.charger.chargerId,
                )
              }
              title={
                greenChargeT("Charging stop {{value0}}: {{value1}}", { value0: String(index + 1), value1: String(stop.charger.chargerName) })
              }
              zIndexOffset={500}
              eventHandlers={{
                click: () =>
                  onSelectCharger?.(
                    stop.charger.chargerId,
                  ),
              }}
            >
              <Popup>
                <ChargerPopup
                  charger={stop.charger}
                  stop={stop}
                  stopNumber={index + 1}
                  onViewDetails={
                    onViewChargerDetails
                  }
                />
              </Popup>
            </Marker>
          ),
      )}

      {/* DESTINATION MARKER */}

      {isValidPosition(plan.destination) && (
        <Marker
          position={
            toMapPosition(
              plan.destination,
            )
          }
          icon={
            createMapMarker(
              'B',
              palette.planned,
              palette,
              'square',
            )
          }
          title={
            greenChargeT("Destination: {{value0}}", { value0: String(plan.destination.displayName) })
          }
        >
          <Popup>
            <strong><GreenChargeTranslatedText text={"Destination"} fallback={"Destination"} /></strong>

            <div className="wrap-break-word">
              {plan.destination.displayName}
            </div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function JourneyMap({
  plan,
  isStale = false,
  compact = false,
  selectedChargerId = null,
  onSelectCharger,
  onViewChargerDetails,
}: JourneyMapProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();

  const dialogHeadingId = useId();

  const {
    settings,
    resolvedDistanceUnit,
  } = useSettings();

  const palette = useMapPalette();

  const language = settings.language;

  const [routeView, setRouteView] =
    useState<RouteView>('planned');

  const [
    showCandidates,
    setShowCandidates,
  ] = useState(false);

  const [
    fitRevision,
    setFitRevision,
  ] = useState(0);

  const [
    expanded,
    setExpanded,
  ] = useState(false);

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const expandButtonRef =
    useRef<HTMLButtonElement>(null);

  const hasPlannedRoute =
    plan.plannedRoute !== null;

  const effectiveRouteView =
    hasPlannedRoute
      ? routeView
      : 'original';

  const preferSeparateMap =
    settings.accessibility.fontScale >= 150 ||
    settings.accessibility.simplifiedInterface;

  const journeyFeasible =
    plan.status !== 'infeasible' &&
    plan.summary.destinationReachable &&
    plan.summary.reserveMaintained &&
    hasPlannedRoute;

  // ==========================================
  // FULLSCREEN DIALOG
  // ==========================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (expanded && !dialog.open) {
      dialog.showModal();
    }

    if (!expanded && dialog.open) {
      dialog.close();
    }
  }, [expanded]);

  const closeExpandedMap = (): void => {
    setExpanded(false);

    requestAnimationFrame(() => {
      expandButtonRef.current?.focus();
    });
  };

  const fitJourney = (): void => {
    setFitRevision(
      (previous) => previous + 1,
    );
  };

  // ==========================================
  // MAP CONTROLS
  // ==========================================

  const renderControls = () => (
    <div className="min-w-0 space-y-3">
      <div
        role="group"
        aria-label={greenChargeT("Journey route view")}
        className="flex flex-wrap gap-2"
      >
        {ROUTE_VIEW_OPTIONS.map(
          (option) => (
            <button
              key={option.value}
              type="button"
              className={[
                'app-button min-h-11',

                effectiveRouteView ===
                  option.value
                  ? 'border-primary bg-primary/10 text-brand'
                  : '',
              ].join(' ')}
              aria-pressed={
                effectiveRouteView ===
                option.value
              }
              disabled={
                !hasPlannedRoute &&
                option.value !== 'original'
              }
              onClick={() =>
                setRouteView(option.value)
              }
            >
              {greenChargeT(option.label)}
            </button>
          ),
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-primary"
            checked={showCandidates}
            onChange={(event) =>
              setShowCandidates(
                event.currentTarget.checked,
              )
            }
          /><GreenChargeTranslatedText text={"Show alternative charging stations"} fallback={"Show alternative charging stations"} /></label>

        <button
          type="button"
          className="app-button min-h-11"
          onClick={fitJourney}
        >
          <Route
            size={17}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Fit journey"} fallback={"Fit journey"} /></button>
      </div>
    </div>
  );

  const renderLegend = () => (
    <div className="flex flex-wrap gap-x-5 gap-y-3 text-xs">
      {hasPlannedRoute && (
        <span className="inline-flex items-center gap-2">
          <span
            className="h-1 w-7 rounded-full"
            style={{
              backgroundColor:
                palette.planned,
            }}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Planned road route"} fallback={"Planned road route"} /></span>
      )}

      <span className="inline-flex items-center gap-2">
        <span
          className="h-2 w-7 border-t-2 border-dashed"
          style={{
            borderColor:
              palette.original,
          }}
          aria-hidden="true"
        /><GreenChargeTranslatedText text={"Original road route"} fallback={"Original road route"} /></span>

      <span className="inline-flex items-center gap-2">
        <span
          className="flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold text-white"
          style={{
            backgroundColor:
              palette.charging,
          }}
          aria-hidden="true"
        >
          1
        </span><GreenChargeTranslatedText text={"Planned charging stop"} fallback={"Planned charging stop"} /></span>

      <span className="inline-flex items-center gap-2">
        <span
          className="flex h-5 w-5 items-center justify-center rounded-sm text-xs font-bold text-white"
          style={{
            backgroundColor:
              palette.planned,
          }}
          aria-hidden="true"
        >
          A
        </span><GreenChargeTranslatedText text={"Starting point / destination"} fallback={"Starting point / destination"} /></span>

      <span className="inline-flex items-center gap-2">
        <span
          className="h-3 w-3 rotate-45 rounded-sm"
          style={{
            backgroundColor:
              palette.waypoint,
          }}
          aria-hidden="true"
        /><GreenChargeTranslatedText text={"Intermediate stop"} fallback={"Intermediate stop"} /></span>

      {showCandidates && (
        <span className="inline-flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full border-2"
            style={{
              borderColor:
                palette.candidate,
            }}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Alternative charger"} fallback={"Alternative charger"} /></span>
      )}
    </div>
  );

  // ==========================================
  // COMPONENT RENDER
  // ==========================================

  return (
    <section
      className="app-card min-w-0 space-y-5"
      aria-labelledby={headingId}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-brand">
            <MapIcon
              size={24}
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-lg font-semibold"
            ><GreenChargeTranslatedText text={"Journey map"} fallback={"Journey map"} /></h2>

            <p className="mt-1 text-sm text-muted"><GreenChargeTranslatedText text={"Road routes, planned charging stops and compatible alternative stations."} fallback={"Road routes, planned charging stops and compatible alternative stations."} /></p>
          </div>
        </div>

        <button
          ref={expandButtonRef}
          type="button"
          className="app-button min-h-11"
          onClick={() =>
            setExpanded(true)
          }
        >
          <Maximize2
            size={17}
            aria-hidden="true"
          />

          {preferSeparateMap
            ? greenChargeT("Open map")
            : greenChargeT("Expand map")}
        </button>
      </div>

      {isStale && (
        <div
          role="status"
          className="status-message status-warning"
        >
          <AlertTriangle
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"This map belongs to the previous journey configuration."} fallback={"This map belongs to the previous journey configuration."} /></p>
        </div>
      )}

      {!journeyFeasible && (
        <div className="status-message status-warning">
          <AlertTriangle
            size={18}
            className="shrink-0"
            aria-hidden="true"
          />

          <p className="text-sm"><GreenChargeTranslatedText text={"The original road route may be available, but a complete feasible EV journey has not been verified."} fallback={"The original road route may be available, but a complete feasible EV journey has not been verified."} /></p>
        </div>
      )}

      {/* INLINE MAP */}

      {!preferSeparateMap && !expanded && (
        <>
          {renderControls()}

          <div className="relative z-0 min-w-0 overflow-hidden rounded-xl border border-line">
            <JourneyMapContent
              plan={plan}
              routeView={effectiveRouteView}
              showCandidates={showCandidates}
              selectedChargerId={
                selectedChargerId
              }
              fitRevision={fitRevision}
              expanded={false}
              onSelectCharger={
                onSelectCharger
              }
              onViewChargerDetails={
                onViewChargerDetails
              }
            />
          </div>

          {renderLegend()}
        </>
      )}

      {preferSeparateMap && (
        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <p className="text-sm font-semibold"><GreenChargeTranslatedText text={"Separate map view enabled"} fallback={"Separate map view enabled"} /></p>

          <p className="mt-2 text-sm text-muted"><GreenChargeTranslatedText text={"Your accessibility settings use a separate interactive map. Open the map to view routes, zoom and inspect charging stations."} fallback={"Your accessibility settings use a separate interactive map. Open the map to view routes, zoom and inspect charging stations."} /></p>
        </div>
      )}

      {/* ROUTE COMPARISON */}

      <div
        className={
          compact || preferSeparateMap
            ? 'grid grid-cols-1 gap-3'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
        }
      >
        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Original road route"} fallback={"Original road route"} /></p>

          <p className="mt-2 text-xl font-bold tabular-nums">
            {
              formatDistance(
                plan.originalRoute.distanceKm,

                resolvedDistanceUnit,

                language,
              )
            }
          </p>

          <p className="mt-1 text-xs text-muted">
            {
              formatTravelDuration(
                plan.originalRoute.durationMinutes,

                language,
              )
            }
            {<GreenChargeTranslatedText text={"driving time"} fallback={" driving time"} />}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-secondary p-4">
          <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Planned route with charging stops"} fallback={"Planned route with charging stops"} /></p>

          <p className="mt-2 text-xl font-bold tabular-nums">
            {plan.plannedRoute
              ? formatDistance(
                  plan.plannedRoute.distanceKm,

                  resolvedDistanceUnit,

                  language,
                )
              : greenChargeT("Unavailable")}
          </p>

          <p className="mt-1 text-xs text-muted">
            {plan.plannedRoute
              ? greenChargeT("{{value0}} driving time", { value0: String(formatTravelDuration(
                    plan.plannedRoute
                      .durationMinutes,

                    language,
                  )) })
              : greenChargeT("No verified charging route")}
          </p>
        </div>
      </div>

      {/* ACCESSIBLE LOCATION LIST */}

      <div className="min-w-0 space-y-3">
        <h3 className="font-semibold"><GreenChargeTranslatedText text={"Journey map locations"} fallback={"Journey map locations"} /></h3>

        <div className="flex min-w-0 items-start gap-3 rounded-lg border border-line p-3">
          <MapPin
            size={20}
            className="shrink-0 text-brand"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Starting point"} fallback={"Starting point"} /></p>

            <p className="wrap-break-word text-sm font-semibold">
              {plan.origin.displayName}
            </p>
          </div>
        </div>

        {plan.waypoints.map(
          (waypoint, index) => (
            <div
              key={waypoint.id}
              className="flex min-w-0 items-start gap-3 rounded-lg border border-line p-3"
            >
              <MapPin
                size={20}
                className="shrink-0 text-info"
                aria-hidden="true"
              />

              <div className="min-w-0">
                <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Intermediate stop"} fallback={"Intermediate stop "} />{index + 1}
                </p>

                <p className="wrap-break-word text-sm font-semibold">
                  {waypoint.displayName}
                </p>
              </div>
            </div>
          ),
        )}

        {plan.chargingStops.map(
          (stop, index) => (
            <div
              key={
                `${stop.charger.chargerId}-${stop.index}`
              }
              className="min-w-0 space-y-3 rounded-lg border border-line p-3"
            >
              <div className="flex min-w-0 items-start gap-3">
                <BatteryCharging
                  size={20}
                  className="shrink-0 text-brand"
                  aria-hidden="true"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Charging stop"} fallback={"Charging stop "} />{index + 1}
                  </p>

                  <p className="wrap-break-word text-sm font-semibold">
                    {stop.charger.chargerName}
                  </p>

                  <p className="mt-1 text-xs text-muted">
                    {stop.charger.operator ??
                      greenChargeT("Unknown operator")}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="app-button min-h-11"
                  onClick={() => {
                    onSelectCharger?.(
                      stop.charger.chargerId,
                    );

                    if (preferSeparateMap) {
                      setExpanded(true);
                    }
                  }}
                  disabled={
                    !onSelectCharger
                  }
                >
                  <MapPin
                    size={16}
                    aria-hidden="true"
                  /><GreenChargeTranslatedText text={"Locate on map"} fallback={"Locate on map"} /></button>

                {onViewChargerDetails && (
                  <button
                    type="button"
                    className="app-button min-h-11"
                    onClick={() =>
                      onViewChargerDetails(
                        stop.charger.chargerId,
                      )
                    }
                  ><GreenChargeTranslatedText text={"Station details"} fallback={"Station details"} /></button>
                )}
              </div>
            </div>
          ),
        )}

        <div className="flex min-w-0 items-start gap-3 rounded-lg border border-line p-3">
          <Flag
            size={20}
            className="shrink-0 text-brand"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Destination"} fallback={"Destination"} /></p>

            <p className="wrap-break-word text-sm font-semibold">
              {plan.destination.displayName}
            </p>
          </div>
        </div>

        {showCandidates && (
          <details className="rounded-lg border border-line p-3">
            <summary className="min-h-11 cursor-pointer text-sm font-semibold"><GreenChargeTranslatedText text={"Compatible alternative stations"} fallback={"Compatible alternative stations"} /></summary>

            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
              {plan.candidates
                .filter(
                  (candidate) =>
                    !plan.chargingStops.some(
                      (stop) =>
                        stop.charger.chargerId ===
                        candidate.chargerId,
                    ),
                )
                .map((candidate) => (
                  <button
                    key={candidate.chargerId}
                    type="button"
                    disabled={
                      !onSelectCharger
                    }
                    className="flex min-h-11 w-full min-w-0 items-start gap-2 rounded-lg border border-line bg-surface-secondary p-3 text-left"
                    onClick={() => {
                      onSelectCharger?.(
                        candidate.chargerId,
                      );

                      if (preferSeparateMap) {
                        setExpanded(true);
                      }
                    }}
                  >
                    <Zap
                      size={17}
                      className="shrink-0 text-muted"
                      aria-hidden="true"
                    />

                    <span className="min-w-0 flex-1">
                      <span className="block wrap-break-word text-sm font-medium">
                        {candidate.chargerName}
                      </span>

                      <span className="mt-1 block text-xs text-muted">
                        {
                          formatPower(
                            candidate.maximumCompatiblePowerKw,

                            language,
                          )
                        }
                      </span>
                    </span>
                  </button>
                ))}
            </div>
          </details>
        )}
      </div>

      {/* INFORMATION */}

      <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
        <Info
          size={17}
          className="shrink-0"
          aria-hidden="true"
        />

        <p><GreenChargeTranslatedText text={"Road geometry is supplied by OSRM. Map tiles are supplied by OpenStreetMap. Alternative stations are compatible candidates, not verified alternative journey plans. Live traffic and station occupancy are not included."} fallback={"Road geometry is supplied by OSRM. Map tiles are supplied by OpenStreetMap. Alternative stations are compatible candidates, not verified alternative journey plans. Live traffic and station occupancy are not included."} /></p>
      </div>

      {/* EXPANDED MAP DIALOG */}

      <dialog
        ref={dialogRef}
        aria-labelledby={dialogHeadingId}
        className="fixed inset-0 m-auto max-h-[95dvh] w-[96vw] max-w-6xl overflow-y-auto rounded-2xl border border-line bg-surface p-4 text-content shadow-xl backdrop:bg-black/60"
        onCancel={(event) => {
          event.preventDefault();

          closeExpandedMap();
        }}
        onClose={() =>
          setExpanded(false)
        }
      >
        {expanded && (
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id={dialogHeadingId}
                className="text-lg font-semibold"
              ><GreenChargeTranslatedText text={"Journey map"} fallback={"Journey map"} /></h2>

              <button
                type="button"
                className="app-button min-h-11"
                onClick={closeExpandedMap}
              >
                <X
                  size={19}
                  aria-hidden="true"
                /><GreenChargeTranslatedText text={"Close map"} fallback={"Close map"} /></button>
            </div>

            {renderControls()}

            <div className="relative z-0 min-w-0 overflow-hidden rounded-xl border border-line">
              <JourneyMapContent
                plan={plan}
                routeView={effectiveRouteView}
                showCandidates={showCandidates}
                selectedChargerId={
                  selectedChargerId
                }
                fitRevision={fitRevision}
                expanded={true}
                onSelectCharger={
                  onSelectCharger
                }
                onViewChargerDetails={
                  onViewChargerDetails
                    ? (chargerId) => {
                        closeExpandedMap();

                        onViewChargerDetails(
                          chargerId,
                        );
                      }
                    : undefined
                }
              />
            </div>

            {renderLegend()}
          </div>
        )}
      </dialog>
    </section>
  );
}

export default JourneyMap;
