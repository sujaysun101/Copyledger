import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  dbGetWorkspaceSettings,
  dbLogAuditEvent,
  dbResetWorkspaceCatalog,
  dbSaveWorkspaceSettings,
  dbWorkspaceIdForUser,
} from "@/lib/db-adapter";
import { requireRole } from "@/lib/rbac";

const ALLOWED_TONES = new Set([
  "Direct & Factual",
  "Warm & Lifestyle",
  "Technical Spec-First",
  "Minimalist Editorial",
]);

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "viewer");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const wsId = await dbWorkspaceIdForUser(access.session);
  const settings = await dbGetWorkspaceSettings(wsId);
  const shopifyTokenConfigured = Boolean(
    process.env.SHOPIFY_ACCESS_TOKEN && process.env.SHOPIFY_ACCESS_TOKEN.trim().length > 0
  );

  return NextResponse.json({
    settings,
    integrations: {
      shopifyTokenConfigured,
      shopifyEnvDomain: (process.env.SHOPIFY_STORE_DOMAIN || "").trim() || null,
      aiConfigured: Boolean(
        process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 0
      ),
    },
  });
}

export async function PUT(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "admin");
  if (!access.ok) {
    return NextResponse.json(
      {
        error:
          access.status === 403
            ? "Forbidden: updating workspace guardrails requires the admin role."
            : access.error,
      },
      { status: access.status }
    );
  }

  try {
    const body = (await req.json()) as {
      tonePreset?: string;
      bannedBuzzwords?: string;
      brandNotes?: string;
      rules?: {
        shopifyTitleMax?: number;
        shopifyMetaMax?: number;
        amazonTitleMax?: number;
        gmcTitleMax?: number;
        targetDescriptionWords?: number;
      };
      shopifyDomain?: string;
      shopifyDryRun?: boolean;
    };

    const wsId = await dbWorkspaceIdForUser(access.session);
    const current = await dbGetWorkspaceSettings(wsId);

    const tonePreset = ALLOWED_TONES.has(body.tonePreset || "")
      ? (body.tonePreset as typeof current.tonePreset)
      : current.tonePreset;

    const nextSettings = {
      tonePreset,
      bannedBuzzwords: String(body.bannedBuzzwords ?? current.bannedBuzzwords).slice(0, 2000),
      brandNotes: String(body.brandNotes ?? current.brandNotes).slice(0, 4000),
      rules: {
        shopifyTitleMax: clampInt(body.rules?.shopifyTitleMax, 20, 200, current.rules.shopifyTitleMax),
        shopifyMetaMax: clampInt(body.rules?.shopifyMetaMax, 60, 320, current.rules.shopifyMetaMax),
        amazonTitleMax: clampInt(body.rules?.amazonTitleMax, 20, 250, current.rules.amazonTitleMax),
        gmcTitleMax: clampInt(body.rules?.gmcTitleMax, 20, 250, current.rules.gmcTitleMax),
        targetDescriptionWords: clampInt(
          body.rules?.targetDescriptionWords,
          15,
          400,
          current.rules.targetDescriptionWords
        ),
      },
      shopifyDomain: String(body.shopifyDomain ?? current.shopifyDomain ?? "")
        .trim()
        .slice(0, 255),
      shopifyDryRun: body.shopifyDryRun !== false,
    };

    await dbSaveWorkspaceSettings(wsId, nextSettings);
    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "settings.update",
      target: wsId,
      metadata: { tonePreset: nextSettings.tonePreset, dryRun: nextSettings.shopifyDryRun },
    });

    return NextResponse.json({ settings: nextSettings });
  } catch {
    return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "admin");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = (await req.json()) as { action?: string };
    if (body.action !== "reset") {
      return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
    }
    const wsId = await dbWorkspaceIdForUser(access.session);
    await dbResetWorkspaceCatalog(wsId);
    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "workspace.reset_demo",
      target: wsId,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to reset workspace." }, { status: 500 });
  }
}
