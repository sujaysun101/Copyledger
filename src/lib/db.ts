import fs from "fs";
import path from "path";
import os from "os";
import { DatabaseSync } from "node:sqlite";
import crypto from "crypto";
import {
  DEFAULT_SETTINGS,
  STARTER_CATALOG,
  STARTER_LEDGER,
  type CatalogSku,
  type LedgerRevision,
  type WorkspaceSettings,
} from "./catalog-data";
import type { UserRole } from "./rbac";

export interface DbUser {
  id: string;
  workspaceId: string;
  email: string;
  name: string;
  storeName: string;
  role: UserRole;
  passwordHash: string;
  isDemo: boolean;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  workspaceId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  target: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export const DEMO_WORKSPACE_ID = "ws_demo";

const globalForDb = globalThis as unknown as {
  __copyledgerSqlite?: DatabaseSync;
  __copyledgerDbPath?: string;
};

function resolveDbPath(): string {
  const configured = (process.env.COPYLEDGER_DB_PATH || "").trim();
  if (configured) return configured;

  const localDir = path.join(process.cwd(), "data");
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return path.join(localDir, "copyledger.sqlite");
  } catch {
    // Fallback for read-only serverless filesystems (e.g., Vercel)
    return path.join(os.tmpdir(), "copyledger.sqlite");
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      store_name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_users_workspace ON users(workspace_id);

    CREATE TABLE IF NOT EXISTS catalog_skus (
      workspace_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      price TEXT NOT NULL,
      target_audience TEXT NOT NULL,
      keyword TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      original_description TEXT NOT NULL,
      current_description TEXT NOT NULL,
      meta_description TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_author TEXT NOT NULL,
      spec_drift_warning INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (workspace_id, sku),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_catalog_updated ON catalog_skus(workspace_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS ledger_revisions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      author TEXT NOT NULL,
      author_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      mode TEXT NOT NULL,
      summary TEXT NOT NULL,
      before_json TEXT NOT NULL,
      after_json TEXT NOT NULL,
      added_facts_json TEXT NOT NULL,
      dropped_facts_json TEXT NOT NULL,
      added_promises_json TEXT NOT NULL,
      banned_hits_json TEXT NOT NULL DEFAULT '[]',
      safe INTEGER NOT NULL DEFAULT 1,
      rolled_back INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ledger_workspace_ts ON ledger_revisions(workspace_id, timestamp DESC);

    CREATE TABLE IF NOT EXISTS workspace_settings (
      workspace_id TEXT PRIMARY KEY,
      tone_preset TEXT NOT NULL,
      banned_buzzwords TEXT NOT NULL,
      brand_notes TEXT NOT NULL,
      rules_json TEXT NOT NULL,
      shopify_domain TEXT NOT NULL DEFAULT '',
      shopify_dry_run INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      metadata_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_audit_workspace_ts ON audit_events(workspace_id, created_at DESC);
  `);
}

export function ensureWorkspaceSeeded(
  db: DatabaseSync,
  workspaceId: string,
  workspaceName: string,
  seedStarterData = true
): void {
  const existing = db
    .prepare("SELECT id FROM workspaces WHERE id = ?")
    .get(workspaceId) as { id: string } | undefined;

  if (!existing) {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO workspaces (id, name, created_at) VALUES (?, ?, ?)").run(
      workspaceId,
      workspaceName,
      now
    );

    db.prepare(
      `INSERT OR IGNORE INTO workspace_settings
        (workspace_id, tone_preset, banned_buzzwords, brand_notes, rules_json, shopify_domain, shopify_dry_run, updated_at)
       VALUES (?, ?, ?, ?, ?, '', 1, ?)`
    ).run(
      workspaceId,
      DEFAULT_SETTINGS.tonePreset,
      DEFAULT_SETTINGS.bannedBuzzwords,
      DEFAULT_SETTINGS.brandNotes,
      JSON.stringify(DEFAULT_SETTINGS.rules),
      now
    );

    if (seedStarterData) {
      const insertSku = db.prepare(
        `INSERT OR IGNORE INTO catalog_skus
          (workspace_id, sku, product_name, title, category, price, target_audience, keyword, tags_json,
           original_description, current_description, meta_description, updated_at, last_author, spec_drift_warning)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of STARTER_CATALOG) {
        insertSku.run(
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
          item.specDriftWarning ? 1 : 0
        );
      }

      const insertRev = db.prepare(
        `INSERT OR IGNORE INTO ledger_revisions
          (id, workspace_id, sku, product_name, author, author_id, timestamp, mode, summary,
           before_json, after_json, added_facts_json, dropped_facts_json, added_promises_json,
           banned_hits_json, safe, rolled_back)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
      );
      for (const rev of STARTER_LEDGER) {
        // Namespace revision ID per workspace so multiple workspaces don't collide on PK
        const revId = workspaceId === DEMO_WORKSPACE_ID ? rev.id : `${workspaceId}_${rev.id}`;
        insertRev.run(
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
          rev.safe ? 1 : 0,
          rev.rolledBack ? 1 : 0
        );
      }
    }
  }
}

export function getDb(): DatabaseSync {
  const dbPath = resolveDbPath();
  if (!globalForDb.__copyledgerSqlite || globalForDb.__copyledgerDbPath !== dbPath) {
    const db = new DatabaseSync(dbPath);
    initSchema(db);
    ensureWorkspaceSeeded(db, DEMO_WORKSPACE_ID, "Hearth & Trail Supply", true);
    globalForDb.__copyledgerSqlite = db;
    globalForDb.__copyledgerDbPath = dbPath;
  }
  return globalForDb.__copyledgerSqlite;
}

export function getDbInfo(): { path: string; ok: boolean; driver: string } {
  const dbPath = resolveDbPath();
  try {
    const db = getDb();
    db.prepare("SELECT 1").get();
    return { path: dbPath, ok: true, driver: "node:sqlite" };
  } catch {
    return { path: dbPath, ok: false, driver: "node:sqlite" };
  }
}

export function logAuditEvent(params: {
  workspaceId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  target: string;
  metadata?: Record<string, unknown>;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_events (id, workspace_id, actor_id, actor_email, action, target, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `evt_${crypto.randomBytes(6).toString("hex")}`,
    params.workspaceId,
    params.actorId,
    params.actorEmail,
    params.action,
    params.target,
    JSON.stringify(params.metadata ?? {}),
    new Date().toISOString()
  );
}

export function listAuditEvents(workspaceId: string, limit = 50): AuditEvent[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, workspace_id, actor_id, actor_email, action, target, metadata_json, created_at
       FROM audit_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?`
    )
    .all(workspaceId, limit) as Array<{
    id: string;
    workspace_id: string;
    actor_id: string;
    actor_email: string;
    action: string;
    target: string;
    metadata_json: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    workspaceId: r.workspace_id,
    actorId: r.actor_id,
    actorEmail: r.actor_email,
    action: r.action,
    target: r.target,
    metadata: safeJsonParse<Record<string, unknown>>(r.metadata_json, {}),
    createdAt: r.created_at,
  }));
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function workspaceIdForUser(user: { id: string; isDemo?: boolean; role?: UserRole }): string {
  // Demo store shares ws_demo; env-seeded admin manages ws_demo so they can approve rollbacks there.
  if (user.isDemo || user.id === "usr_demo_store" || user.id === "usr_admin_env") {
    return DEMO_WORKSPACE_ID;
  }
  const db = getDb();
  const row = db
    .prepare("SELECT workspace_id FROM users WHERE id = ?")
    .get(user.id) as { workspace_id: string } | undefined;
  return row?.workspace_id || DEMO_WORKSPACE_ID;
}

// --- Users ---

function mapDbUser(r: Record<string, unknown>): DbUser {
  return {
    id: String(r.id),
    workspaceId: String(r.workspace_id),
    email: String(r.email),
    name: String(r.name),
    storeName: String(r.store_name),
    role: r.role as UserRole,
    passwordHash: String(r.password_hash),
    isDemo: Number(r.is_demo) === 1,
    createdAt: String(r.created_at),
  };
}

export function findUserByEmail(email: string): DbUser | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE lower(email) = lower(?)")
    .get(email.trim()) as Record<string, unknown> | undefined;
  return row ? mapDbUser(row) : null;
}

export function findUserById(id: string): DbUser | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapDbUser(row) : null;
}

