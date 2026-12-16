-- Standalone Supabase migration script for grantpilot.
-- Run in Supabase SQL Editor or apply via Supabase MCP.
-- Required server env vars:
--   SUPABASE_URL, SUPABASE_API_KEY, GRANTPILOT_SERVER_DB_SECRET

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS grantpilot_internal;
REVOKE ALL ON SCHEMA grantpilot_internal FROM PUBLIC;
GRANT USAGE ON SCHEMA grantpilot_internal TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS grantpilot_internal.app_config (
  key text PRIMARY KEY,
  secret_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE grantpilot_internal.app_config FROM PUBLIC, anon, authenticated;
ALTER TABLE grantpilot_internal.app_config ENABLE ROW LEVEL SECURITY;

-- Set server secret hash (lowercase hex SHA-256 of GRANTPILOT_SERVER_DB_SECRET):
-- INSERT INTO grantpilot_internal.app_config (key, secret_hash)
-- VALUES ('server_secret', '<SHA256_HEX>')
-- ON CONFLICT (key) DO UPDATE SET secret_hash = EXCLUDED.secret_hash, updated_at = now();

CREATE OR REPLACE FUNCTION grantpilot_internal.verify_server_secret()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  provided text;
  expected_hash text;
BEGIN
  provided := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-grantpilot-server-secret', '');
  IF provided = '' THEN
    RETURN false;
  END IF;
  SELECT secret_hash INTO expected_hash
  FROM grantpilot_internal.app_config
  WHERE key = 'server_secret'
  LIMIT 1;
  IF expected_hash IS NULL THEN
    RETURN false;
  END IF;
  RETURN encode(extensions.digest(convert_to(provided, 'UTF8'), 'sha256'), 'hex') = expected_hash;
END;
$$;

REVOKE ALL ON FUNCTION grantpilot_internal.verify_server_secret() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION grantpilot_internal.verify_server_secret() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.grantpilot_workspaces (
  id text PRIMARY KEY,
  version int NOT NULL DEFAULT 1,
  active_call_id text,
  window_mode text NOT NULL DEFAULT 'trailing_3x365',
  company_profile jsonb NOT NULL,
  budget_lines jsonb NOT NULL,
  cfo_signoff jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.grantpilot_calls (
  id text NOT NULL,
  workspace_id text NOT NULL REFERENCES public.grantpilot_workspaces(id) ON DELETE CASCADE,
  title text NOT NULL,
  authority text NOT NULL,
  program_code text NOT NULL,
  raw_call_text text NOT NULL,
  rules jsonb NOT NULL,
  clauses jsonb NOT NULL,
  analysis_source text NOT NULL DEFAULT 'deterministic',
  analysis_provider text NOT NULL DEFAULT 'deterministic',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.grantpilot_aid_ledger (
  id text NOT NULL,
  workspace_id text NOT NULL REFERENCES public.grantpilot_workspaces(id) ON DELETE CASCADE,
  program_name text NOT NULL,
  authority text NOT NULL,
  entity_name text NOT NULL,
  entity_scope text NOT NULL DEFAULT 'applicant',
  award_date text NOT NULL,
  amount_cents bigint NOT NULL,
  status text NOT NULL DEFAULT 'AWARDED',
  reference_number text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.grantpilot_audit_log (
  id text NOT NULL,
  workspace_id text NOT NULL REFERENCES public.grantpilot_workspaces(id) ON DELETE CASCADE,
  actor text NOT NULL,
  action text NOT NULL,
  target_id text NOT NULL DEFAULT '',
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.grantpilot_outbox (
  id text NOT NULL,
  workspace_id text NOT NULL REFERENCES public.grantpilot_workspaces(id) ON DELETE CASCADE,
  channel text NOT NULL,
  recipient text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'QUEUED',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.grantpilot_rate_limits (
  ip text NOT NULL,
  window_start bigint NOT NULL,
  count int NOT NULL DEFAULT 1,
  PRIMARY KEY (ip, window_start)
);

ALTER TABLE public.grantpilot_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grantpilot_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grantpilot_aid_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grantpilot_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grantpilot_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grantpilot_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS grantpilot_workspaces_policy ON public.grantpilot_workspaces;
CREATE POLICY grantpilot_workspaces_policy ON public.grantpilot_workspaces
  FOR ALL USING (grantpilot_internal.verify_server_secret())
  WITH CHECK (grantpilot_internal.verify_server_secret());

DROP POLICY IF EXISTS grantpilot_calls_policy ON public.grantpilot_calls;
CREATE POLICY grantpilot_calls_policy ON public.grantpilot_calls
  FOR ALL USING (grantpilot_internal.verify_server_secret())
  WITH CHECK (grantpilot_internal.verify_server_secret());

DROP POLICY IF EXISTS grantpilot_aid_ledger_policy ON public.grantpilot_aid_ledger;
CREATE POLICY grantpilot_aid_ledger_policy ON public.grantpilot_aid_ledger
  FOR ALL USING (grantpilot_internal.verify_server_secret())
  WITH CHECK (grantpilot_internal.verify_server_secret());

DROP POLICY IF EXISTS grantpilot_audit_log_policy ON public.grantpilot_audit_log;
CREATE POLICY grantpilot_audit_log_policy ON public.grantpilot_audit_log
  FOR ALL USING (grantpilot_internal.verify_server_secret())
  WITH CHECK (grantpilot_internal.verify_server_secret());

DROP POLICY IF EXISTS grantpilot_outbox_policy ON public.grantpilot_outbox;
CREATE POLICY grantpilot_outbox_policy ON public.grantpilot_outbox
  FOR ALL USING (grantpilot_internal.verify_server_secret())
  WITH CHECK (grantpilot_internal.verify_server_secret());

DROP POLICY IF EXISTS grantpilot_rate_limits_policy ON public.grantpilot_rate_limits;
CREATE POLICY grantpilot_rate_limits_policy ON public.grantpilot_rate_limits
  FOR ALL USING (grantpilot_internal.verify_server_secret())
  WITH CHECK (grantpilot_internal.verify_server_secret());
