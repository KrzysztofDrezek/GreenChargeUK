import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useId, useState } from 'react';

import {
  AlertCircle,
  CheckCircle2,
  Globe2,
  LoaderCircle,
  LocateFixed,
  MapPin,
  MapPinned,
  Search,
  X,
} from 'lucide-react';

import { useGeocoding } from '../../hooks/useGeocoding';
import { useGeolocation } from '../../hooks/useGeolocation';

import {
  GEOCODING_COUNTRY_OPTIONS,
  GEOCODING_LIMITS,
  GEOCODING_PROVIDER_ATTRIBUTION,
  LOCATION_TYPE_LABELS,
} from '../../types/geocoding.types';

import type {
  GeocodingCountry,
  GeocodingLocation,
  SelectedLocation,
} from '../../types/geocoding.types';

// ============================================
// COMPONENT PROPS
// ============================================

export interface LocationSearchProps {
  label?: string;
  value: SelectedLocation | null;
  onChange: (location: SelectedLocation | null) => void;
  defaultCountry?: GeocodingCountry;
  allowedCountries?: readonly GeocodingCountry[];
  allowGeolocation?: boolean;
  allowCountrySelection?: boolean;
  onPickOnMap?: () => void;
  disabled?: boolean;
  required?: boolean;
  compact?: boolean;
  className?: string;
}

// ============================================
// COMPONENT
// ============================================

