"use client";

import {
  DEFAULT_SETTINGS,
  STARTER_CATALOG,
  STARTER_LEDGER,
  type CatalogSku,
  type LedgerRevision,
  type WorkspaceSettings,
} from "./catalog-data";

function keyFor(userKey: string, suffix: string): string {
  const safe = (userKey || "demo").toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  return `copyledger_v1_${safe}_${suffix}`;
}

function readJson<T>(storageKey: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(storageKey: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadCatalog(userKey: string): CatalogSku[] {
  return readJson<CatalogSku[]>(keyFor(userKey, "catalog"), STARTER_CATALOG);
}

export function saveCatalog(userKey: string, items: CatalogSku[]): void {
  writeJson(keyFor(userKey, "catalog"), items);
}

export function loadLedger(userKey: string): LedgerRevision[] {
  return readJson<LedgerRevision[]>(keyFor(userKey, "ledger"), STARTER_LEDGER);
}

export function saveLedger(userKey: string, revisions: LedgerRevision[]): void {
  writeJson(keyFor(userKey, "ledger"), revisions);
}

export function loadSettings(userKey: string): WorkspaceSettings {
  return readJson<WorkspaceSettings>(keyFor(userKey, "settings"), DEFAULT_SETTINGS);
}

export function saveSettings(userKey: string, settings: WorkspaceSettings): void {
  writeJson(keyFor(userKey, "settings"), settings);
}

export function resetWorkspaceData(userKey: string): void {
  saveCatalog(userKey, STARTER_CATALOG);
  saveLedger(userKey, STARTER_LEDGER);
  saveSettings(userKey, DEFAULT_SETTINGS);
}
