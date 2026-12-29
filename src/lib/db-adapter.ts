// Pluggable multi-database adapter selector for Copyledger.
// Supported out of the box:
// - PostgreSQL (Neon, Railway Postgres, Aiven, AWS RDS, local Postgres) via DATABASE_URL
// - SQLite (zero-config local / single-node self-host) via node:sqlite

import { getDbInfo } from "./db";
import {
  detectPostgresProvider,
  isPostgresConfigured,
  pgHealthCheck,
} from "./db-postgres";

export type SupportedDbProvider =
  | "sqlite"
  | "postgres"
  | "postgres (neon)"
  | "postgres (railway)"
  | "postgres (aiven)"
  | "postgres (rds)";

export function getActiveDbDriver(): string {
  if (isPostgresConfigured()) {
    return detectPostgresProvider();
  }
  return "sqlite";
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
