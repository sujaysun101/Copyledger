import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  dbDeleteCatalogSku,
  dbGetCatalogSku,
  dbLogAuditEvent,
  dbUpsertCatalogSku,
  dbWorkspaceIdForUser,
} from "@/lib/db-adapter";
import { MAX_FIELD_LENGTHS, checkRewrite } from "@/lib/listing-guard";
import { requireRole } from "@/lib/rbac";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sku: string }> }
) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "viewer");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { sku } = await context.params;
  const decodedSku = decodeURIComponent(sku);
  const wsId = await dbWorkspaceIdForUser(access.session);
  const item = await dbGetCatalogSku(wsId, decodedSku);
  if (!item) {
    return NextResponse.json({ error: "SKU not found." }, { status: 404 });
  }
  return NextResponse.json({ item });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ sku: string }> }
) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "editor");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { sku } = await context.params;
  const decodedSku = decodeURIComponent(sku);
  const wsId = await dbWorkspaceIdForUser(access.session);
  const existing = await dbGetCatalogSku(wsId, decodedSku);
  if (!existing) {
    return NextResponse.json({ error: "SKU not found." }, { status: 404 });
  }

  try {
    const body = (await req.json()) as Partial<{
      productName: string;
      title: string;
      category: string;
      price: string;
      targetAudience: string;
      keyword: string;
      tags: string[];
      originalDescription: string;
      currentDescription: string;
      metaDescription: string;
    }>;

    const originalDescription = (body.originalDescription ?? existing.originalDescription)
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.description);
    const currentDescription = (body.currentDescription ?? existing.currentDescription)
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.description);
    const diff = checkRewrite(originalDescription, currentDescription);

    const updated = {
      ...existing,
      productName: (body.productName ?? existing.productName)
        .trim()
        .slice(0, MAX_FIELD_LENGTHS.productName),
      title: (body.title ?? existing.title).trim().slice(0, MAX_FIELD_LENGTHS.title),
      category: (body.category ?? existing.category).trim().slice(0, MAX_FIELD_LENGTHS.category),
      price: (body.price ?? existing.price).trim().slice(0, MAX_FIELD_LENGTHS.price),
      targetAudience: (body.targetAudience ?? existing.targetAudience)
        .trim()
        .slice(0, MAX_FIELD_LENGTHS.targetAudience),
      keyword: (body.keyword ?? existing.keyword).trim().slice(0, MAX_FIELD_LENGTHS.keyword),
      tags: Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
        : existing.tags,
      originalDescription,
      currentDescription,
      metaDescription: (body.metaDescription ?? existing.metaDescription)
        .trim()
        .slice(0, MAX_FIELD_LENGTHS.metaDescription),
      updatedAt: new Date().toISOString(),
      lastAuthor: access.session.name,
      specDriftWarning: !diff.safe,
    };

    await dbUpsertCatalogSku(wsId, updated);
    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "catalog.update_sku",
      target: decodedSku,
    });

    return NextResponse.json({ item: updated });
  } catch {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ sku: string }> }
) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "editor");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { sku } = await context.params;
  const decodedSku = decodeURIComponent(sku);
  const wsId = await dbWorkspaceIdForUser(access.session);
  const deleted = await dbDeleteCatalogSku(wsId, decodedSku);
  if (!deleted) {
    return NextResponse.json({ error: "SKU not found." }, { status: 404 });
  }

  await dbLogAuditEvent({
    workspaceId: wsId,
    actorId: access.session.id,
    actorEmail: access.session.email,
    action: "catalog.delete_sku",
    target: decodedSku,
  });

  return NextResponse.json({ ok: true, sku: decodedSku });
}