export function listAllUsers(): DbUser[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM users ORDER BY created_at DESC")
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapDbUser);
}

export function upsertUser(user: DbUser): void {
  const db = getDb();
  ensureWorkspaceSeeded(
    db,
    user.workspaceId,
    user.storeName,
    user.workspaceId === DEMO_WORKSPACE_ID
  );
  db.prepare(
    `INSERT INTO users (id, workspace_id, email, name, store_name, role, password_hash, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET
       id = excluded.id,
       workspace_id = excluded.workspace_id,
       name = excluded.name,
       store_name = excluded.store_name,
       role = excluded.role,
       password_hash = excluded.password_hash,
       is_demo = excluded.is_demo`
  ).run(
    user.id,
    user.workspaceId,
    user.email.toLowerCase(),
    user.name,
    user.storeName,
    user.role,
    user.passwordHash,
    user.isDemo ? 1 : 0,
    user.createdAt
  );
}

export function updateUserRole(userId: string, role: UserRole): DbUser | null {
  const db = getDb();
  db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, userId);
  return findUserById(userId);
}

// --- Catalog ---

function mapCatalogRow(r: Record<string, unknown>): CatalogSku {
  return {
    sku: String(r.sku),
    productName: String(r.product_name),
    title: String(r.title),
    category: String(r.category),
    price: String(r.price),
    targetAudience: String(r.target_audience),
    keyword: String(r.keyword),
    tags: safeJsonParse<string[]>(String(r.tags_json), []),
    originalDescription: String(r.original_description),
    currentDescription: String(r.current_description),
    metaDescription: String(r.meta_description),
    updatedAt: String(r.updated_at),
    lastAuthor: String(r.last_author),
    specDriftWarning: Number(r.spec_drift_warning) === 1,
  };
}

