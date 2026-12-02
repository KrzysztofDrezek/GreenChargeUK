import { useAppTranslation as useGreenChargeTranslation } from '../../i18n/useAppTranslation';
import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { useEffect, useId, useState } from 'react';

import {
  Bookmark,
  Route,
  CalendarDays,
  Zap,
  ChevronDown,
  ChevronUp,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Info,
  FolderOpen,
  MapPin,
} from 'lucide-react';

import { useSettings } from '../../hooks/useSettings';

import {
  MAXIMUM_SAVED_JOURNEYS,
} from '../../services/journey.storage';

import type {
  SavedJourney,
} from '../../services/journey.storage';

import {
  formatDateTime,
} from '../../utils/formatters';

export interface SavedJourneysProps {
  journeys: readonly SavedJourney[];
  activeJourneyId: string | null;
  storageError?: string | null;
  disabled?: boolean;
  onOpen: (journey: SavedJourney) => void;
  onDelete: (journeyId: string) => void;
}

const PLAN_STATUS_LABELS = {
  complete: 'Complete plan',
  partial: 'Partial plan',
  infeasible: 'Journey not feasible',
};

const PLAN_STATUS_STYLES = {
  complete: 'border-success/40 bg-success/10 text-success',
  partial: 'border-warning/40 bg-warning/10 text-warning',
  infeasible: 'border-danger/40 bg-danger/10 text-danger',
};

