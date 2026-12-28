import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  RBAC_ROLE_MATRIX,
  ROLE_RANK,
  hasRole,
  isValidRole,
  maskEmail,
  requireRole,
} from "../src/lib/rbac.ts";
import { verifySessionTokenEdge } from "../src/lib/session-edge.ts";

function toBase64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function signTestToken(payload, secret) {
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", secret).update(payloadB64).digest();
  return `${payloadB64}.${toBase64Url(sig)}`;
}

describe("RBAC role hierarchy", () => {
  it("enforces admin > editor > viewer ranking", () => {
    assert.ok(ROLE_RANK.admin > ROLE_RANK.editor);
    assert.ok(ROLE_RANK.editor > ROLE_RANK.viewer);
  });

  it("evaluates hasRole across all role pairs", () => {
    assert.equal(hasRole("admin", "admin"), true);
    assert.equal(hasRole("admin", "editor"), true);
    assert.equal(hasRole("admin", "viewer"), true);

    assert.equal(hasRole("editor", "admin"), false);
    assert.equal(hasRole("editor", "editor"), true);
    assert.equal(hasRole("editor", "viewer"), true);

    assert.equal(hasRole("viewer", "admin"), false);
    assert.equal(hasRole("viewer", "editor"), false);
    assert.equal(hasRole("viewer", "viewer"), true);
  });

  it("rejects null, undefined, and unknown roles", () => {
    assert.equal(isValidRole("admin"), true);
    assert.equal(isValidRole("editor"), true);
    assert.equal(isValidRole("viewer"), true);
    assert.equal(isValidRole("superadmin"), false);
    assert.equal(hasRole(null, "viewer"), false);
    assert.equal(hasRole(undefined, "viewer"), false);
    assert.equal(hasRole("owner", "viewer"), false);
  });

  it("defines role matrix entries for all three roles", () => {
    const roles = RBAC_ROLE_MATRIX.map((entry) => entry.role).sort();
    assert.deepEqual(roles, ["admin", "editor", "viewer"]);
    const adminEntry = RBAC_ROLE_MATRIX.find((e) => e.role === "admin");
    const editorEntry = RBAC_ROLE_MATRIX.find((e) => e.role === "editor");
    const viewerEntry = RBAC_ROLE_MATRIX.find((e) => e.role === "viewer");
    assert.equal(adminEntry.permissions.accessAdminConsole, true);
    assert.equal(adminEntry.permissions.approveRollback, true);
    assert.equal(editorEntry.permissions.accessAdminConsole, false);
    assert.equal(editorEntry.permissions.runOptimizer, true);
    assert.equal(viewerEntry.permissions.runOptimizer, false);
    assert.equal(viewerEntry.permissions.accessAdminConsole, false);
  });
});

describe("requireRole guard", () => {
  const adminSession = { id: "u1", email: "admin@example.com", role: "admin" };
  const editorSession = { id: "u2", email: "editor@example.com", role: "editor" };
  const viewerSession = { id: "u3", email: "viewer@example.com", role: "viewer" };

  it("returns 401 when session is missing", () => {
    const result = requireRole(null, "admin");
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
  });

  it("returns 403 when viewer or editor requests admin", () => {
    const editorRes = requireRole(editorSession, "admin");
    assert.equal(editorRes.ok, false);
    assert.equal(editorRes.status, 403);

    const viewerRes = requireRole(viewerSession, "admin");
    assert.equal(viewerRes.ok, false);
    assert.equal(viewerRes.status, 403);

    const viewerEditRes = requireRole(viewerSession, "editor");
    assert.equal(viewerEditRes.ok, false);
    assert.equal(viewerEditRes.status, 403);
  });

  it("returns 200 when role satisfies requirement", () => {
    const adminRes = requireRole(adminSession, "admin");
    assert.equal(adminRes.ok, true);
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.session.role, "admin");

    const editorRes = requireRole(editorSession, "editor");
    assert.equal(editorRes.ok, true);
    assert.equal(editorRes.status, 200);
  });
});

