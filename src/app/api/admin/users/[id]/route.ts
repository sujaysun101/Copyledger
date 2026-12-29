import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  dbFindUserById,
  dbLogAuditEvent,
  dbUpdateUserRole,
  dbWorkspaceIdForUser,
} from "@/lib/db-adapter";
import { isValidRole, maskEmail, requireRole } from "@/lib/rbac";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "admin");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { id } = await context.params;
  const target = await dbFindUserById(id);
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  try {
    const body = (await req.json()) as { role?: string };
    if (!isValidRole(body.role)) {
      return NextResponse.json(
        { error: "Role must be admin, editor, or viewer." },
        { status: 400 }
      );
    }

    if (target.id === access.session.id && body.role !== "admin") {
      return NextResponse.json(
        { error: "Admins cannot demote their own active session." },
        { status: 409 }
      );
    }

    const updated = await dbUpdateUserRole(target.id, body.role);
    if (!updated) {
      return NextResponse.json({ error: "Failed to update user role." }, { status: 500 });
    }

    const wsId = await dbWorkspaceIdForUser(access.session);
    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "admin.update_role",
      target: maskEmail(updated.email),
      metadata: { from: target.role, to: updated.role },
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        name: updated.name,
        emailMasked: maskEmail(updated.email),
        storeName: updated.storeName,
        role: updated.role,
        isDemo: updated.isDemo,
        createdAt: updated.createdAt,
      },
    });
  } catch {
    return NextResponse.json({ error: "Invalid role update payload." }, { status: 400 });
  }
}
