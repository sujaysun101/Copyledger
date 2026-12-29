import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  dbGetCatalogSku,
  dbGetWorkspaceSettings,
  dbInsertLedgerRevision,
  dbListLedgerRevisions,
  dbLogAuditEvent,
  dbUpsertCatalogSku,
  dbWorkspaceIdForUser,
} from "@/lib/db-adapter";
import {
  MAX_FIELD_LENGTHS,
  checkRewrite,
  findBannedBuzzwords,
  scoreListing,
} from "@/lib/listing-guard";
import { requireRole } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "viewer");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const wsId = await dbWorkspaceIdForUser(access.session);
  const revisions = await dbListLedgerRevisions(wsId);
  return NextResponse.json({ revisions, count: revisions.length });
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
      category?: string;
      price?: string;
      targetAudience?: string;
      keyword?: string;
      sourceDescription?: string;
      draftTitle?: string;
      draftDescription?: string;
      metaDescription?: string;
      mode?: "ai" | "deterministic";
    };

    const sku = (body.sku || "").trim().slice(0, MAX_FIELD_LENGTHS.sku);
    const productName = (body.productName || "").trim().slice(0, MAX_FIELD_LENGTHS.productName);
    const draftTitle = (body.draftTitle || "").trim().slice(0, MAX_FIELD_LENGTHS.title);
    const draftDescription = (body.draftDescription || "")
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.description);
    const metaDescription = (body.metaDescription || "")
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.metaDescription);
    const sourceDescription = (body.sourceDescription || "")
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.description);

    if (!sku || !productName) {
      return NextResponse.json({ error: "SKU and product name are required." }, { status: 400 });
    }

    const wsId = await dbWorkspaceIdForUser(access.session);
    const settings = await dbGetWorkspaceSettings(wsId);
    const existing = await dbGetCatalogSku(wsId, sku);

    const anchorSource = existing?.originalDescription || sourceDescription;
    const keyword = (body.keyword || existing?.keyword || productName)
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.keyword);

    // Server-side deterministic recomputation: clients cannot spoof `safe: true` or SEO scores.
    const diff = checkRewrite(anchorSource, draftDescription);
    const bannedHits = findBannedBuzzwords(
      `${draftTitle} ${draftDescription}`,
      settings.bannedBuzzwords
    );
    const beforeSeo = existing
      ? scoreListing(
          existing.title,
          existing.currentDescription,
          existing.keyword,
          existing.tags,
          settings.rules.targetDescriptionWords
        ).total
      : scoreListing(
          draftTitle || productName,
          anchorSource,
          keyword,
          [],
          settings.rules.targetDescriptionWords
        ).total;

    const afterSeo = scoreListing(
      draftTitle,
      draftDescription,
      keyword,
      existing?.tags ?? (keyword ? [keyword] : []),
      settings.rules.targetDescriptionWords
    ).total;

    const isSafe = diff.safe && bannedHits.length === 0;
    const nowIso = new Date().toISOString();
    const revisionId = `rev_${crypto.randomBytes(5).toString("hex")}`;

    const summaryParts: string[] = [];
    if (isSafe) {
      summaryParts.push(`Saved clean rewrite (SEO ${beforeSeo} -> ${afterSeo}) with zero added claims.`);
    } else {
      const flags: string[] = [];
      if (diff.addedFacts.length) flags.push(`${diff.addedFacts.length} added fact(s)`);
      if (diff.addedPromises.length) flags.push(`${diff.addedPromises.length} added promise(s)`);
      if (bannedHits.length) flags.push(`${bannedHits.length} banned buzzword(s)`);
      summaryParts.push(`Saved with ${flags.join(", ")} flagged for review.`);
    }

    const revision = {
      id: revisionId,
      sku,
      productName,
      author: access.session.name,
      timestamp: nowIso,
      mode: body.mode === "ai" ? ("ai" as const) : ("deterministic" as const),
      summary: summaryParts.join(" "),
      before: {
        title: existing?.title || productName,
        description: existing?.currentDescription || anchorSource,
        metaDescription: existing?.metaDescription || "",
        seoScore: beforeSeo,
      },
      after: {
        title: draftTitle,
        description: draftDescription,
        metaDescription,
        seoScore: afterSeo,
      },
      addedFacts: diff.addedFacts.map((f) => f.label),
      droppedFacts: diff.droppedFacts.map((f) => f.label),
      addedPromises: diff.addedPromises,
      bannedHits,
      safe: isSafe,
    };

    await dbInsertLedgerRevision(wsId, revision, access.session.id);

    const updatedSku = existing
      ? {
          ...existing,
          title: draftTitle,
          currentDescription: draftDescription,
          metaDescription,
          updatedAt: nowIso,
          lastAuthor: access.session.name,
          specDriftWarning: !isSafe,
        }
      : {
          sku,
          productName,
          title: draftTitle || productName,
          category: (body.category || "General").trim().slice(0, MAX_FIELD_LENGTHS.category),
          price: (body.price || "$0.00").trim().slice(0, MAX_FIELD_LENGTHS.price),
          targetAudience: (body.targetAudience || "")
            .trim()
            .slice(0, MAX_FIELD_LENGTHS.targetAudience),
          keyword,
          tags: keyword ? [keyword] : [],
          originalDescription: anchorSource,
          currentDescription: draftDescription,
          metaDescription,
          updatedAt: nowIso,
          lastAuthor: access.session.name,
          specDriftWarning: !isSafe,
        };

    await dbUpsertCatalogSku(wsId, updatedSku);
    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "ledger.create_revision",
      target: `${sku} (${revisionId})`,
      metadata: { safe: isSafe, beforeSeo, afterSeo, bannedCount: bannedHits.length },
    });

    return NextResponse.json({ revision, sku: updatedSku }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save revision." }, { status: 400 });
  }
}
