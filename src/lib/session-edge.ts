// Edge-compatible HMAC-SHA256 session verification using Web Crypto API.
// Used by src/middleware.ts so route protection works in both Edge and Node runtimes.

import type { UserRole } from "./rbac";

export const SESSION_COOKIE_NAME = "copyledger_session";

export interface SessionPayload {
  id: string;
  email: string;
  name: string;
  storeName: string;
  role: UserRole;
  isDemo: boolean;
  exp: number; // unix epoch seconds
}

function isRoleValue(value: unknown): value is UserRole {
  return value === "admin" || value === "editor" || value === "viewer";
}

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET;
  if (envSecret && envSecret.trim().length > 0) {
    return envSecret;
  }
  // Safe development fallback so local/demo evaluation works without extra setup.
  // Production deployments should always set AUTH_SECRET.
  return "copyledger-dev-fallback-secret-set-AUTH_SECRET-in-prod";
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifySessionTokenEdge(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(getAuthSecret()),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuffer = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
    const expectedSig = uint8ArrayToBase64Url(new Uint8Array(sigBuffer));

    if (!timingSafeEqualString(sigB64, expectedSig)) {
      return null;
    }

    const decodedBytes = base64UrlToUint8Array(payloadB64);
    const payloadJson = new TextDecoder().decode(decodedBytes);
    const payload = JSON.parse(payloadJson) as SessionPayload;

    if (
      !payload ||
      typeof payload.id !== "string" ||
      typeof payload.email !== "string" ||
      !isRoleValue(payload.role) ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSec) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
