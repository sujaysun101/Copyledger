// Pluggable multi-database adapter for Copyledger.
// Supported out of the box:
// - PostgreSQL (Neon, Railway Postgres, Aiven, AWS RDS, local Postgres) via DATABASE_URL
// - SQLite (zero-config local / single-node self-host) via node:sqlite

import type { CatalogSku, LedgerRevision } from "./catalog-data";
import {
  DEMO_WORKSPACE_ID,
  deleteCatalogSku,
  findUserByEmail,
  findUserById,
  getCatalogSku,
  getDbInfo,
  getLedgerRevision,
  getWorkspaceSettings,
  insertLedgerRevision,
  listAllUsers,
  listAuditEvents,
  listCatalogSkus,
  listLedgerRevisions,
  logAuditEvent,
  markLedgerRolledBack,
  resetWorkspaceCatalog,
  saveWorkspaceSettings,
  updateUserRole,
  upsertCatalogSku,
  upsertUser,
  workspaceIdForUser,
  type AuditEvent,
  type DbUser,
  type ExtendedWorkspaceSettings,
} from "./db";
import {
  detectPostgresProvider,
  isPostgresConfigured,
  pgDeleteCatalogSku,
  pgFindUserByEmail,
  pgFindUserById,
  pgGetCatalogSku,
  pgGetLedgerRevision,
  pgGetWorkspaceSettings,
  pgHealthCheck,
  pgInsertLedgerRevision,
  pgListAllUsers,
  pgListAuditEvents,
  pgListCatalogSkus,
  pgListLedgerRevisions,
  pgLogAuditEvent,
  pgMarkLedgerRolledBack,
  pgResetWorkspaceCatalog,
  pgSaveWorkspaceSettings,
  pgUpdateUserRole,
  pgUpsertCatalogSku,
  pgUpsertUser,
  pgWorkspaceIdForUser,
} from "./db-postgres";
import type { UserRole } from "./rbac";

export { DEMO_WORKSPACE_ID, type AuditEvent, type DbUser, type ExtendedWorkspaceSettings };

export function getActiveDbDriver(): string {
  return isPostgresConfigured() ? detectPostgresProvider() : "sqlite";
}

export async function getActiveDbHealth(): Promise<{
  driver: string;
  ok: boolean;
  supportedDrivers: string[];
}> {
  const supportedDrivers = [
    "sqlite (node:sqlite)",
    "postgres (neon)",
    "postgres (railway)",
    "postgres (aiven)",
    "postgres (rds / standard)",
  ];

  if (isPostgresConfigured()) {
    const pg = await pgHealthCheck();
    return { driver: pg.driver, ok: pg.ok, supportedDrivers };
  }

  const sq = getDbInfo();
  return { driver: sq.driver, ok: sq.ok, supportedDrivers };
}

export async function dbWorkspaceIdForUser(user: {
  id: string;
  isDemo?: boolean;
  role?: UserRole;
}): Promise<string> {
  return isPostgresConfigured() ? pgWorkspaceIdForUser(user) : workspaceIdForUser(user);
}

export async function dbFindUserByEmail(email: string): Promise<DbUser | null> {
  return isPostgresConfigured() ? pgFindUserByEmail(email) : findUserByEmail(email);
}

export async function dbFindUserById(id: string): Promise<DbUser | null> {
  return isPostgresConfigured() ? pgFindUserById(id) : findUserById(id);
}

export async function dbListAllUsers(): Promise<DbUser[]> {
  return isPostgresConfigured() ? pgListAllUsers() : listAllUsers();
}

export async function dbUpsertUser(user: DbUser): Promise<void> {
  if (isPostgresConfigured()) return pgUpsertUser(user);
  upsertUser(user);
}

export async function dbUpdateUserRole(userId: string, role: UserRole): Promise<DbUser | null> {
  return isPostgresConfigured() ? pgUpdateUserRole(userId, role) : updateUserRole(userId, role);
}

export async function dbListCatalogSkus(workspaceId: string): Promise<CatalogSku[]> {
  return isPostgresConfigured() ? pgListCatalogSkus(workspaceId) : listCatalogSkus(workspaceId);
}

export async function dbGetCatalogSku(
  workspaceId: string,
  sku: string
): Promise<CatalogSku | null> {
  return isPostgresConfigured()
    ? pgGetCatalogSku(workspaceId, sku)
    : getCatalogSku(workspaceId, sku);
}

export async function dbUpsertCatalogSku(workspaceId: string, item: CatalogSku): Promise<void> {
  if (isPostgresConfigured()) return pgUpsertCatalogSku(workspaceId, item);
  upsertCatalogSku(workspaceId, item);
}

export async function dbDeleteCatalogSku(workspaceId: string, sku: string): Promise<boolean> {
  return isPostgresConfigured()
    ? pgDeleteCatalogSku(workspaceId, sku)
    : deleteCatalogSku(workspaceId, sku);
}

export async function dbListLedgerRevisions(workspaceId: string): Promise<LedgerRevision[]> {
  return isPostgresConfigured()
    ? pgListLedgerRevisions(workspaceId)
    : listLedgerRevisions(workspaceId);
}

export async function dbGetLedgerRevision(
  workspaceId: string,
  id: string
): Promise<LedgerRevision | null> {
  return isPostgresConfigured()
    ? pgGetLedgerRevision(workspaceId, id)
    : getLedgerRevision(workspaceId, id);
}

export async function dbInsertLedgerRevision(
  workspaceId: string,
  rev: LedgerRevision,
  authorId: string
): Promise<void> {
  if (isPostgresConfigured()) return pgInsertLedgerRevision(workspaceId, rev, authorId);
  insertLedgerRevision(workspaceId, rev, authorId);
}

export async function dbMarkLedgerRolledBack(workspaceId: string, id: string): Promise<void> {
  if (isPostgresConfigured()) return pgMarkLedgerRolledBack(workspaceId, id);
  markLedgerRolledBack(workspaceId, id);
}

export async function dbGetWorkspaceSettings(
  workspaceId: string
): Promise<ExtendedWorkspaceSettings> {
  return isPostgresConfigured()
    ? pgGetWorkspaceSettings(workspaceId)
    : getWorkspaceSettings(workspaceId);
}

export async function dbSaveWorkspaceSettings(
  workspaceId: string,
  settings: ExtendedWorkspaceSettings
): Promise<void> {
  if (isPostgresConfigured()) return pgSaveWorkspaceSettings(workspaceId, settings);
  saveWorkspaceSettings(workspaceId, settings);
}

export async function dbResetWorkspaceCatalog(workspaceId: string): Promise<void> {
  if (isPostgresConfigured()) return pgResetWorkspaceCatalog(workspaceId);
  resetWorkspaceCatalog(workspaceId);
}

export async function dbLogAuditEvent(params: {
  workspaceId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  target: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (isPostgresConfigured()) return pgLogAuditEvent(params);
  logAuditEvent(params);
}

export async function dbListAuditEvents(
  workspaceId: string,
  limit = 50
): Promise<AuditEvent[]> {
  return isPostgresConfigured()
    ? pgListAuditEvents(workspaceId, limit)
    : listAuditEvents(workspaceId, limit);
}
