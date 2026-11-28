
BEGIN;

-- ============================================
-- GREENCHARGE UK
-- Migration 004: Backend Permissions
-- ============================================

-- Create a dedicated backend role.
-- Password is configured separately.

CREATE ROLE greencharge_app
  WITH
    LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS
    NOINHERIT;

-- ============================================
-- DATABASE AND SCHEMA ACCESS
-- ============================================

GRANT CONNECT
  ON DATABASE postgres
  TO greencharge_app;

GRANT USAGE
  ON SCHEMA public
  TO greencharge_app;

GRANT USAGE
  ON SCHEMA extensions
  TO greencharge_app;

-- ============================================
-- REMOVE UNNECESSARY PERMISSIONS
-- ============================================

REVOKE ALL PRIVILEGES
  ON TABLE
    public.chargers,
    public.charger_connectors,
    public.reservations
  FROM greencharge_app;

REVOKE ALL PRIVILEGES
  ON TABLE
    public.chargers,
    public.charger_connectors,
    public.reservations
  FROM PUBLIC, anon, authenticated;

-- ============================================
-- CHARGER CATALOGUE: READ ONLY
-- ============================================

GRANT SELECT
  ON TABLE public.chargers
  TO greencharge_app;

GRANT SELECT
  ON TABLE public.charger_connectors
  TO greencharge_app;

-- ============================================
-- RESERVATION PERMISSIONS
-- ============================================

GRANT SELECT
  ON TABLE public.reservations
  TO greencharge_app;

GRANT INSERT (
  charger_id,
  owner_token_hash,
  booking_reference,
  starts_at,
  ends_at,
  duration_hours,
  status
)
  ON TABLE public.reservations
  TO greencharge_app;

GRANT UPDATE (
  status,
  cancelled_at,
  updated_at
)
  ON TABLE public.reservations
  TO greencharge_app;

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================

ALTER TABLE public.chargers
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.charger_connectors
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reservations
  ENABLE ROW LEVEL SECURITY;

-- ============================================
-- CHARGER POLICIES
-- ============================================

CREATE POLICY greencharge_chargers_select
  ON public.chargers
  FOR SELECT
  TO greencharge_app
  USING (true);

CREATE POLICY greencharge_connectors_select
  ON public.charger_connectors
  FOR SELECT
  TO greencharge_app
  USING (true);

-- ============================================
-- RESERVATION POLICIES
-- ============================================

CREATE POLICY greencharge_reservations_select
  ON public.reservations
  FOR SELECT
  TO greencharge_app
  USING (true);

CREATE POLICY greencharge_reservations_insert
  ON public.reservations
  FOR INSERT
  TO greencharge_app
  WITH CHECK (
    status = 'confirmed'
    AND cancelled_at IS NULL
    AND starts_at > CURRENT_TIMESTAMP
  );

CREATE POLICY greencharge_reservations_cancel
  ON public.reservations
  FOR UPDATE
  TO greencharge_app
  USING (
    status = 'confirmed'
    AND starts_at > CURRENT_TIMESTAMP
  )
  WITH CHECK (
    status = 'cancelled'
    AND cancelled_at IS NOT NULL
  );

-- ============================================
-- ROLE CONFIGURATION
-- ============================================

ALTER ROLE greencharge_app
  SET search_path = public, extensions;

ALTER ROLE greencharge_app
  SET statement_timeout = '10s';

ALTER ROLE greencharge_app
  SET lock_timeout = '5s';

ALTER ROLE greencharge_app
  SET idle_in_transaction_session_timeout = '15s';

COMMIT;
