
BEGIN;

-- Required for reservation overlap protection.
CREATE EXTENSION IF NOT EXISTS btree_gist
WITH SCHEMA extensions;

SET LOCAL search_path TO public, extensions;

-- ============================================
-- CHARGERS
-- Real charging infrastructure from Open Charge Map.
-- ============================================

CREATE TABLE public.chargers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    external_id INTEGER NOT NULL UNIQUE,

    name TEXT NOT NULL,

    operator TEXT,

    address TEXT,

    city TEXT,

    postcode TEXT,

    latitude DOUBLE PRECISION NOT NULL,

    longitude DOUBLE PRECISION NOT NULL,

    number_of_points INTEGER,

    usage_type TEXT,

    usage_cost TEXT,

    source TEXT NOT NULL DEFAULT 'open_charge_map',

    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chargers_external_id_check
        CHECK (external_id > 0),

    CONSTRAINT chargers_name_check
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT chargers_latitude_check
        CHECK (latitude BETWEEN -90 AND 90),

    CONSTRAINT chargers_longitude_check
        CHECK (longitude BETWEEN -180 AND 180),

    CONSTRAINT chargers_number_of_points_check
        CHECK (
            number_of_points IS NULL
            OR number_of_points > 0
        )
);

-- ============================================
-- CHARGER CONNECTORS
-- Technical specifications of charging stations.
-- ============================================

CREATE TABLE public.charger_connectors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    charger_id UUID NOT NULL,

    connector_type TEXT NOT NULL,

    power_kw NUMERIC(8, 2),

    quantity INTEGER,

    current_type TEXT,

    CONSTRAINT charger_connectors_charger_fk
        FOREIGN KEY (charger_id)
        REFERENCES public.chargers(id)
        ON DELETE CASCADE,

    CONSTRAINT charger_connectors_type_check
        CHECK (LENGTH(TRIM(connector_type)) > 0),

    CONSTRAINT charger_connectors_power_check
        CHECK (
            power_kw IS NULL
            OR power_kw > 0
        ),

    CONSTRAINT charger_connectors_quantity_check
        CHECK (
            quantity IS NULL
            OR quantity > 0
        )
);

-- ============================================
-- RESERVATIONS
-- Internal simulated reservations only.
-- No communication with charging operators.
-- ============================================

CREATE TABLE public.reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    charger_id UUID NOT NULL,

    owner_token_hash TEXT NOT NULL,

    booking_reference TEXT NOT NULL UNIQUE,

    starts_at TIMESTAMPTZ NOT NULL,

    ends_at TIMESTAMPTZ NOT NULL,

    duration_hours SMALLINT NOT NULL,

    status TEXT NOT NULL DEFAULT 'confirmed',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    cancelled_at TIMESTAMPTZ,

    CONSTRAINT reservations_charger_fk
        FOREIGN KEY (charger_id)
        REFERENCES public.chargers(id)
        ON DELETE RESTRICT,

    CONSTRAINT reservations_duration_check
        CHECK (duration_hours BETWEEN 1 AND 6),

    CONSTRAINT reservations_time_order_check
        CHECK (ends_at > starts_at),

    CONSTRAINT reservations_duration_match_check
        CHECK (
            ends_at - starts_at =
            duration_hours * INTERVAL '1 hour'
        ),

    CONSTRAINT reservations_status_check
        CHECK (
            status IN ('confirmed', 'cancelled')
        ),

    CONSTRAINT reservations_owner_hash_check
        CHECK (
            owner_token_hash ~ '^[a-f0-9]{64}$'
        ),

    CONSTRAINT reservations_reference_check
        CHECK (
            booking_reference ~ '^GC-[A-Z0-9]{8}$'
        ),

    CONSTRAINT reservations_cancellation_check
        CHECK (
            (
                status = 'confirmed'
                AND cancelled_at IS NULL
            )
            OR
            (
                status = 'cancelled'
                AND cancelled_at IS NOT NULL
            )
        ),

    -- Prevent overlapping confirmed reservations.
    -- The [) range allows adjacent reservations.
    CONSTRAINT reservations_no_overlap
        EXCLUDE USING gist (
            charger_id WITH =,
            tstzrange(starts_at, ends_at, '[)') WITH &&
        )
        WHERE (status = 'confirmed')
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX chargers_city_idx
    ON public.chargers (city);

CREATE INDEX chargers_postcode_idx
    ON public.chargers (postcode);

CREATE INDEX chargers_coordinates_idx
    ON public.chargers (latitude, longitude);

CREATE INDEX charger_connectors_charger_idx
    ON public.charger_connectors (charger_id);

CREATE INDEX charger_connectors_type_idx
    ON public.charger_connectors (connector_type);

CREATE INDEX reservations_owner_idx
    ON public.reservations (
        owner_token_hash,
        starts_at DESC
    );

CREATE INDEX reservations_charger_time_idx
    ON public.reservations (
        charger_id,
        starts_at,
        ends_at
    )
    WHERE status = 'confirmed';

-- ============================================
-- RESERVATION TIME VALIDATION
-- Prevent new reservations starting in the past.
-- Existing historical reservations remain valid.
-- ============================================

CREATE FUNCTION public.validate_reservation_start()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.status = 'confirmed'
       AND NEW.starts_at < CURRENT_TIMESTAMP
    THEN
        RAISE EXCEPTION
            'Reservation cannot start in the past.'
            USING ERRCODE = '23514',
                  CONSTRAINT = 'reservations_future_start_check';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER reservations_validate_start
BEFORE INSERT OR UPDATE OF starts_at
ON public.reservations
FOR EACH ROW
EXECUTE FUNCTION public.validate_reservation_start();

-- ============================================
-- AUTOMATIC UPDATED_AT
-- ============================================

CREATE FUNCTION public.update_reservation_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();

    RETURN NEW;
END;
$$;

CREATE TRIGGER reservations_update_timestamp
BEFORE UPDATE
ON public.reservations
FOR EACH ROW
EXECUTE FUNCTION public.update_reservation_timestamp();

-- ============================================
-- ROW LEVEL SECURITY
-- Database access is managed by the backend.
-- No anonymous or public client access.
-- ============================================

ALTER TABLE public.chargers
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.charger_connectors
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reservations
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
    public.chargers,
    public.charger_connectors,
    public.reservations
FROM PUBLIC, anon, authenticated;

-- ============================================
-- DATABASE DOCUMENTATION
-- ============================================

COMMENT ON TABLE public.chargers IS
    'Real charging station metadata imported from Open Charge Map.';

COMMENT ON TABLE public.charger_connectors IS
    'Technical connector specifications associated with charging stations.';

COMMENT ON TABLE public.reservations IS
    'Internal simulated bookings. Reservations are never transmitted to charging station operators.';

COMMENT ON COLUMN public.reservations.owner_token_hash IS
    'SHA-256 hash of the anonymous reservation owner token.';

COMMENT ON COLUMN public.chargers.usage_cost IS
    'Informational pricing metadata supplied by the external data source.';

COMMENT ON CONSTRAINT reservations_no_overlap
ON public.reservations IS
    'Prevents overlapping confirmed reservations for the same charging station.';

COMMIT;
