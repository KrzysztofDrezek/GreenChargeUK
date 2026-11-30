
import {
  useEffect,
  useRef,
} from 'react';

import {
  Accessibility,
  X,
  Eye,
  Type,
  Contrast,
  AudioLines,
  LayoutGrid,
  RotateCcw,
} from 'lucide-react';

import {
  useSettings,
} from '../../hooks/useSettings';

import {
  COLOUR_VISION_MODES,
  FONT_SCALES,
  MOTION_PREFERENCES,
} from '../../types/settings.types';

import type {
  ColourVisionMode,
  MotionPreference,
} from '../../types/settings.types';

// ============================================
// ACCESSIBILITY PANEL TYPES
// ============================================

interface AccessibilityPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

// ============================================
// OPTION LABELS
// ============================================

const COLOUR_VISION_LABELS: Record<
  ColourVisionMode,
  string
> = {
  standard: 'Standard colours',
  protanopia: 'Protanopia — red deficiency',
  deuteranopia: 'Deuteranopia — green deficiency',
  tritanopia: 'Tritanopia — blue deficiency',
  monochrome: 'Monochrome',
};

const MOTION_LABELS: Record<
  MotionPreference,
  string
> = {
  system: 'Follow system preferences',
  reduced: 'Reduce motion',
  standard: 'Standard motion',
};

// ============================================
// ACCESSIBILITY PANEL
// ============================================