describe("signed session token role preservation & tamper rejection", () => {
  const secret = "test-rbac-secret-key-2026";
  const previousSecret = process.env.AUTH_SECRET;

  it("preserves role when verified with Edge Web Crypto verifier", async () => {
    process.env.AUTH_SECRET = secret;
    try {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      for (const role of ["admin", "editor", "viewer"]) {
        const token = signTestToken(
          {
            id: `usr_${role}`,
            email: `${role}@copyledger.test`,
            name: `${role} user`,
            storeName: "Test Store",
            role,
            isDemo: false,
            exp: futureExp,
          },
          secret
        );
        const verified = await verifySessionTokenEdge(token);
        assert.ok(verified);
        assert.equal(verified.role, role);
      }
    } finally {
      if (previousSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = previousSecret;
    }
  });

  it("invalidates tampered payload role escalation", async () => {
    process.env.AUTH_SECRET = secret;
    try {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const originalToken = signTestToken(
        {
          id: "usr_viewer",
          email: "viewer@copyledger.test",
          name: "Viewer",
          storeName: "Test Store",
          role: "viewer",
          isDemo: false,
          exp: futureExp,
        },
        secret
      );
      const [, sigB64] = originalToken.split(".");
      const forgedPayloadB64 = toBase64Url(
        JSON.stringify({
          id: "usr_viewer",
          email: "viewer@copyledger.test",
          name: "Viewer",
          storeName: "Test Store",
          role: "admin",
          isDemo: false,
          exp: futureExp,
        })
      );
      const forgedToken = `${forgedPayloadB64}.${sigB64}`;
      assert.equal(await verifySessionTokenEdge(forgedToken), null);
    } finally {
      if (previousSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = previousSecret;
    }
  });

  it("rejects signed tokens missing or having invalid role", async () => {
    process.env.AUTH_SECRET = secret;
    try {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const missingRoleToken = signTestToken(
        {
          id: "usr_legacy",
          email: "legacy@copyledger.test",
          name: "Legacy",
          storeName: "Test Store",
          isDemo: false,
          exp: futureExp,
        },
        secret
      );
      assert.equal(await verifySessionTokenEdge(missingRoleToken), null);

      const badRoleToken = signTestToken(
        {
          id: "usr_bad",
          email: "bad@copyledger.test",
          name: "Bad",
          storeName: "Test Store",
          role: "root",
          isDemo: false,
          exp: futureExp,
        },
        secret
      );
      assert.equal(await verifySessionTokenEdge(badRoleToken), null);
    } finally {
      if (previousSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = previousSecret;
    }
  });

  it("rejects expired tokens and tokens signed with wrong secret", async () => {
    process.env.AUTH_SECRET = secret;
    try {
      const expiredToken = signTestToken(
        {
          id: "usr_exp",
          email: "exp@copyledger.test",
          name: "Expired",
          storeName: "Test Store",
          role: "admin",
          isDemo: false,
          exp: Math.floor(Date.now() / 1000) - 60,
        },
        secret
      );
      assert.equal(await verifySessionTokenEdge(expiredToken), null);

      const wrongSecretToken = signTestToken(
        {
          id: "usr_wrong",
          email: "wrong@copyledger.test",
          name: "Wrong",
          storeName: "Test Store",
          role: "admin",
          isDemo: false,
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        "wrong-secret"
      );
      assert.equal(await verifySessionTokenEdge(wrongSecretToken), null);
    } finally {
      if (previousSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = previousSecret;
    }
  });
});

describe("maskEmail helper", () => {
  it("masks local email segment without leaking full address", () => {
    assert.equal(maskEmail("admin@copyledger.app"), "a***n@copyledger.app");
    assert.equal(maskEmail("ab@example.com"), "a*@example.com");
    assert.equal(maskEmail("not-an-email"), "***");
  });
});
