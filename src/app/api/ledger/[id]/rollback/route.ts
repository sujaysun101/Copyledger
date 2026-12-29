import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  dbGetCatalogSku,
  dbGetLedgerRevision,
  dbInsertLedgerRevision,
  dbLogAuditEvent,
  dbMarkLedgerRolledBack,
  dbUpsertCatalogSku,
  dbWorkspaceIdForUser,
} from "@/lib/db-adapter";
import { requireRole } from "@/lib/rbac";

// Server-side RBAC enforcement: ONLY administrators can approve & execute rollbacks.
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "admin");
  if (!access.ok) {
    return NextResponse.json(
      {
        error:
          access.status === 403
            ? "Forbidden: rollback approval requires the admin role."
            : access.error,
      },
      { status: access.status }
    );
  }

  const { id } = await context.params;
  const wsId = await dbWorkspaceIdForUser(access.session);
  const target = await dbGetLedgerRevision(wsId, id);

  if (!target) {
    return NextResponse.json({ error: `Revision ${id} not found.` }, { status: 404 });
  }
  if (target.mode === "rollback") {
    return NextResponse.json(
      { error: "Cannot roll back a rollback entry." },
      { status: 409 }
    );
  }
  if (target.rolledBack) {
    return NextResponse.json(
      { error: `Revision ${id} has already been rolled back.` },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const existingSku = await dbGetCatalogSku(wsId, target.sku);
  if (existingSku) {
    await dbUpsertCatalogSku(wsId, {
      ...existingSku,
      title: target.before.title,
      currentDescription: target.before.description,
      metaDescription: target.before.metaDescription,
      updatedAt: nowIso,
      lastAuthor: `${access.session.name} (Rollback)`,
      specDriftWarning: false,
    });
  }

  const rollbackRevision = {
    id: `rev_${crypto.randomBytes(5).toString("hex")}`,
    sku: target.sku,
    productName: target.productName,
    author: access.session.name,
    timestamp: nowIso,
    mode: "rollback" as const,
    summary: `Admin rollback of ${target.id} restored previous verified title & description.`,
    before: { ...target.after },
    after: { ...target.before },
    addedFacts: [],
    droppedFacts: [],
    addedPromises: [],
    bannedHits: [],
    safe: true,
  };

  await dbInsertLedgerRevision(wsId, rollbackRevision, access.session.id);
  await dbMarkLedgerRolledBack(wsId, target.id);

  await dbLogAuditEvent({
    workspaceId: wsId,
    actorId: access.session.id,
    actorEmail: access.session.email,
    action: "ledger.rollback",
    target: `${target.sku} (${target.id})`,
    metadata: { rollbackRevisionId: rollbackRevision.id },
  });

  return NextResponse.json({
    ok: true,
    rolledBackId: target.id,
    rollbackRevision,
  });
}
