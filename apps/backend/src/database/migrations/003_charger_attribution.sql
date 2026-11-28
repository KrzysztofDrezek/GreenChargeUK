
BEGIN;

-- Preserve original charging station attribution
-- and licensing information.

ALTER TABLE public.chargers
    ADD COLUMN provider_id INTEGER,
    ADD COLUMN provider_name TEXT,
    ADD COLUMN provider_website TEXT,
    ADD COLUMN data_license TEXT,
    ADD COLUMN source_url TEXT;

ALTER TABLE public.chargers
    ADD CONSTRAINT chargers_provider_id_check
    CHECK (
        provider_id IS NULL
        OR provider_id > 0
    );

CREATE INDEX chargers_provider_id_idx
    ON public.chargers (provider_id);

COMMENT ON COLUMN public.chargers.provider_id IS
    'Original data provider identifier from Open Charge Map.';

COMMENT ON COLUMN public.chargers.provider_name IS
    'Original charging station data provider name.';

COMMENT ON COLUMN public.chargers.provider_website IS
    'Website of the original data provider.';

COMMENT ON COLUMN public.chargers.data_license IS
    'Original licensing and attribution requirements.';

COMMENT ON COLUMN public.chargers.source_url IS
    'Link to the original charging station record in Open Charge Map.';

COMMIT;
