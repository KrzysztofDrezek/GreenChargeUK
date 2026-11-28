
BEGIN;

-- Prepare charging infrastructure for future
-- international expansion.

ALTER TABLE public.chargers
    ADD COLUMN country_code VARCHAR(2)
    NOT NULL DEFAULT 'GB';

ALTER TABLE public.chargers
    ADD CONSTRAINT chargers_country_code_check
    CHECK (country_code ~ '^[A-Z]{2}$');

CREATE INDEX chargers_country_code_idx
    ON public.chargers (country_code);

CREATE INDEX chargers_country_city_idx
    ON public.chargers (country_code, city);

COMMENT ON COLUMN public.chargers.country_code IS
    'ISO 3166-1 alpha-2 country code. Defaults to GB.';

COMMIT;