export function AccessibilityPanel({
  isOpen,
  onClose,
}: AccessibilityPanelProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const {
    settings,
    updateAccessibility,
    resetAccessibility,
  } = useSettings();

  const accessibility =
    settings.accessibility;

  // ==========================================
  // NATIVE DIALOG MANAGEMENT
  // ==========================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (isOpen && !dialog.open) {
      dialog.showModal();
    }

    if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // ==========================================
  // PANEL RENDER
  // ==========================================

  return (
    <dialog
      ref={dialogRef}
      className="accessibility-dialog"
      aria-labelledby="accessibility-title"
      aria-describedby="accessibility-description"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="accessibility-panel">

        {/* PANEL HEADER */}

        <header className="accessibility-header">
          <div className="accessibility-heading">
            <Accessibility
              size={28}
              aria-hidden="true"
            />

            <h2 id="accessibility-title">
              Accessibility
            </h2>
          </div>

          <button
            type="button"
            className="app-icon-button"
            aria-label="Close accessibility settings"
            onClick={onClose}
            autoFocus
          >
            <X
              size={24}
              aria-hidden="true"
            />
          </button>
        </header>

        <p
          id="accessibility-description"
          className="text-muted"
        >
          Personalise GreenChargeUK to suit
          your accessibility needs.
          Changes are applied immediately.
        </p>

        <div className="accessibility-content">

          {/* COLOUR VISION */}

          <fieldset className="accessibility-section">
            <legend>
              <Eye
                size={21}
                aria-hidden="true"
              />

              Colour vision
            </legend>

            <label
              htmlFor="accessibility-colour-vision"
              className="accessibility-label"
            >
              Colour palette
            </label>

            <select
              id="accessibility-colour-vision"
              className="app-select"
              value={accessibility.colourVision}
              onChange={(event) => {
                const colourVision =
                  COLOUR_VISION_MODES.find(
                    (mode) =>
                      mode === event.target.value,
                  );

                if (colourVision) {
                  updateAccessibility({
                    colourVision,
                  });
                }
              }}
            >
              {COLOUR_VISION_MODES.map(
                (mode) => (
                  <option
                    key={mode}
                    value={mode}
                  >
                    {COLOUR_VISION_LABELS[mode]}
                  </option>
                ),
              )}
            </select>

            <div
              className="accessibility-colour-preview"
              aria-label="Charger access colour preview"
            >
              {[
                ['public', 'Public'],
                ['membership', 'Members'],
                ['prior-notice', 'Prior notice'],
                ['restricted', 'Restricted'],
                ['unknown', 'Unknown'],
              ].map(([category, label]) => (
                <div
                  key={category}
                  className="colour-preview-item"
                >
                  <span
                    className={
                      `colour-preview-dot colour-preview-${category}`
                    }
                    aria-hidden="true"
                  />

                  <span>{label}</span>
                </div>
              ))}
            </div>
          </fieldset>

          {/* TEXT SIZE */}

          <fieldset className="accessibility-section">
            <legend>
              <Type
                size={21}
                aria-hidden="true"
              />

              Text size
            </legend>

            <div className="accessibility-font-options">
              {FONT_SCALES.map((scale) => (
                <button
                  key={scale}
                  type="button"
                  className="accessibility-option"
                  aria-pressed={
                    accessibility.fontScale === scale
                  }
                  onClick={() =>
                    updateAccessibility({
                      fontScale: scale,
                    })
                  }
                >
                  {scale}%
                </button>
              ))}
            </div>

            <label className="accessibility-toggle">
              <span>
                <strong>
                  Enhanced text spacing
                </strong>

                <small>
                  Increase spacing between letters,
                  words and lines.
                </small>
              </span>

              <input
                type="checkbox"
                className="accessibility-checkbox"
                checked={
                  accessibility.enhancedTextSpacing
                }
                onChange={(event) =>
                  updateAccessibility({
                    enhancedTextSpacing:
                      event.target.checked,
                  })
                }
              />
            </label>
          </fieldset>

          {/* HIGH CONTRAST */}

          <fieldset className="accessibility-section">
            <legend>
              <Contrast
                size={21}
                aria-hidden="true"
              />

              Contrast
            </legend>

            <label className="accessibility-toggle">
              <span>
                <strong>
                  High contrast
                </strong>

                <small>
                  Improve visibility of text,
                  controls and boundaries.
                </small>
              </span>

              <input
                type="checkbox"
                className="accessibility-checkbox"
                checked={accessibility.highContrast}
                onChange={(event) =>
                  updateAccessibility({
                    highContrast:
                      event.target.checked,
                  })
                }
              />
            </label>
          </fieldset>

          {/* MOTION */}

          <fieldset className="accessibility-section">
            <legend>
              <AudioLines
                size={21}
                aria-hidden="true"
              />

              Motion and animations
            </legend>

            <label
              htmlFor="accessibility-motion"
              className="accessibility-label"
            >
              Motion preference
            </label>

            <select
              id="accessibility-motion"
              className="app-select"
              value={accessibility.motionPreference}
              onChange={(event) => {
                const motionPreference =
                  MOTION_PREFERENCES.find(
                    (mode) =>
                      mode === event.target.value,
                  );

                if (motionPreference) {
                  updateAccessibility({
                    motionPreference,
                  });
                }
              }}
            >
              {MOTION_PREFERENCES.map(
                (mode) => (
                  <option
                    key={mode}
                    value={mode}
                  >
                    {MOTION_LABELS[mode]}
                  </option>
                ),
              )}
            </select>

            <p className="accessibility-help">
              System-level reduced motion
              preferences are always respected.
            </p>
          </fieldset>

          {/* INTERFACE OPTIONS */}

          <fieldset className="accessibility-section">
            <legend>
              <LayoutGrid
                size={21}
                aria-hidden="true"
              />

              Interface preferences
            </legend>

            <label className="accessibility-toggle">
              <span>
                <strong>
                  Simplified interface
                </strong>

                <small>
                  Reduce decorative elements
                  and visual distractions.
                </small>
              </span>

              <input
                type="checkbox"
                className="accessibility-checkbox"
                checked={
                  accessibility.simplifiedInterface
                }
                onChange={(event) =>
                  updateAccessibility({
                    simplifiedInterface:
                      event.target.checked,
                  })
                }
              />
            </label>

            <label className="accessibility-toggle">
              <span>
                <strong>
                  Show additional text labels
                </strong>

                <small>
                  Display text alongside
                  supplementary interface icons.
                </small>
              </span>

              <input
                type="checkbox"
                className="accessibility-checkbox"
                checked={
                  accessibility.showTextLabels
                }
                onChange={(event) =>
                  updateAccessibility({
                    showTextLabels:
                      event.target.checked,
                  })
                }
              />
            </label>
          </fieldset>
        </div>

        {/* PANEL FOOTER */}

        <footer className="accessibility-footer">
          <button
            type="button"
            className="app-button"
            onClick={resetAccessibility}
          >
            <RotateCcw
              size={18}
              aria-hidden="true"
            />

            Reset defaults
          </button>

          <button
            type="button"
            className="app-button app-button-primary"
            onClick={onClose}
          >
            Done
          </button>
        </footer>
      </div>
    </dialog>
  );
}