export function SavedJourneys({
  journeys,
  activeJourneyId,
  storageError = null,
  disabled = false,
  onOpen,
  onDelete,
}: SavedJourneysProps) {
  const greenChargeT = useGreenChargeTranslation();

  const headingId = useId();
  const contentId = useId();

  const { settings } = useSettings();
  const language = settings.language;

  const [expanded, setExpanded] = useState(false);

  const [now, setNow] = useState(() => Date.now());

useEffect(() => {
  const timer = window.setInterval(() => {
    setNow(Date.now());
  }, 15_000);

  return () => window.clearInterval(timer);
}, []);

  const [pendingDeleteId, setPendingDeleteId] =
    useState<string | null>(null);

  function openJourney(journey: SavedJourney): void {
    setPendingDeleteId(null);
    onOpen(journey);
  }

  function confirmDelete(journeyId: string): void {
    if (disabled || pendingDeleteId !== journeyId) {
      return;
    }

    onDelete(journeyId);
    setPendingDeleteId(null);
  }

  return (
    <section
      className="app-card min-w-0"
      aria-labelledby={headingId}
    >
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-3 text-left"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => {
          setExpanded((previous) => !previous);
          setPendingDeleteId(null);
        }}
      >
        <span className="shrink-0 rounded-xl bg-primary/10 p-3 text-brand">
          <Bookmark size={23} aria-hidden="true" />
        </span>

        <span className="min-w-0 flex-1">
          <span
            id={headingId}
            className="block text-lg font-semibold"
          ><GreenChargeTranslatedText text={"Saved journeys"} fallback={"Saved journeys"} /></span>

          <span className="mt-1 block text-sm text-muted">
            {journeys.length}<GreenChargeTranslatedText text={"of"} fallback={" of "} />{MAXIMUM_SAVED_JOURNEYS}
            {' '}<GreenChargeTranslatedText text={"journeys saved"} fallback={"journeys saved"} /></span>
        </span>

        {expanded ? (
          <ChevronUp size={22} aria-hidden="true" />
        ) : (
          <ChevronDown size={22} aria-hidden="true" />
        )}
      </button>

      {storageError && (
        <div
          role="alert"
          className="status-message status-warning mt-4"
        >
          <AlertTriangle
            size={20}
            className="shrink-0"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="font-semibold"><GreenChargeTranslatedText text={"Journey storage unavailable"} fallback={"Journey storage unavailable"} /></p>

            <p className="mt-2 text-sm wrap-break-word">
              {storageError}
            </p>

            <p className="mt-2 text-xs"><GreenChargeTranslatedText text={"Your current journey may not be restored after leaving this page."} fallback={"Your current journey may not be restored after leaving this page."} /></p>
          </div>
        </div>
      )}

      <div id={contentId} hidden={!expanded}>
        <div className="mt-5 flex min-w-0 flex-col gap-4 border-t border-line pt-5">
          {journeys.length === 0 && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line p-6 text-center">
              <FolderOpen
                size={36}
                className="text-muted"
                aria-hidden="true"
              />

              <h3 className="font-semibold"><GreenChargeTranslatedText text={"No saved journeys"} fallback={"No saved journeys"} /></h3>

              <p className="text-sm text-muted"><GreenChargeTranslatedText text={"Your calculated journeys will be saved automatically on this browser."} fallback={"Your calculated journeys will be saved automatically on this browser."} /></p>
            </div>
          )}

          {journeys.length > 0 && (
            <ul className="flex min-w-0 flex-col gap-3">
              {journeys.map((journey) => {
                const active =
                  journey.id === activeJourneyId;

                const confirming =
                  pendingDeleteId === journey.id;

                const departurePassed =
                    Date.parse(journey.form.departureAt) <= now;

                return (
                  <li
                    key={journey.id}
                    className={[
                      'flex min-w-0 flex-col gap-4',
                      'rounded-xl border p-4',
                      active
                        ? 'border-primary/50 bg-primary/5'
                        : 'border-line bg-surface-secondary',
                    ].join(' ')}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Route
                          size={20}
                          className="shrink-0 text-brand"
                          aria-hidden="true"
                        />

                        <span className="font-semibold"><GreenChargeTranslatedText text={"Saved journey"} fallback={"Saved journey"} /></span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {active && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2 py-1 text-xs font-semibold text-brand">
                            <CheckCircle2
                              size={14}
                              aria-hidden="true"
                            /><GreenChargeTranslatedText text={"Active journey"} fallback={"Active journey"} /></span>
                        )}

                        <span
                          className={[
                            'rounded-lg border px-2 py-1',
                            'text-xs font-semibold',
                            PLAN_STATUS_STYLES[journey.plan.status],
                          ].join(' ')}
                        >
                          {PLAN_STATUS_LABELS[journey.plan.status]}
                        </span>
                      </div>
                    </div>

                    <div className="flex min-w-0 flex-col gap-3 rounded-lg bg-surface p-3">
                      <div className="flex min-w-0 items-start gap-2">
                        <MapPin
                          size={18}
                          className="shrink-0 text-success"
                          aria-hidden="true"
                        />

                        <div className="min-w-0">
                          <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Origin"} fallback={"Origin"} /></p>

                          <p className="mt-1 wrap-break-word text-sm font-semibold">
                            {journey.form.origin?.displayName ??
                              greenChargeT("Unknown origin")}
                          </p>
                        </div>
                      </div>

                      <div className="flex min-w-0 items-start gap-2">
                        <MapPin
                          size={18}
                          className="shrink-0 text-danger"
                          aria-hidden="true"
                        />

                        <div className="min-w-0">
                          <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Destination"} fallback={"Destination"} /></p>

                          <p className="mt-1 wrap-break-word text-sm font-semibold">
                            {journey.form.destination?.displayName ??
                              greenChargeT("Unknown destination")}
                          </p>
                        </div>
                      </div>
                    </div>

                    <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-lg bg-surface p-3">
                        <dt className="flex items-center gap-2 text-xs text-muted">
                          <CalendarDays
                            size={15}
                            aria-hidden="true"
                          /><GreenChargeTranslatedText text={"Departure"} fallback={"Departure"} /></dt>

                        <dd className="mt-2 wrap-break-word text-sm font-semibold">
                          {formatDateTime(
                            journey.form.departureAt,
                            language,
                          )}
                        </dd>
                      </div>

                      <div className="rounded-lg bg-surface p-3">
                        <dt className="flex items-center gap-2 text-xs text-muted">
                          <Zap
                            size={15}
                            aria-hidden="true"
                          /><GreenChargeTranslatedText text={"Charging stops"} fallback={"Charging stops"} /></dt>

                        <dd className="mt-2 text-sm font-semibold">
                          {journey.plan.chargingStops.length}
                        </dd>
                      </div>
                    </dl>

                    <p className="text-xs text-muted"><GreenChargeTranslatedText text={"Calculated:"} fallback={"Calculated:"} />{' '}
                      {formatDateTime(
                        journey.plan.calculatedAt,
                        language,
                      )}
                    </p>

                    {departurePassed && (
                      <div className="status-message status-warning">
                        <AlertTriangle
                          size={18}
                          className="shrink-0"
                          aria-hidden="true"
                        />

                        <p className="text-sm"><GreenChargeTranslatedText text={"The planned departure time has passed. Update the departure and recalculate before travelling."} fallback={"The planned departure time has passed. Update the departure and recalculate before travelling."} /></p>
                      </div>
                    )}

                    {!confirming && (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          className="app-button-primary min-h-11 flex-1"
                          disabled={disabled}
                          onClick={() => openJourney(journey)}
                        >
                          <FolderOpen
                            size={18}
                            aria-hidden="true"
                          />

                          {active
                            ? greenChargeT("Resume journey")
                            : greenChargeT("Open journey")}
                        </button>

                        <button
                          type="button"
                          className="app-button min-h-11 flex-1 border-danger/40 text-danger"
                          disabled={disabled}
                          onClick={() =>
                            setPendingDeleteId(journey.id)
                          }
                        >
                          <Trash2
                            size={18}
                            aria-hidden="true"
                          /><GreenChargeTranslatedText text={"Delete"} fallback={"Delete"} /></button>
                      </div>
                    )}

                    {confirming && (
                      <div className="flex flex-col gap-3 rounded-lg border border-danger/40 bg-danger/5 p-4">
                        <h4 className="font-semibold"><GreenChargeTranslatedText text={"Delete saved journey?"} fallback={"Delete saved journey?"} /></h4>

                        <p className="text-sm text-muted"><GreenChargeTranslatedText text={"The saved route and charging schedule will be removed. Existing reservations will not be cancelled."} fallback={"The saved route and charging schedule will be removed. Existing reservations will not be cancelled."} /></p>

                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            className="app-button min-h-11 flex-1"
                            onClick={() =>
                              setPendingDeleteId(null)
                            }
                          ><GreenChargeTranslatedText text={"Keep journey"} fallback={"Keep journey"} /></button>

                          <button
                            type="button"
                            className="app-button min-h-11 flex-1 border-danger/40 text-danger"
                            disabled={disabled}
                            onClick={() =>
                              confirmDelete(journey.id)
                            }
                          ><GreenChargeTranslatedText text={"Confirm deletion"} fallback={"Confirm deletion"} /></button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
            <Info
              size={17}
              className="shrink-0"
              aria-hidden="true"
            />

            <div className="flex min-w-0 flex-col gap-2">
              <p><GreenChargeTranslatedText text={"Journeys are stored locally in this browser. Clearing application data will remove saved journeys."} fallback={"Journeys are stored locally in this browser. Clearing application data will remove saved journeys."} /></p>

              <p><GreenChargeTranslatedText text={"A maximum of"} fallback={"A maximum of "} />{MAXIMUM_SAVED_JOURNEYS}
                {' '}<GreenChargeTranslatedText text={"journeys is retained. Saving additional journeys replaces the oldest saved plan."} fallback={"journeys is retained. Saving additional journeys replaces the oldest saved plan."} /></p>

              <p><GreenChargeTranslatedText text={"Saved energy forecasts and reservation availability reflect the original calculation time. Current availability must be checked before booking."} fallback={"Saved energy forecasts and reservation availability reflect the original calculation time. Current availability must be checked before booking."} /></p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default SavedJourneys;
