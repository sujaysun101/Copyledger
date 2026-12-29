import { NextResponse } from "next/server";
import { getDbInfo } from "@/lib/db";

export async function GET() {
  const db = getDbInfo();
  const aiConfigured = Boolean(
    process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 0
  );
  const shopifyConfigured = Boolean(
    process.env.SHOPIFY_ACCESS_TOKEN && process.env.SHOPIFY_ACCESS_TOKEN.trim().length > 0
  );

  return NextResponse.json(
    {
      status: db.ok ? "ok" : "degraded",
      version: "1.0.0",
      database: {
        driver: db.driver,
        ok: db.ok,
      },
      aiMode: aiConfigured ? "claude" : "deterministic",
      shopifyConfigured,
      timestamp: new Date().toISOString(),
    },
    { status: db.ok ? 200 : 503 }
  );
}
