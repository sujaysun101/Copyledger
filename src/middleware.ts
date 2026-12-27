import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionTokenEdge } from "@/lib/session-edge";

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/app")) {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionTokenEdge(token);

    if (!session) {
      const signInUrl = new URL("/sign-in", request.url);
      const nextTarget = `${pathname}${search}`;
      signInUrl.searchParams.set("next", nextTarget);
      return NextResponse.redirect(signInUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*"],
};
