import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  useEffect,
  useState,
} from 'react';

import {
  CircleMarker,
  MapContainer,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';

import {
  Check,
  Crosshair,
  MapPin,
  Minus,
  Plus,
} from 'lucide-react';

import {
  isValidLocationCoordinates,
} from '../../services/geocoding.api';

import type {
  GeocodingCountry,
  SelectedLocation,
} from '../../types/geocoding.types';

import 'leaflet/dist/leaflet.css';

// ============================================
// TYPES
// ============================================

interface MapCoordinates {
  latitude: number;
  longitude: number;
}

interface CountryMapConfiguration {
  centre: MapCoordinates;
  zoom: number;
}

export interface LocationPickerMapProps {
  value?: SelectedLocation | null;

  countryCode?: GeocodingCountry;

  onSelect: (
    location: SelectedLocation,
  ) => void;

  onCancel?: () => void;

  height?: string;

  disabled?: boolean;
}

interface MapInteractionProps {
  onPositionChange: (
    position: MapCoordinates,
  ) => void;

  disabled: boolean;
}

// ============================================
// COUNTRY MAP CONFIGURATION
// ============================================

const COUNTRY_MAP_CONFIGURATION:
  Record<
    GeocodingCountry,
    CountryMapConfiguration
  > = {
    GB: {
      centre: {
        latitude: 54.5,
        longitude: -2.5,
      },
      zoom: 6,
    },

    PL: {
      centre: {
        latitude: 52.1,
        longitude: 19.4,
      },
      zoom: 6,
    },

    DE: {
      centre: {
        latitude: 51.1,
        longitude: 10.4,
      },
      zoom: 6,
    },

    FR: {
      centre: {
        latitude: 46.6,
        longitude: 2.4,
      },
      zoom: 6,
    },

    NL: {
      centre: {
        latitude: 52.2,
        longitude: 5.3,
      },
      zoom: 7,
    },
  };

// ============================================
// MAP INTERACTION
// ============================================

function MapInteraction({
  onPositionChange,
  disabled,
}: MapInteractionProps) {
  useMapEvents({
    click(event) {
      if (disabled) {
        return;
      }

      const position = {
        latitude: event.latlng.lat,
        longitude: event.latlng.wrap().lng,
      };

      if (
        isValidLocationCoordinates(
          position.latitude,
          position.longitude,
        )
      ) {
        onPositionChange(position);
      }
    },
  });

  return null;
}

// ============================================
// MAP RESIZE HANDLING
// ============================================

function MapResizeHandler() {
  const map = useMap();

  useEffect(() => {
    if (
      typeof ResizeObserver === 'undefined'
    ) {
      return;
    }

    const observer = new ResizeObserver(
      () => {
        map.invalidateSize({
          pan: false,
        });
      },
    );

    observer.observe(
      map.getContainer(),
    );

    return () => {
      observer.disconnect();
    };
  }, [map]);

  return null;
}

// ============================================
// ACCESSIBLE MAP CONTROLS
// ============================================

function MapControls({
  onPositionChange,
  disabled,
}: MapInteractionProps) {
  const greenChargeT = useGreenChargeTranslation();

  const map = useMap();

  function selectMapCentre(): void {
    const centre =
      map.getCenter().wrap();

    if (
      isValidLocationCoordinates(
        centre.lat,
        centre.lng,
      )
    ) {
      onPositionChange({
        latitude: centre.lat,
        longitude: centre.lng,
      });
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className="app-button min-h-11"
        disabled={disabled}
        aria-label={greenChargeT("Zoom in")}
        onClick={() => {
          map.zoomIn();
        }}
      >
        <Plus
          size={18}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        className="app-button min-h-11"
        disabled={disabled}
        aria-label={greenChargeT("Zoom out")}
        onClick={() => {
          map.zoomOut();
        }}
      >
        <Minus
          size={18}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        className="app-button min-h-11"
        disabled={disabled}
        onClick={selectMapCentre}
      >
        <Crosshair
          size={18}
          aria-hidden="true"
        /><GreenChargeTranslatedText text={"Select map centre"} fallback={"Select map centre"} /></button>
    </div>
  );
}

// ============================================
// LOCATION CONVERSION
// ============================================

function createMapLocation(
  position: MapCoordinates,
): SelectedLocation {
  return {
    id: [
      'map',
      position.latitude.toFixed(6),
      position.longitude.toFixed(6),
    ].join(':'),

    displayName: [
      position.latitude.toFixed(5),
      position.longitude.toFixed(5),
    ].join(', '),

    latitude: position.latitude,
    longitude: position.longitude,

    countryCode: null,

    source: 'map',

    postcode: null,
    city: null,
    street: null,
    houseNumber: null,

    provider: null,
  };
}

// ============================================
// LOCATION PICKER COMPONENT
// ============================================

export default function LocationPickerMap({
  value = null,
  countryCode = 'GB',
  onSelect,
  onCancel,
  height = 'clamp(18rem, 50dvh, 36rem)',
  disabled = false,
}: LocationPickerMapProps) {
  const greenChargeT = useGreenChargeTranslation();

  const configuration =
    COUNTRY_MAP_CONFIGURATION[countryCode];

  const [selectedPosition, setSelectedPosition] =
    useState<MapCoordinates | null>(() => {
      if (
        value &&
        isValidLocationCoordinates(
          value.latitude,
          value.longitude,
        )
      ) {
        return {
          latitude: value.latitude,
          longitude: value.longitude,
        };
      }

      return null;
    });

  const initialCentre =
    selectedPosition ??
    configuration.centre;

  function handlePositionChange(
    position: MapCoordinates,
  ): void {
    if (!disabled) {
      setSelectedPosition(position);
    }
  }

  function handleConfirm(): void {
    if (
      disabled ||
      !selectedPosition
    ) {
      return;
    }

    onSelect(
      createMapLocation(
        selectedPosition,
      ),
    );
  }

  return (
    <section
      className="flex min-w-0 flex-col gap-3"
      aria-label={greenChargeT("Location picker")}
    >
      <div className="flex min-w-0 items-start gap-3">
        <MapPin
          size={22}
          className="mt-1 shrink-0 text-primary"
          aria-hidden="true"
        />

        <div className="min-w-0">
          <h3 className="font-semibold"><GreenChargeTranslatedText text={"Select a location on the map"} fallback={"Select a location on the map"} /></h3>

          <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Click or tap the map to place a marker. You can move the map and zoom in for greater accuracy."} fallback={"Click or tap the map to place a marker. You can move the map and zoom in for greater accuracy."} /></p>
        </div>
      </div>

      <div className="min-w-0 overflow-hidden rounded-xl border border-line">
        <MapContainer
          center={[
            initialCentre.latitude,
            initialCentre.longitude,
          ]}
          zoom={
            selectedPosition
              ? 13
              : configuration.zoom
          }
          minZoom={3}
          maxZoom={19}
          zoomControl={false}
          scrollWheelZoom={!disabled}
          dragging={!disabled}
          doubleClickZoom={!disabled}
          touchZoom={!disabled}
          keyboard={!disabled}
          style={{
            height,
            width: '100%',
            zIndex: 0,
          }}
        >
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
            maxZoom={19}
          />

          <MapResizeHandler />

          <MapInteraction
            onPositionChange={
              handlePositionChange
            }
            disabled={disabled}
          />

          {selectedPosition && (
            <>
              <CircleMarker
                center={[
                  selectedPosition.latitude,
                  selectedPosition.longitude,
                ]}
                radius={15}
                interactive={false}
                pathOptions={{
                  color: '#ffffff',
                  weight: 3,
                  fillColor: '#2563eb',
                  fillOpacity: 1,
                }}
              />

              <CircleMarker
                center={[
                  selectedPosition.latitude,
                  selectedPosition.longitude,
                ]}
                radius={4}
                interactive={false}
                pathOptions={{
                  color: '#ffffff',
                  weight: 1,
                  fillColor: '#ffffff',
                  fillOpacity: 1,
                }}
              />
            </>
          )}

          <div className="leaflet-bottom leaflet-left">
            <div className="leaflet-control rounded-xl border border-line bg-surface p-2 text-content shadow-md">
              <MapControls
                onPositionChange={
                  handlePositionChange
                }
                disabled={disabled}
              />
            </div>
          </div>
        </MapContainer>
      </div>

      <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Keyboard users can focus the map, move it using the arrow keys, and use Select map centre to choose a location."} fallback={"Keyboard users can focus the map, move it using the arrow keys, and use Select map centre to choose a location."} /></p>

      {selectedPosition ? (
        <div
          className="status-message status-success flex items-start gap-3"
          role="status"
        >
          <Check
            size={20}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />

          <div className="flex min-w-0 flex-col gap-1">
            <span className="font-semibold"><GreenChargeTranslatedText text={"Map location selected"} fallback={"Map location selected"} /></span>

            <span className="text-sm"><GreenChargeTranslatedText text={"Latitude:"} fallback={"Latitude:"} />{' '}
              {
                selectedPosition.latitude
                  .toFixed(6)
              }
            </span>

            <span className="text-sm"><GreenChargeTranslatedText text={"Longitude:"} fallback={"Longitude:"} />{' '}
              {
                selectedPosition.longitude
                  .toFixed(6)
              }
            </span>
          </div>
        </div>
      ) : (
        <div
          className="status-message status-info"
          role="status"
        ><GreenChargeTranslatedText text={"Select a point on the map before confirming."} fallback={"Select a point on the map before confirming."} /></div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            className="app-button min-h-11"
            onClick={onCancel}
          ><GreenChargeTranslatedText text={"Cancel"} fallback={"Cancel"} /></button>
        )}

        <button
          type="button"
          className="app-button app-button-primary min-h-11"
          disabled={
            disabled ||
            !selectedPosition
          }
          onClick={handleConfirm}
        >
          <Check
            size={18}
            aria-hidden="true"
          /><GreenChargeTranslatedText text={"Confirm location"} fallback={"Confirm location"} /></button>
      </div>
    </section>
  );
}
