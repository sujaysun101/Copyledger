import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getAdminConfigStatus,
  getUserStore,
  verifySessionToken,
} from "@/lib/auth";
import { RBAC_ROLE_MATRIX, maskEmail, requireRole } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "admin");

  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const users = Array.from(getUserStore().values());
  const roleCounts = {
    admin: users.filter((u) => u.role === "admin").length,
    editor: users.filter((u) => u.role === "editor").length,
    viewer: users.filter((u) => u.role === "viewer").length,
  };

  return NextResponse.json({
    actor: {
      id: access.session.id,
      email: access.session.email,
      name: access.session.name,
      role: access.session.role,
    },
    userSummary: {
      total: users.length,
      roleCounts,
      directory: users.map((u) => ({
        id: u.id,
        name: u.name,
        emailMasked: maskEmail(u.email),
        storeName: u.storeName,
        role: u.role,
        isDemo: u.isDemo,
        createdAt: u.createdAt,
      })),
    },
    roleMatrix: RBAC_ROLE_MATRIX,
    rollbackGuard: {
      requiredRole: "admin",
      editorCanDraft: true,
      viewerReadOnly: true,
      factualDiffEnforced: true,
    },
    adminConfig: getAdminConfigStatus(),
    generatedAt: new Date().toISOString(),
  });
}
