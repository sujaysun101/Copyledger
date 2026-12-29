-- Copyledger PostgreSQL schema (compatible with Neon, Railway Postgres, Aiven, RDS, and local Postgres)
-- Apply manually with: psql "$DATABASE_URL" -f db/migrations/001_init_postgres.sql

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  store_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  password_hash TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_workspace ON users(workspace_id);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(LOWER(email));

CREATE TABLE IF NOT EXISTS catalog_skus (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  price TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  keyword TEXT NOT NULL,
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  original_description TEXT NOT NULL,
  current_description TEXT NOT NULL,
  meta_description TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_author TEXT NOT NULL,
  spec_drift_warning BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (workspace_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_catalog_updated ON catalog_skus(workspace_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ledger_revisions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  author TEXT NOT NULL,
  author_id TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  mode TEXT NOT NULL CHECK (mode IN ('ai', 'deterministic', 'rollback', 'import')),
  summary TEXT NOT NULL,
  before_json JSONB NOT NULL,
  after_json JSONB NOT NULL,
  added_facts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  dropped_facts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  added_promises_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  banned_hits_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  safe BOOLEAN NOT NULL DEFAULT TRUE,
  rolled_back BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_ledger_workspace_ts ON ledger_revisions(workspace_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS workspace_settings (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  tone_preset TEXT NOT NULL,
  banned_buzzwords TEXT NOT NULL,
  brand_notes TEXT NOT NULL,
  rules_json JSONB NOT NULL,
  shopify_domain TEXT NOT NULL DEFAULT '',
  shopify_dry_run BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_workspace_ts ON audit_events(workspace_id, created_at DESC);
