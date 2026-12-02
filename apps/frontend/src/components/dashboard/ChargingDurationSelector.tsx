import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import {
  Clock,
  Zap,
} from 'lucide-react';

import {
  CHARGING_DURATIONS,
} from '../../types/settings.types';

import type {
  ChargingDuration,
} from '../../types/settings.types';

// ============================================
// GREENCHARGE UK
// Charging Duration Selector
// ============================================

interface ChargingDurationSelectorProps {
  duration: ChargingDuration;
  onChange: (duration: ChargingDuration) => void;
  isLoading?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

// ============================================
// CHARGING DURATION COMPONENT
// ============================================

export function ChargingDurationSelector({
  duration,
  onChange,
  isLoading = false,
  disabled = false,
  compact = false,
}: ChargingDurationSelectorProps) {
  const greenChargeT = useGreenChargeTranslation();

  return (
    <article
      className={
        `app-card charging-duration-card ${
          compact ? 'p-4' : 'p-5'
        }`
      }
    >
      {/* HEADER */}

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Clock
              size={23}
              className="text-brand"
              aria-hidden="true"
            />

            <h2 className="text-lg font-bold"><GreenChargeTranslatedText text={"Plan your charging session"} fallback={"Plan your charging session"} /></h2>
          </div>

          {!compact && (
            <p className="text-muted text-sm mt-2"><GreenChargeTranslatedText text={"Choose a charging duration to find the cleanest continuous charging window over the next two days."} fallback={"Choose a charging duration to find the cleanest continuous charging window over the next two days."} /></p>
          )}
        </div>

        <div className="charging-duration-selected">
          <Zap
            size={18}
            className="text-brand"
            aria-hidden="true"
          />

          <span className="font-semibold">
            {duration}
            {' '}
            {duration === 1 ? greenChargeT("hour") : greenChargeT("hours")}
          </span>
        </div>
      </header>

      {/* DURATION OPTIONS */}

      <fieldset
        className="charging-duration-fieldset mt-4"
        disabled={disabled}
      >
        <legend className="sr-only"><GreenChargeTranslatedText text={"Select charging duration"} fallback={"Select charging duration"} /></legend>

        <div className="charging-duration-options">
          {CHARGING_DURATIONS.map((hours) => (
            <button
              key={hours}
              type="button"
              className={
                `charging-duration-option ${
                  duration === hours
                    ? 'app-button app-button-primary'
                    : 'app-button'
                }`
              }
              aria-pressed={duration === hours}
              onClick={() => onChange(hours)}
            >
              <span className="charging-duration-number">
                {hours}
              </span>

              <span className="charging-duration-unit">
                {hours === 1 ? greenChargeT("hour") : greenChargeT("hours")}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      {/* CALCULATION STATUS */}

      <div
        className="charging-duration-status mt-3"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {isLoading ? (
          <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Calculating the best charging window..."} fallback={"Calculating the best charging window..."} /></p>
        ) : (
          <p className="text-muted text-sm"><GreenChargeTranslatedText text={"Selected duration:"} fallback={"Selected duration: "} />{duration}
            {' '}
            {duration === 1 ? greenChargeT("hour") : greenChargeT("hours")}.
          </p>
        )}
      </div>

      {!compact && (
        <p className="text-muted text-sm mt-2"><GreenChargeTranslatedText text={"Recommendations are based on continuous 30-minute electricity generation forecast intervals."} fallback={"Recommendations are based on continuous 30-minute electricity generation forecast intervals."} /></p>
      )}
    </article>
  );
}
