import crypto from "crypto";
import { Pool } from "pg";
import {
  DEFAULT_SETTINGS,
  STARTER_CATALOG,
  STARTER_LEDGER,
  type CatalogSku,
  type LedgerRevision,
  type WorkspaceSettings,
} from "./catalog-data";
import {
  DEMO_WORKSPACE_ID,
  type AuditEvent,
  type DbUser,
  type ExtendedWorkspaceSettings,
} from "./db";
import type { UserRole } from "./rbac";

const globalForPg = globalThis as unknown as {
  __copyledgerPgPool?: Pool;
  __copyledgerPgInitialized?: boolean;
  __copyledgerPgUrl?: string;
};

export function isPostgresConfigured(): boolean {
  const url = (process.env.DATABASE_URL || "").trim().toLowerCase();
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

export function detectPostgresProvider(): string {
  const url = (process.env.DATABASE_URL || "").trim().toLowerCase();
  if (!url) return "none";
  if (url.includes("neon.tech")) return "postgres (neon)";
  if (url.includes("railway.app") || url.includes("rlwy.net")) return "postgres (railway)";
  if (url.includes("aivencloud.com")) return "postgres (aiven)";
  if (url.includes("rds.amazonaws.com")) return "postgres (rds)";
  return "postgres";
}

function getPool(): Pool {
  const url = (process.env.DATABASE_URL || "").trim();
  if (!url) {
    throw new Error("DATABASE_URL is not configured for PostgreSQL adapter.");
  }
  if (!globalForPg.__copyledgerPgPool || globalForPg.__copyledgerPgUrl !== url) {
    const needsSsl =
      url.includes("sslmode=require") ||
      url.includes("neon.tech") ||
      url.includes("aivencloud.com") ||
      url.includes("rds.amazonaws.com");
    globalForPg.__copyledgerPgPool = new Pool({
      connectionString: url,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
    globalForPg.__copyledgerPgUrl = url;
    globalForPg.__copyledgerPgInitialized = false;
  }
  return globalForPg.__copyledgerPgPool;
}

const SCHEMA_SQL = `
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
`;

async function ensureReady(): Promise<Pool> {
  const pool = getPool();
  if (!globalForPg.__copyledgerPgInitialized) {
    await pool.query(SCHEMA_SQL);
    await ensurePgWorkspaceSeeded(pool, DEMO_WORKSPACE_ID, "Hearth & Trail Supply", true);
    globalForPg.__copyledgerPgInitialized = true;
  }
  return pool;
}

async function ensurePgWorkspaceSeeded(
  pool: Pool,
  workspaceId: string,
  workspaceName: string,
  seedStarterData: boolean
): Promise<void> {
  const { rowCount } = await pool.query("SELECT id FROM workspaces WHERE id = $1", [workspaceId]);
  if (rowCount && rowCount > 0) return;

  await pool.query(
    "INSERT INTO workspaces (id, name, created_at) VALUES ($1, $2, NOW()) ON CONFLICT (id) DO NOTHING",
    [workspaceId, workspaceName]
  );

  await pool.query(
    `INSERT INTO workspace_settings
      (workspace_id, tone_preset, banned_buzzwords, brand_notes, rules_json, shopify_domain, shopify_dry_run, updated_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, '', TRUE, NOW())
     ON CONFLICT (workspace_id) DO NOTHING`,
    [
      workspaceId,
      DEFAULT_SETTINGS.tonePreset,
      DEFAULT_SETTINGS.bannedBuzzwords,
      DEFAULT_SETTINGS.brandNotes,
      JSON.stringify(DEFAULT_SETTINGS.rules),
    ]
  );

  if (!seedStarterData) return;

  for (const item of STARTER_CATALOG) {
    await pool.query(
      `INSERT INTO catalog_skus
        (workspace_id, sku, product_name, title, category, price, target_audience, keyword, tags_json,
         original_description, current_description, meta_description, updated_at, last_author, spec_drift_warning)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (workspace_id, sku) DO NOTHING`,
      [
        workspaceId,
        item.sku,
        item.productName,
        item.title,
        item.category,
        item.price,
        item.targetAudience,
        item.keyword,
        JSON.stringify(item.tags),
        item.originalDescription,
        item.currentDescription,
        item.metaDescription,
        item.updatedAt,
        item.lastAuthor,
        item.specDriftWarning,
      ]
    );
  }

  for (const rev of STARTER_LEDGER) {
    const revId = workspaceId === DEMO_WORKSPACE_ID ? rev.id : `${workspaceId}_${rev.id}`;
    await pool.query(
      `INSERT INTO ledger_revisions
        (id, workspace_id, sku, product_name, author, author_id, timestamp, mode, summary,
         before_json, after_json, added_facts_json, dropped_facts_json, added_promises_json,
         banned_hits_json, safe, rolled_back)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,'[]'::jsonb,$15,$16)
       ON CONFLICT (id) DO NOTHING`,
      [
        revId,
        workspaceId,
        rev.sku,
        rev.productName,
        rev.author,
        "usr_demo_store",
        rev.timestamp,
        rev.mode,
        rev.summary,
        JSON.stringify(rev.before),
        JSON.stringify(rev.after),
        JSON.stringify(rev.addedFacts),
        JSON.stringify(rev.droppedFacts),
        JSON.stringify(rev.addedPromises),
        rev.safe,
        Boolean(rev.rolledBack),
      ]
    );
  }
}

export async function pgHealthCheck(): Promise<{ ok: boolean; driver: string }> {
  try {
    const pool = await ensureReady();
    await pool.query("SELECT 1");
    return { ok: true, driver: detectPostgresProvider() };
  } catch {
    return { ok: false, driver: detectPostgresProvider() };
  }
}

function mapUserRow(r: Record<string, unknown>): DbUser {
  return {
    id: String(r.id),
    workspaceId: String(r.workspace_id),
    email: String(r.email),
    name: String(r.name),
    storeName: String(r.store_name),
    role: r.role as UserRole,
    passwordHash: String(r.password_hash),
    isDemo: Boolean(r.is_demo),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

export async function pgFindUserByEmail(email: string): Promise<DbUser | null> {
  const pool = await ensureReady();
  const { rows } = await pool.query("SELECT * FROM users WHERE LOWER(email) = LOWER($1)", [
    email.trim(),
  ]);
  return rows[0] ? mapUserRow(rows[0] as Record<string, unknown>) : null;
}

export async function pgFindUserById(id: string): Promise<DbUser | null> {
  const pool = await ensureReady();
  const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [id]);
  return rows[0] ? mapUserRow(rows[0] as Record<string, unknown>) : null;
}

export async function pgUpdateUserRole(userId: string, role: UserRole): Promise<DbUser | null> {
  const pool = await ensureReady();
  await pool.query("UPDATE users SET role = $1 WHERE id = $2", [role, userId]);
  return pgFindUserById(userId);
}

export async function pgWorkspaceIdForUser(user: {
  id: string;
  isDemo?: boolean;
  role?: UserRole;
}): Promise<string> {
  if (user.isDemo || user.id === "usr_demo_store" || user.id === "usr_admin_env") {
    return DEMO_WORKSPACE_ID;
  }
  const found = await pgFindUserById(user.id);
  return found?.workspaceId || DEMO_WORKSPACE_ID;
}

export async function pgListAllUsers(): Promise<DbUser[]> {
  const pool = await ensureReady();
  const { rows } = await pool.query("SELECT * FROM users ORDER BY created_at DESC");
  return rows.map((r) => mapUserRow(r as Record<string, unknown>));
}

export async function pgUpsertUser(user: DbUser): Promise<void> {
  const pool = await ensureReady();
  await ensurePgWorkspaceSeeded(
    pool,
    user.workspaceId,
    user.storeName,
    user.workspaceId === DEMO_WORKSPACE_ID
  );
  await pool.query(
    `INSERT INTO users (id, workspace_id, email, name, store_name, role, password_hash, is_demo, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (email) DO UPDATE SET
       id = EXCLUDED.id,
       workspace_id = EXCLUDED.workspace_id,
       name = EXCLUDED.name,
       store_name = EXCLUDED.store_name,
       role = EXCLUDED.role,
       password_hash = EXCLUDED.password_hash,
       is_demo = EXCLUDED.is_demo`,
    [
      user.id,
      user.workspaceId,
      user.email.toLowerCase(),
      user.name,
      user.storeName,
      user.role,
      user.passwordHash,
      user.isDemo,
      user.createdAt,
    ]
  );
}

function mapCatalogRow(r: Record<string, unknown>): CatalogSku {
  return {
    sku: String(r.sku),
    productName: String(r.product_name),
    title: String(r.title),
    category: String(r.category),
    price: String(r.price),
    targetAudience: String(r.target_audience),
    keyword: String(r.keyword),
    tags: Array.isArray(r.tags_json) ? (r.tags_json as string[]) : [],
    originalDescription: String(r.original_description),
    currentDescription: String(r.current_description),
    metaDescription: String(r.meta_description),
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    lastAuthor: String(r.last_author),
    specDriftWarning: Boolean(r.spec_drift_warning),
  };
}

export async function pgListCatalogSkus(workspaceId: string): Promise<CatalogSku[]> {
  const pool = await ensureReady();
  const { rows } = await pool.query(
    "SELECT * FROM catalog_skus WHERE workspace_id = $1 ORDER BY updated_at DESC, sku ASC",
    [workspaceId]
  );
  return rows.map((r) => mapCatalogRow(r as Record<string, unknown>));
}

export async function pgGetCatalogSku(
  workspaceId: string,
  sku: string
): Promise<CatalogSku | null> {
  const pool = await ensureReady();
  const { rows } = await pool.query(
    "SELECT * FROM catalog_skus WHERE workspace_id = $1 AND sku = $2",
    [workspaceId, sku]
  );
  return rows[0] ? mapCatalogRow(rows[0] as Record<string, unknown>) : null;
}

export async function pgUpsertCatalogSku(workspaceId: string, item: CatalogSku): Promise<void> {
  const pool = await ensureReady();
  await pool.query(
    `INSERT INTO catalog_skus
      (workspace_id, sku, product_name, title, category, price, target_audience, keyword, tags_json,
       original_description, current_description, meta_description, updated_at, last_author, spec_drift_warning)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15)
     ON CONFLICT (workspace_id, sku) DO UPDATE SET
       product_name = EXCLUDED.product_name,
       title = EXCLUDED.title,
       category = EXCLUDED.category,
       price = EXCLUDED.price,
       target_audience = EXCLUDED.target_audience,
       keyword = EXCLUDED.keyword,
       tags_json = EXCLUDED.tags_json,
       original_description = EXCLUDED.original_description,
       current_description = EXCLUDED.current_description,
       meta_description = EXCLUDED.meta_description,
       updated_at = EXCLUDED.updated_at,
       last_author = EXCLUDED.last_author,
       spec_drift_warning = EXCLUDED.spec_drift_warning`,
    [
      workspaceId,
      item.sku,
      item.productName,
      item.title,
      item.category,
      item.price,
      item.targetAudience,
      item.keyword,
      JSON.stringify(item.tags),
      item.originalDescription,
      item.currentDescription,
      item.metaDescription,
      item.updatedAt,
      item.lastAuthor,
      item.specDriftWarning,
    ]
  );
}

export async function pgDeleteCatalogSku(workspaceId: string, sku: string): Promise<boolean> {
  const pool = await ensureReady();
  const res = await pool.query("DELETE FROM catalog_skus WHERE workspace_id = $1 AND sku = $2", [
    workspaceId,
    sku,
  ]);
  return Boolean(res.rowCount && res.rowCount > 0);
}

export async function pgListLedgerRevisions(workspaceId: string): Promise<LedgerRevision[]> {
  const pool = await ensureReady();
  const { rows } = await pool.query(
    "SELECT * FROM ledger_revisions WHERE workspace_id = $1 ORDER BY timestamp DESC",
    [workspaceId]
  );
  return rows.map((raw) => mapPgLedgerRow(raw as Record<string, unknown>));
}

function mapPgLedgerRow(r: Record<string, unknown>): LedgerRevision {
  return {
    id: String(r.id),
    sku: String(r.sku),
    productName: String(r.product_name),
    author: String(r.author),
    timestamp: r.timestamp instanceof Date ? r.timestamp.toISOString() : String(r.timestamp),
    mode: String(r.mode) as LedgerRevision["mode"],
    summary: String(r.summary),
    before: r.before_json as LedgerRevision["before"],
    after: r.after_json as LedgerRevision["after"],
    addedFacts: Array.isArray(r.added_facts_json) ? (r.added_facts_json as string[]) : [],
    droppedFacts: Array.isArray(r.dropped_facts_json) ? (r.dropped_facts_json as string[]) : [],
    addedPromises: Array.isArray(r.added_promises_json) ? (r.added_promises_json as string[]) : [],
    bannedHits: Array.isArray(r.banned_hits_json) ? (r.banned_hits_json as string[]) : [],
    safe: Boolean(r.safe),
    rolledBack: Boolean(r.rolled_back),
  };
}

export async function pgGetLedgerRevision(
  workspaceId: string,
  id: string
): Promise<LedgerRevision | null> {
  const pool = await ensureReady();
  const { rows } = await pool.query(
    "SELECT * FROM ledger_revisions WHERE workspace_id = $1 AND id = $2",
    [workspaceId, id]
  );
  return rows[0] ? mapPgLedgerRow(rows[0] as Record<string, unknown>) : null;
}

export async function pgMarkLedgerRolledBack(workspaceId: string, id: string): Promise<void> {
  const pool = await ensureReady();
  await pool.query(
    "UPDATE ledger_revisions SET rolled_back = TRUE WHERE workspace_id = $1 AND id = $2",
    [workspaceId, id]
  );
}

export async function pgInsertLedgerRevision(
  workspaceId: string,
  rev: LedgerRevision,
  authorId: string
): Promise<void> {
  const pool = await ensureReady();
  await pool.query(
    `INSERT INTO ledger_revisions
      (id, workspace_id, sku, product_name, author, author_id, timestamp, mode, summary,
       before_json, after_json, added_facts_json, dropped_facts_json, added_promises_json,
       banned_hits_json, safe, rolled_back)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16,$17)`,
    [
      rev.id,
      workspaceId,
      rev.sku,
      rev.productName,
      rev.author,
      authorId,
      rev.timestamp,
      rev.mode,
      rev.summary,
      JSON.stringify(rev.before),
      JSON.stringify(rev.after),
      JSON.stringify(rev.addedFacts),
      JSON.stringify(rev.droppedFacts),
      JSON.stringify(rev.addedPromises),
      JSON.stringify(rev.bannedHits ?? []),
      rev.safe,
      Boolean(rev.rolledBack),
    ]
  );
}

export async function pgGetWorkspaceSettings(
  workspaceId: string
): Promise<ExtendedWorkspaceSettings> {
  const pool = await ensureReady();
  const { rows } = await pool.query("SELECT * FROM workspace_settings WHERE workspace_id = $1", [
    workspaceId,
  ]);
  if (!rows[0]) {
    return { ...DEFAULT_SETTINGS, shopifyDomain: "", shopifyDryRun: true };
  }
  const r = rows[0] as Record<string, unknown>;
  return {
    tonePreset: String(r.tone_preset) as WorkspaceSettings["tonePreset"],
    bannedBuzzwords: String(r.banned_buzzwords),
    brandNotes: String(r.brand_notes),
    rules: (r.rules_json as WorkspaceSettings["rules"]) ?? DEFAULT_SETTINGS.rules,
    shopifyDomain: String(r.shopify_domain ?? ""),
    shopifyDryRun: Boolean(r.shopify_dry_run ?? true),
  };
}

export async function pgSaveWorkspaceSettings(
  workspaceId: string,
  settings: ExtendedWorkspaceSettings
): Promise<void> {
  const pool = await ensureReady();
  await pool.query(
    `INSERT INTO workspace_settings
      (workspace_id, tone_preset, banned_buzzwords, brand_notes, rules_json, shopify_domain, shopify_dry_run, updated_at)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,NOW())
     ON CONFLICT (workspace_id) DO UPDATE SET
       tone_preset = EXCLUDED.tone_preset,
       banned_buzzwords = EXCLUDED.banned_buzzwords,
       brand_notes = EXCLUDED.brand_notes,
       rules_json = EXCLUDED.rules_json,
       shopify_domain = EXCLUDED.shopify_domain,
       shopify_dry_run = EXCLUDED.shopify_dry_run,
       updated_at = NOW()`,
    [
      workspaceId,
      settings.tonePreset,
      settings.bannedBuzzwords,
      settings.brandNotes,
      JSON.stringify(settings.rules),
      settings.shopifyDomain ?? "",
      settings.shopifyDryRun !== false,
    ]
  );
}

export async function pgResetWorkspaceCatalog(workspaceId: string): Promise<void> {
  const pool = await ensureReady();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM catalog_skus WHERE workspace_id = $1", [workspaceId]);
    await client.query("DELETE FROM ledger_revisions WHERE workspace_id = $1", [workspaceId]);
    await client.query("DELETE FROM workspace_settings WHERE workspace_id = $1", [workspaceId]);
    await client.query("DELETE FROM workspaces WHERE id = $1", [workspaceId]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  await ensurePgWorkspaceSeeded(pool, workspaceId, "Hearth & Trail Supply", true);
}

export async function pgLogAuditEvent(params: {
  workspaceId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  target: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const pool = await ensureReady();
  await pool.query(
    `INSERT INTO audit_events (id, workspace_id, actor_id, actor_email, action, target, metadata_json, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,NOW())`,
    [
      `evt_${crypto.randomBytes(6).toString("hex")}`,
      params.workspaceId,
      params.actorId,
      params.actorEmail,
      params.action,
      params.target,
      JSON.stringify(params.metadata ?? {}),
    ]
  );
}

export async function pgListAuditEvents(workspaceId: string, limit = 50): Promise<AuditEvent[]> {
  const pool = await ensureReady();
  const { rows } = await pool.query(
    "SELECT * FROM audit_events WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT $2",
    [workspaceId, limit]
  );
  return rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    return {
      id: String(r.id),
      workspaceId: String(r.workspace_id),
      actorId: String(r.actor_id),
      actorEmail: String(r.actor_email),
      action: String(r.action),
      target: String(r.target),
      metadata: (r.metadata_json as Record<string, unknown>) ?? {},
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    };
  });
}
