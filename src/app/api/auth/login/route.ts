import { NextRequest, NextResponse } from "next/server";
import {
  ensureUsersReady,
  getDemoUserPayload,
  getSessionCookieOptions,
  getStoredUserByEmail,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { DEMO_WORKSPACE_ID, dbLogAuditEvent } from "@/lib/db-adapter";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const limit = checkRateLimit(`login:${ip}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      demo?: boolean;
    };

    await ensureUsersReady();

    if (body.demo === true) {
      const demoUser = getDemoUserPayload();
      const token = signSessionToken(demoUser);
      const cookieOpts = getSessionCookieOptions();
      await dbLogAuditEvent({
        workspaceId: DEMO_WORKSPACE_ID,
        actorId: demoUser.id,
        actorEmail: demoUser.email,
        action: "auth.demo_login",
        target: demoUser.email,
      });
      const response = NextResponse.json({ user: demoUser });
      response.cookies.set(cookieOpts.name, token, cookieOpts);
      return response;
    }

    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    const user = await getStoredUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const payload = {
      id: user.id,
      email: user.email,
      name: user.name,
      storeName: user.storeName,
      role: user.role,
      isDemo: user.isDemo,
    };
    const token = signSessionToken(payload);
    const cookieOpts = getSessionCookieOptions();
    await dbLogAuditEvent({
      workspaceId: user.workspaceId,
      actorId: user.id,
      actorEmail: user.email,
      action: "auth.login",
      target: user.email,
      metadata: { role: user.role },
    });
    const response = NextResponse.json({ user: payload });
    response.cookies.set(cookieOpts.name, token, cookieOpts);
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
}
