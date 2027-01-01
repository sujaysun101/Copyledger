import crypto from "crypto";
import { cookies } from "next/headers";
import { isValidRole, maskEmail, type UserRole } from "./rbac";
import { SESSION_COOKIE_NAME, type SessionPayload } from "./session-edge";

export { SESSION_COOKIE_NAME, type SessionPayload, type UserRole };

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  storeName: string;
  role: UserRole;
  passwordHash: string; // `${saltHex}:${derivedHex}`
  isDemo: boolean;
  createdAt: string;
}

export interface AdminConfigStatus {
  emailConfigured: boolean;
  passwordConfigured: boolean;
  nameConfigured: boolean;
  adminSeeded: boolean;
  authSecretConfigured: boolean;
  adminEmailMasked: string | null;
  adminName: string;
}

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (!envSecret || envSecret.length < 16) {
    throw new Error(
      "AUTH_SECRET environment variable must be set (minimum 16 characters)."
    );
  }
  return envSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

export function signSessionToken(user: Omit<SessionPayload, "exp">): string {
  const payload: SessionPayload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", getAuthSecret()).update(payloadB64).digest();
  const sigB64 = toBase64Url(sig);
  return `${payloadB64}.${sigB64}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = toBase64Url(
      crypto.createHmac("sha256", getAuthSecret()).update(payloadB64).digest()
    );
    const a = Buffer.from(sigB64, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const payload = JSON.parse(fromBase64Url(payloadB64)) as SessionPayload;
    if (
      !payload ||
      typeof payload.id !== "string" ||
      typeof payload.email !== "string" ||
      !isValidRole(payload.role) ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

// In-memory demo user store persisted on globalThis across HMR / warm requests.
// Note: Signed cookies keep sessions valid across serverless instances;
// for multi-tenant production persistence, connect PostgreSQL or the FastAPI backend.
const globalForAuth = globalThis as unknown as {
  __copyledgerUsers?: Map<string, StoredUser>;
  __copyledgerAdminSeedKey?: string;
};

function ensureEnvAdminSeeded(map: Map<string, StoredUser>): void {
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  const adminName = (process.env.ADMIN_NAME || "").trim() || "Workspace Administrator";
  const adminStoreName = (process.env.ADMIN_STORE_NAME || "").trim() || "Copyledger Admin";

  if (!adminEmail || !adminPassword) {
    return;
  }

  // Track a non-plaintext digest so seeding stays idempotent without re-hashing on every request.
  const seedKey = crypto
    .createHash("sha256")
    .update(`${adminEmail}|${adminName}|${adminStoreName}|${adminPassword}`)
    .digest("hex");

  const existing = map.get(adminEmail);
  if (globalForAuth.__copyledgerAdminSeedKey === seedKey && existing && existing.role === "admin") {
    return;
  }

  // Remove any previously env-seeded admin under an older email to avoid stale duplicates.
  for (const [key, user] of map.entries()) {
    if (user.id === "usr_admin_env" && key !== adminEmail) {
      map.delete(key);
    }
  }

  map.set(adminEmail, {
    id: "usr_admin_env",
    email: adminEmail,
    name: adminName,
    storeName: adminStoreName,
    role: "admin",
    passwordHash: hashPassword(adminPassword),
    isDemo: false,
    createdAt: existing?.createdAt || "2026-12-01T08:00:00.000Z",
  });
  globalForAuth.__copyledgerAdminSeedKey = seedKey;
}

export function getUserStore(): Map<string, StoredUser> {
  if (!globalForAuth.__copyledgerUsers) {
    const map = new Map<string, StoredUser>();
    const demoEmail = "demo@copyledger.app";
    map.set(demoEmail, {
      id: "usr_demo_store",
      email: demoEmail,
      name: "Demo Catalog Manager",
      storeName: "Hearth & Trail Supply",
      role: "editor",
      passwordHash: hashPassword("demo-copyledger-2026"),
      isDemo: true,
      createdAt: "2026-12-01T09:00:00.000Z",
    });
    globalForAuth.__copyledgerUsers = map;
  }
  ensureEnvAdminSeeded(globalForAuth.__copyledgerUsers);
  return globalForAuth.__copyledgerUsers;
}

export function getAdminConfigStatus(): AdminConfigStatus {
  const emailRaw = (process.env.ADMIN_EMAIL || "").trim();
  const passwordConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length > 0);
  const nameRaw = (process.env.ADMIN_NAME || "").trim();
  const authSecretConfigured = Boolean(process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim().length > 0);

  return {
    emailConfigured: emailRaw.length > 0,
    passwordConfigured,
    nameConfigured: nameRaw.length > 0,
    adminSeeded: emailRaw.length > 0 && passwordConfigured,
    authSecretConfigured,
    adminEmailMasked: emailRaw.length > 0 ? maskEmail(emailRaw) : null,
    adminName: nameRaw.length > 0 ? nameRaw : "Workspace Administrator",
  };
}

export function getDemoUserPayload(): Omit<SessionPayload, "exp"> {
  return {
    id: "usr_demo_store",
    email: "demo@copyledger.app",
    name: "Demo Catalog Manager",
    storeName: "Hearth & Trail Supply",
    role: "editor",
    isDemo: true,
  };
}
