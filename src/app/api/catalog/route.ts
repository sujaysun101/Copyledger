import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  dbGetCatalogSku,
  dbGetWorkspaceSettings,
  dbListCatalogSkus,
  dbLogAuditEvent,
  dbUpsertCatalogSku,
  dbWorkspaceIdForUser,
} from "@/lib/db-adapter";
import { MAX_FIELD_LENGTHS, checkRewrite } from "@/lib/listing-guard";
import { requireRole } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "viewer");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const wsId = await dbWorkspaceIdForUser(access.session);
  const items = await dbListCatalogSkus(wsId);
  const settings = await dbGetWorkspaceSettings(wsId);
  return NextResponse.json({ items, settings, count: items.length });
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "editor");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const body = (await req.json()) as {
      sku?: string;
      productName?: string;
      title?: string;
      category?: string;
      price?: string;
      targetAudience?: string;
      keyword?: string;
      tags?: string[] | string;
      originalDescription?: string;
      currentDescription?: string;
      metaDescription?: string;
    };

    const sku = (body.sku || "").trim().slice(0, MAX_FIELD_LENGTHS.sku);
    const productName = (body.productName || body.title || "")
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.productName);
    const title = (body.title || productName).trim().slice(0, MAX_FIELD_LENGTHS.title);

    if (!sku) {
      return NextResponse.json({ error: "SKU code is required." }, { status: 400 });
    }
    if (!productName) {
      return NextResponse.json({ error: "Product name is required." }, { status: 400 });
    }

    const wsId = await dbWorkspaceIdForUser(access.session);
    if (await dbGetCatalogSku(wsId, sku)) {
      return NextResponse.json(
        { error: `SKU "${sku}" already exists in this workspace.` },
        { status: 409 }
      );
    }

    const originalDescription = (body.originalDescription || "")
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.description);
    const currentDescription = (body.currentDescription ?? originalDescription)
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.description);
    const diff = checkRewrite(originalDescription, currentDescription);

    const tags = Array.isArray(body.tags)
      ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
      : typeof body.tags === "string"
        ? body.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 20)
        : [];

    const item = {
      sku,
      productName,
      title,
      category: (body.category || "General").trim().slice(0, MAX_FIELD_LENGTHS.category),
      price: (body.price || "$0.00").trim().slice(0, MAX_FIELD_LENGTHS.price),
      targetAudience: (body.targetAudience || "")
        .trim()
        .slice(0, MAX_FIELD_LENGTHS.targetAudience),
      keyword: (body.keyword || productName.toLowerCase())
        .trim()
        .slice(0, MAX_FIELD_LENGTHS.keyword),
      tags,
      originalDescription,
      currentDescription,
      metaDescription: (body.metaDescription || "")
        .trim()
        .slice(0, MAX_FIELD_LENGTHS.metaDescription),
      updatedAt: new Date().toISOString(),
      lastAuthor: access.session.name,
      specDriftWarning: !diff.safe,
    };

    await dbUpsertCatalogSku(wsId, item);
    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "catalog.create_sku",
      target: sku,
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid SKU payload." }, { status: 400 });
  }
}
