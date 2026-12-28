import { NextRequest, NextResponse } from "next/server";
import {
  getDemoUserPayload,
  getSessionCookieOptions,
  getUserStore,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      demo?: boolean;
    };

    if (body.demo === true) {
      const demoUser = getDemoUserPayload();
      const token = signSessionToken(demoUser);
      const cookieOpts = getSessionCookieOptions();
      const response = NextResponse.json({ user: demoUser });
      response.cookies.set(cookieOpts.name, token, cookieOpts);
      return response;
    }

    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    const users = getUserStore();
    const user = users.get(email);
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
    const response = NextResponse.json({ user: payload });
    response.cookies.set(cookieOpts.name, token, cookieOpts);
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
}
