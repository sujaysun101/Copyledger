import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createStoredUser,
  getSessionCookieOptions,
  getStoredUserByEmail,
  hashPassword,
  signSessionToken,
} from "@/lib/auth";
import { dbLogAuditEvent } from "@/lib/db-adapter";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const limit = checkRateLimit(`register:${ip}`, 8, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      storeName?: string;
      email?: string;
      password?: string;
    };

    const name = (body.name || "").trim().slice(0, 120);
    const storeName = (body.storeName || "").trim().slice(0, 120) || "My Commerce Store";
    const email = (body.email || "").trim().toLowerCase().slice(0, 180);
    const password = body.password || "";

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    if (await getStoredUserByEmail(email)) {
      return NextResponse.json(
        { error: "An account with this email already exists. Try signing in." },
        { status: 409 }
      );
    }

    const userId = `usr_${crypto.randomBytes(8).toString("hex")}`;
    const workspaceId = `ws_${crypto.randomBytes(8).toString("hex")}`;
    // Self-registered accounts always receive the least-privileged operator role ("editor").
    const assignedRole = "editor" as const;
    const storedUser = {
      id: userId,
      workspaceId,
      email,
      name,
      storeName,
      role: assignedRole,
      passwordHash: hashPassword(password),
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    await createStoredUser(storedUser);

    await dbLogAuditEvent({
      workspaceId,
      actorId: userId,
      actorEmail: email,
      action: "auth.register",
      target: email,
      metadata: { role: assignedRole, storeName },
    });

    const token = signSessionToken({
      id: storedUser.id,
      email: storedUser.email,
      name: storedUser.name,
      storeName: storedUser.storeName,
      role: storedUser.role,
      isDemo: false,
    });

    const response = NextResponse.json(
      {
        user: {
          id: storedUser.id,
          email: storedUser.email,
          name: storedUser.name,
          storeName: storedUser.storeName,
          role: storedUser.role,
          isDemo: false,
        },
      },
      { status: 201 }
    );
    response.cookies.set(getSessionCookieOptions().name, token, getSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
}