export default function LocationSearch({
  label = 'Location',
  value,
  onChange,
  defaultCountry = 'GB',
  allowedCountries,
  allowGeolocation = true,
  allowCountrySelection = true,
  onPickOnMap,
  disabled = false,
  required = false,
  compact = false,
  className = '',
}: LocationSearchProps) {
  const greenChargeT = useGreenChargeTranslation();

  const componentId = useId();

  const inputId = `${componentId}-input`;
  const countryId = `${componentId}-country`;
  const helpId = `${componentId}-help`;
  const errorId = `${componentId}-error`;
  const resultsId = `${componentId}-results`;

  const [query, setQuery] = useState(
    value?.displayName ?? '',
  );

  const countryOptions =
    GEOCODING_COUNTRY_OPTIONS.filter(
      (option) =>
        !allowedCountries ||
        allowedCountries.includes(option.code),
    );

  const [country, setCountry] =
    useState<GeocodingCountry>(() => {
      const initialCountry =
        value?.countryCode ?? defaultCountry;

      return countryOptions.some(
        (option) => option.code === initialCountry,
      )
        ? initialCountry
        : countryOptions[0]?.code ?? defaultCountry;
    });

  const geocoding = useGeocoding();
  const geolocation = useGeolocation();

  const countryOption = countryOptions.find(
    (option) => option.code === country,
  );

  const displayedQuery =
    value?.displayName ?? query;

  const isBusy =
    geocoding.isLoading || geolocation.isLoading;

  const hasError =
    geocoding.isError || geolocation.isError;

  const canSearch =
    !disabled &&
    !isBusy &&
    displayedQuery.trim().length >=
      GEOCODING_LIMITS.minimumQueryLength &&
    displayedQuery.trim().length <=
      GEOCODING_LIMITS.maximumQueryLength &&
    countryOptions.length > 0;

  const errorMessage =
    geocoding.error?.message ??
    geolocation.error?.message ??
    null;

  const attribution = geocoding.data
    ? GEOCODING_PROVIDER_ATTRIBUTION[
        geocoding.data.provider
      ]
    : null;

  // ==========================================
  // SELECT LOCATION
  // ==========================================

  function handleSelectLocation(
    location: GeocodingLocation,
  ): void {
    const selected =
      geocoding.selectLocation(location);

    setQuery(selected.displayName);
    setCountry(location.countryCode);

    geocoding.reset();
    geolocation.reset();

    onChange(selected);
  }

  // ==========================================
  // ADDRESS SEARCH
  // ==========================================

  async function handleSearch(): Promise<void> {
    if (!canSearch) {
      return;
    }

    const searchQuery = displayedQuery.trim();

    setQuery(searchQuery);

    geolocation.reset();

    if (value !== null) {
      onChange(null);
    }

    const response = await geocoding.search({
      query: searchQuery,
      countryCode: country,
    });

    if (!response) {
      return;
    }

    // Automatically confirm an unambiguous result.

    const firstResult = response.results[0];

    if (
      response.results.length === 1 &&
      firstResult
    ) {
      handleSelectLocation(firstResult);
    }
  }

  // ==========================================
  // RETRY SEARCH
  // ==========================================

  async function handleRetry(): Promise<void> {
    if (disabled || isBusy) {
      return;
    }

    const response = await geocoding.retry();

    if (!response) {
      return;
    }

    const firstResult = response.results[0];

    if (
      response.results.length === 1 &&
      firstResult
    ) {
      handleSelectLocation(firstResult);
    }
  }

  // ==========================================
  // QUERY CHANGE
  // ==========================================

  function handleQueryChange(
    nextQuery: string,
  ): void {
    setQuery(nextQuery);

    geocoding.reset();
    geolocation.reset();

    if (value !== null) {
      onChange(null);
    }
  }

  // ==========================================
  // COUNTRY CHANGE
  // ==========================================

  function handleCountryChange(
    nextCountry: string,
  ): void {
    const option = countryOptions.find(
      (item) => item.code === nextCountry,
    );

    if (!option) {
      return;
    }

    setCountry(option.code);
    setQuery('');

    geocoding.reset();
    geolocation.reset();

    onChange(null);
  }

  // ==========================================
  // DEVICE LOCATION
  // ==========================================

  async function handleCurrentLocation():
    Promise<void> {
    if (disabled || isBusy) {
      return;
    }

    geocoding.reset();

    if (value !== null) {
      onChange(null);
    }

    const position =
      await geolocation.requestLocation();

    if (!position) {
      return;
    }

    const selected =
      geolocation.toSelectedLocation(position);

    setQuery(selected.displayName);

    onChange(selected);
  }

  // ==========================================
  // CLEAR, CANCEL AND MAP SELECTION
  // ==========================================

  function handleClear(): void {
    setQuery('');

    geocoding.reset();
    geolocation.reset();

    onChange(null);
  }

  function handleCancel(): void {
    geocoding.cancel();
    geolocation.cancel();
  }

  function handleMapSelection(): void {
    geocoding.reset();
    geolocation.reset();

    onPickOnMap?.();
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <section
      className={[
        'location-search flex min-w-0 flex-col',
        compact ? 'gap-2' : 'gap-3',
        className,
      ].filter(Boolean).join(' ')}
      aria-busy={isBusy}
    >
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor={inputId}
            className="font-semibold"
          >
            {label}

            {required && (
              <span
                className="ml-1 text-danger"
                aria-hidden="true"
              >
                *
              </span>
            )}
          </label>

          {!compact && (
            <p
              id={helpId}
              className="text-sm text-muted"
            ><GreenChargeTranslatedText text={"Enter an address, postcode, city or place name."} fallback={"Enter an address, postcode, city or place name."} /></p>
          )}
        </div>

        {allowCountrySelection &&
          countryOptions.length > 1 && (
            <div className="flex min-w-0 flex-col gap-1">
              <label
                htmlFor={countryId}
                className="flex items-center gap-2 text-sm font-medium"
              >
                <Globe2 size={16} aria-hidden="true" /><GreenChargeTranslatedText text={"Country"} fallback={"Country"} /></label>

              <select
                id={countryId}
                className="app-select w-full min-w-0"
                value={country}
                disabled={disabled || isBusy}
                onChange={(event) =>
                  handleCountryChange(
                    event.target.value,
                  )
                }
              >
                {countryOptions.map((option) => (
                  <option
                    key={option.code}
                    value={option.code}
                  >
                    {option.nativeName}
                  </option>
                ))}
              </select>
            </div>
          )}

        {/* ADDRESS INPUT */}

        <div className="flex min-w-0 flex-wrap items-stretch gap-2">
          <input
            id={inputId}
            type="text"
            className="app-input min-w-0 flex-1 basis-40"
            value={displayedQuery}
            placeholder={
              countryOption
                ? `e.g. ${countryOption.postcodeExample}`
                : greenChargeT("Enter a location")
            }
            maxLength={GEOCODING_LIMITS.maximumQueryLength}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            aria-required={required}
            aria-invalid={hasError}
            aria-describedby={[
              !compact ? helpId : '',
              hasError ? errorId : '',
            ].filter(Boolean).join(' ') || undefined}
            aria-controls={
              geocoding.results.length > 0
                ? resultsId
                : undefined
            }
            onChange={(event) =>
              handleQueryChange(event.target.value)
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();

                if (!event.repeat) {
                  void handleSearch();
                }
              }
            }}
          />

          {(displayedQuery || value) && !disabled && (
            <button
              type="button"
              className="app-icon-button min-h-11 min-w-11 shrink-0"
              aria-label={greenChargeT("Clear location")}
              title={greenChargeT("Clear location")}
              onClick={handleClear}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="app-button app-button-primary min-h-11 shrink-0"
            disabled={!canSearch}
            onClick={() => {
              void handleSearch();
            }}
          >
            {geocoding.isLoading ? (
              <LoaderCircle
                size={18}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Search size={18} aria-hidden="true" />
            )}<GreenChargeTranslatedText text={"Search"} fallback={"Search"} /></button>
        </div>
      </div>

      {/* ALTERNATIVE LOCATION SELECTION */}

      {(allowGeolocation || onPickOnMap) && (
        <div className="flex flex-wrap gap-2">
          {allowGeolocation && (
            <button
              type="button"
              className="app-button min-h-11"
              disabled={
                disabled ||
                isBusy ||
                !geolocation.isSupported ||
                !geolocation.isSecureContext
              }
              onClick={() => {
                void handleCurrentLocation();
              }}
            >
              {geolocation.isLoading ? (
                <LoaderCircle
                  size={18}
                  className="animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <LocateFixed size={18} aria-hidden="true" />
              )}<GreenChargeTranslatedText text={"Use my location"} fallback={"Use my location"} /></button>
          )}

          {onPickOnMap && (
            <button
              type="button"
              className="app-button min-h-11"
              disabled={disabled || isBusy}
              onClick={handleMapSelection}
            >
              <MapPinned size={18} aria-hidden="true" /><GreenChargeTranslatedText text={"Select on map"} fallback={"Select on map"} /></button>
          )}
        </div>
      )}

      {/* GEOLOCATION LIMITATIONS */}

      {allowGeolocation && !geolocation.isSupported && (
        <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Device location is not supported by this browser. Enter an address instead."} fallback={"Device location is not supported by this browser. Enter an address instead."} /></p>
      )}

      {allowGeolocation &&
        geolocation.isSupported &&
        !geolocation.isSecureContext && (
          <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Device location requires a secure HTTPS connection."} fallback={"Device location requires a secure HTTPS connection."} /></p>
        )}

      {/* LOADING STATE */}

      {isBusy && (
        <div
          className="status-message status-info flex flex-wrap items-center gap-2"
          role="status"
        >
          <LoaderCircle
            size={18}
            className="shrink-0 animate-spin"
            aria-hidden="true"
          />

          <span className="min-w-0 flex-1">
            {geolocation.isLoading
              ? greenChargeT("Finding your current location...")
              : greenChargeT("Searching for matching locations...")}
          </span>

          <button
            type="button"
            className="app-button min-h-11"
            onClick={handleCancel}
          ><GreenChargeTranslatedText text={"Cancel"} fallback={"Cancel"} /></button>
        </div>
      )}

      {/* ERRORS */}

      {hasError && errorMessage && (
        <div
          id={errorId}
          role="alert"
          className="status-message status-danger flex flex-col gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <p className="min-w-0 wrap-break-word">
              {errorMessage}
            </p>
          </div>

          {geocoding.error?.isRateLimited && (
            <p className="text-sm"><GreenChargeTranslatedText text={"Please wait a moment before trying again."} fallback={"Please wait a moment before trying again."} /></p>
          )}

          {geocoding.isError && (
            <button
              type="button"
              className="app-button min-h-11 self-start"
              disabled={disabled || isBusy}
              onClick={() => {
                void handleRetry();
              }}
            ><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>
          )}
        </div>
      )}

      {/* EMPTY RESULTS */}

      {geocoding.isEmpty && (
        <div
          role="status"
          className="status-message status-warning"
        ><GreenChargeTranslatedText text={"No matching locations were found. Check the address, postcode or selected country and try again."} fallback={"No matching locations were found. Check the address, postcode or selected country and try again."} /></div>
      )}

      {/* MULTIPLE SEARCH RESULTS */}

      {!value && geocoding.results.length > 0 && (
        <div className="flex min-w-0 flex-col gap-2">
          <div
            role="status"
            className="status-message status-info"
          >
            <p className="font-semibold">
              {geocoding.results.length}{' '}<GreenChargeTranslatedText text={"matching locations"} fallback={"matching locations"} /></p>

            <p className="mt-1 text-sm"><GreenChargeTranslatedText text={"Select the correct location below to continue."} fallback={"Select the correct location below to continue."} /></p>
          </div>

          <ul
            id={resultsId}
            aria-label={greenChargeT("Matching locations")}
            className="flex min-w-0 flex-col gap-2"
          >
            {geocoding.results.map((location) => (
              <li
                key={location.id}
                className="min-w-0"
              >
                <button
                  type="button"
                  disabled={disabled}
                  className="flex min-h-14 w-full min-w-0 items-start gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:border-primary hover:bg-surface-secondary"
                  onClick={() =>
                    handleSelectLocation(location)
                  }
                >
                  <MapPin
                    size={20}
                    className="mt-0.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />

                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-medium wrap-break-word">
                      {location.displayName}
                    </span>

                    <span className="flex flex-wrap gap-x-2 text-sm text-muted">
                      <span>
                        {
                          LOCATION_TYPE_LABELS[
                            location.locationType
                          ]
                        }
                      </span>

                      {location.postcode && (
                        <span>{location.postcode}</span>
                      )}
                    </span>

                    <span className="text-sm font-medium text-primary"><GreenChargeTranslatedText text={"Select this location"} fallback={"Select this location"} /></span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {attribution && (
            <p className="text-xs text-muted">
              <a
                href={attribution.website}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                {attribution.attribution}
              </a>
            </p>
          )}
        </div>
      )}

      {/* SELECTED LOCATION */}

      {value && (
        <div
          className="status-message status-success flex min-w-0 items-start gap-3"
          role="status"
        >
          <CheckCircle2
            size={22}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-semibold"><GreenChargeTranslatedText text={"Location confirmed"} fallback={"Location confirmed"} /></span>

            <span className="font-medium wrap-break-word">
              {value.displayName}
            </span>

            {value.source === 'gps' &&
              geolocation.position && (
                <span className="text-sm"><GreenChargeTranslatedText text={"Estimated accuracy:"} fallback={"Estimated accuracy:"} />{' '}
                  {Math.round(
                    geolocation.position.accuracy,
                  )}{' '}
                  m
                </span>
              )}

            {value.provider && (
              <a
                href={
                  GEOCODING_PROVIDER_ATTRIBUTION[
                    value.provider
                  ].website
                }
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs underline"
              >
                {
                  GEOCODING_PROVIDER_ATTRIBUTION[
                    value.provider
                  ].attribution
                }
              </a>
            )}

            <span className="text-sm"><GreenChargeTranslatedText text={"This location is ready to use."} fallback={"This location is ready to use."} /></span>
          </div>
        </div>
      )}

      {/* REQUIRED LOCATION MESSAGE */}

      {required &&
        !value &&
        !isBusy &&
        !hasError &&
        !geocoding.isEmpty &&
        geocoding.results.length === 0 && (
          <p
            className="text-sm text-muted"
            role="status"
          ><GreenChargeTranslatedText text={"Confirm a location before continuing."} fallback={"Confirm a location before continuing."} /></p>
        )}

      {/* PRIVACY NOTICE */}

      {!compact && (
        <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Address searches are processed by external location providers. Avoid entering confidential information. Device location is requested only when you choose to use it."} fallback={"Address searches are processed by external location providers. Avoid entering confidential information. Device location is requested only when you choose to use it."} /></p>
      )}
    </section>
  );
}
