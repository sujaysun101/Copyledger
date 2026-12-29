import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  createStoredUser,
  getStoredUserByEmail,
  hashPassword,
  listStoredUsers,
  verifySessionToken,
} from "@/lib/auth";
import { DEMO_WORKSPACE_ID, dbLogAuditEvent, dbWorkspaceIdForUser } from "@/lib/db-adapter";
import { isValidRole, maskEmail, requireRole, type UserRole } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "admin");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const users = (await listStoredUsers()).map((u) => ({
    id: u.id,
    name: u.name,
    emailMasked: maskEmail(u.email),
    storeName: u.storeName,
    role: u.role,
    isDemo: u.isDemo,
    createdAt: u.createdAt,
  }));

  return NextResponse.json({ users, count: users.length });
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "admin");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      role?: string;
      password?: string;
      storeName?: string;
    };

    const name = (body.name || "").trim().slice(0, 120);
    const email = (body.email || "").trim().toLowerCase().slice(0, 180);
    const role: UserRole = isValidRole(body.role) ? body.role : "viewer";
    const password = (body.password || "").trim();

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Name is required." }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Valid email is required." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Temporary password must be at least 8 characters." },
        { status: 400 }
      );
    }
    if (await getStoredUserByEmail(email)) {
      return NextResponse.json({ error: "Email already exists." }, { status: 409 });
    }

    const wsId = (await dbWorkspaceIdForUser(access.session)) || DEMO_WORKSPACE_ID;
    const newUser = {
      id: `usr_${crypto.randomBytes(6).toString("hex")}`,
      workspaceId: wsId,
      email,
      name,
      storeName: (body.storeName || access.session.storeName || "Hearth & Trail Supply").trim(),
      role,
      passwordHash: hashPassword(password),
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    await createStoredUser(newUser);

    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "admin.create_user",
      target: maskEmail(email),
      metadata: { role },
    });

    return NextResponse.json(
      {
        user: {
          id: newUser.id,
          name: newUser.name,
          emailMasked: maskEmail(newUser.email),
          storeName: newUser.storeName,
          role: newUser.role,
          isDemo: newUser.isDemo,
          createdAt: newUser.createdAt,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Invalid user payload." }, { status: 400 });
  }
}