export function listCatalogSkus(workspaceId: string): CatalogSku[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM catalog_skus WHERE workspace_id = ? ORDER BY updated_at DESC, sku ASC")
    .all(workspaceId) as Array<Record<string, unknown>>;
  return rows.map(mapCatalogRow);
}

export function getCatalogSku(workspaceId: string, sku: string): CatalogSku | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM catalog_skus WHERE workspace_id = ? AND sku = ?")
    .get(workspaceId, sku) as Record<string, unknown> | undefined;
  return row ? mapCatalogRow(row) : null;
}

export function upsertCatalogSku(workspaceId: string, item: CatalogSku): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO catalog_skus
      (workspace_id, sku, product_name, title, category, price, target_audience, keyword, tags_json,
       original_description, current_description, meta_description, updated_at, last_author, spec_drift_warning)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workspace_id, sku) DO UPDATE SET
       product_name = excluded.product_name,
       title = excluded.title,
       category = excluded.category,
       price = excluded.price,
       target_audience = excluded.target_audience,
       keyword = excluded.keyword,
       tags_json = excluded.tags_json,
       original_description = excluded.original_description,
       current_description = excluded.current_description,
       meta_description = excluded.meta_description,
       updated_at = excluded.updated_at,
       last_author = excluded.last_author,
       spec_drift_warning = excluded.spec_drift_warning`
  ).run(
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
    item.specDriftWarning ? 1 : 0
  );
}

export function deleteCatalogSku(workspaceId: string, sku: string): boolean {
  const db = getDb();
  const result = db
    .prepare("DELETE FROM catalog_skus WHERE workspace_id = ? AND sku = ?")
    .run(workspaceId, sku);
  return Number(result.changes) > 0;
}

// --- Ledger ---

function mapLedgerRow(r: Record<string, unknown>): LedgerRevision {
  return {
    id: String(r.id),
    sku: String(r.sku),
    productName: String(r.product_name),
    author: String(r.author),
    timestamp: String(r.timestamp),
    mode: String(r.mode) as LedgerRevision["mode"],
    summary: String(r.summary),
    before: safeJsonParse<LedgerRevision["before"]>(String(r.before_json), {
      title: "",
      description: "",
      metaDescription: "",
      seoScore: 0,
    }),
    after: safeJsonParse<LedgerRevision["after"]>(String(r.after_json), {
      title: "",
      description: "",
      metaDescription: "",
      seoScore: 0,
    }),
    addedFacts: safeJsonParse<string[]>(String(r.added_facts_json), []),
    droppedFacts: safeJsonParse<string[]>(String(r.dropped_facts_json), []),
    addedPromises: safeJsonParse<string[]>(String(r.added_promises_json), []),
    bannedHits: safeJsonParse<string[]>(String(r.banned_hits_json ?? "[]"), []),
    safe: Number(r.safe) === 1,
    rolledBack: Number(r.rolled_back) === 1,
  };
}

export function listLedgerRevisions(workspaceId: string): LedgerRevision[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM ledger_revisions WHERE workspace_id = ? ORDER BY timestamp DESC")
    .all(workspaceId) as Array<Record<string, unknown>>;
  return rows.map(mapLedgerRow);
}

export function getLedgerRevision(workspaceId: string, id: string): LedgerRevision | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM ledger_revisions WHERE workspace_id = ? AND id = ?")
    .get(workspaceId, id) as Record<string, unknown> | undefined;
  return row ? mapLedgerRow(row) : null;
}

export function insertLedgerRevision(
  workspaceId: string,
  rev: LedgerRevision,
  authorId: string
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO ledger_revisions
      (id, workspace_id, sku, product_name, author, author_id, timestamp, mode, summary,
       before_json, after_json, added_facts_json, dropped_facts_json, added_promises_json,
       banned_hits_json, safe, rolled_back)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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
    rev.safe ? 1 : 0,
    rev.rolledBack ? 1 : 0
  );
}

export function markLedgerRolledBack(workspaceId: string, id: string): void {
  const db = getDb();
  db.prepare("UPDATE ledger_revisions SET rolled_back = 1 WHERE workspace_id = ? AND id = ?").run(
    workspaceId,
    id
  );
}

// --- Settings ---

export interface ExtendedWorkspaceSettings extends WorkspaceSettings {
  shopifyDomain?: string;
  shopifyDryRun?: boolean;
}

export function getWorkspaceSettings(workspaceId: string): ExtendedWorkspaceSettings {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM workspace_settings WHERE workspace_id = ?")
    .get(workspaceId) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      ...DEFAULT_SETTINGS,
      shopifyDomain: "",
      shopifyDryRun: true,
    };
  }

  return {
    tonePreset: String(row.tone_preset) as WorkspaceSettings["tonePreset"],
    bannedBuzzwords: String(row.banned_buzzwords),
    brandNotes: String(row.brand_notes),
    rules: safeJsonParse<WorkspaceSettings["rules"]>(
      String(row.rules_json),
      DEFAULT_SETTINGS.rules
    ),
    shopifyDomain: String(row.shopify_domain ?? ""),
    shopifyDryRun: Number(row.shopify_dry_run ?? 1) === 1,
  };
}

export function saveWorkspaceSettings(
  workspaceId: string,
  settings: ExtendedWorkspaceSettings
): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO workspace_settings
      (workspace_id, tone_preset, banned_buzzwords, brand_notes, rules_json, shopify_domain, shopify_dry_run, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workspace_id) DO UPDATE SET
       tone_preset = excluded.tone_preset,
       banned_buzzwords = excluded.banned_buzzwords,
       brand_notes = excluded.brand_notes,
       rules_json = excluded.rules_json,
       shopify_domain = excluded.shopify_domain,
       shopify_dry_run = excluded.shopify_dry_run,
       updated_at = excluded.updated_at`
  ).run(
    workspaceId,
    settings.tonePreset,
    settings.bannedBuzzwords,
    settings.brandNotes,
    JSON.stringify(settings.rules),
    settings.shopifyDomain ?? "",
    settings.shopifyDryRun === false ? 0 : 1,
    now
  );
}

export function resetWorkspaceCatalog(workspaceId: string): void {
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM catalog_skus WHERE workspace_id = ?").run(workspaceId);
    db.prepare("DELETE FROM ledger_revisions WHERE workspace_id = ?").run(workspaceId);
    db.prepare("DELETE FROM workspace_settings WHERE workspace_id = ?").run(workspaceId);
    db.prepare("DELETE FROM workspaces WHERE id = ?").run(workspaceId);
    ensureWorkspaceSeeded(db, workspaceId, "Hearth & Trail Supply", true);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
