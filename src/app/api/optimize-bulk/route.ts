import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  dbGetCatalogSku,
  dbGetWorkspaceSettings,
  dbInsertLedgerRevision,
  dbLogAuditEvent,
  dbUpsertCatalogSku,
  dbWorkspaceIdForUser,
} from "@/lib/db-adapter";
import {
  MAX_FIELD_LENGTHS,
  buildDeterministicRewrite,
  checkMarketplaceCompliance,
  checkRewrite,
  findBannedBuzzwords,
  scoreListing,
} from "@/lib/listing-guard";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireRole } from "@/lib/rbac";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  const access = requireRole(session, "editor");
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const limit = checkRateLimit(`bulk:${access.session.id}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Bulk optimization rate limit reached. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await req.json()) as {
      skus?: string[];
      commitSafe?: boolean;
    };

    const skuList = Array.isArray(body.skus)
      ? Array.from(new Set(body.skus.map((s) => String(s).trim()).filter(Boolean))).slice(
          0,
          MAX_FIELD_LENGTHS.bulkBatchSize
        )
      : [];

    if (skuList.length === 0) {
      return NextResponse.json(
        { error: "Select at least one SKU for bulk optimization." },
        { status: 400 }
      );
    }

    const wsId = await dbWorkspaceIdForUser(access.session);
    const settings = await dbGetWorkspaceSettings(wsId);
    const commitSafe = body.commitSafe === true;
    const nowIso = new Date().toISOString();

    const results: Array<{
      sku: string;
      productName: string;
      beforeSeo: number;
      afterSeo: number;
      seoDelta: number;
      safe: boolean;
      bannedHits: string[];
      addedFacts: string[];
      droppedFacts: string[];
      addedPromises: string[];
      compliancePassed: number;
      complianceTotal: number;
      committed: boolean;
      revisionId?: string;
      afterTitle: string;
      afterDescription: string;
      afterMeta: string;
    }> = [];

    for (const skuCode of skuList) {
      const existing = await dbGetCatalogSku(wsId, skuCode);
      if (!existing) continue;

      const beforeSeo = scoreListing(
        existing.title,
        existing.currentDescription,
        existing.keyword,
        existing.tags,
        settings.rules.targetDescriptionWords
      ).total;

      const rewrite = buildDeterministicRewrite({
        productName: existing.productName,
        currentDescription: existing.originalDescription,
        targetAudience: existing.targetAudience,
        price: existing.price,
        category: existing.category,
        keyword: existing.keyword,
        tone: settings.tonePreset,
        titleMax: settings.rules.shopifyTitleMax,
        metaMax: settings.rules.shopifyMetaMax,
        bannedBuzzwords: settings.bannedBuzzwords,
      });

      const diff = checkRewrite(existing.originalDescription, rewrite.fullDescription);
      const bannedHits = findBannedBuzzwords(
        `${rewrite.optimizedTitle} ${rewrite.fullDescription}`,
        settings.bannedBuzzwords
      );
      const afterSeo = scoreListing(
        rewrite.optimizedTitle,
        rewrite.fullDescription,
        existing.keyword,
        Array.from(new Set([...existing.tags, ...rewrite.seoKeywords])),
        settings.rules.targetDescriptionWords
      ).total;
      const compliance = checkMarketplaceCompliance(
        rewrite.optimizedTitle,
        rewrite.fullDescription,
        rewrite.metaDescription,
        settings.rules
      );

      const clean = diff.safe && bannedHits.length === 0;
      let committed = false;
      let revisionId: string | undefined;

      if (commitSafe && clean) {
        revisionId = `rev_${crypto.randomBytes(5).toString("hex")}`;
        await dbInsertLedgerRevision(
          wsId,
          {
            id: revisionId,
            sku: existing.sku,
            productName: existing.productName,
            author: access.session.name,
            timestamp: nowIso,
            mode: "deterministic",
            summary: `Bulk rewrite committed (SEO ${beforeSeo} -> ${afterSeo}) with zero added claims or banned terms.`,
            before: {
              title: existing.title,
              description: existing.currentDescription,
              metaDescription: existing.metaDescription,
              seoScore: beforeSeo,
            },
            after: {
              title: rewrite.optimizedTitle,
              description: rewrite.fullDescription,
              metaDescription: rewrite.metaDescription,
              seoScore: afterSeo,
            },
            addedFacts: diff.addedFacts.map((f) => f.label),
            droppedFacts: diff.droppedFacts.map((f) => f.label),
            addedPromises: diff.addedPromises,
            bannedHits,
            safe: true,
          },
          access.session.id
        );

        await dbUpsertCatalogSku(wsId, {
          ...existing,
          title: rewrite.optimizedTitle,
          currentDescription: rewrite.fullDescription,
          metaDescription: rewrite.metaDescription,
          updatedAt: nowIso,
          lastAuthor: access.session.name,
          specDriftWarning: false,
        });
        committed = true;
      }

      results.push({
        sku: existing.sku,
        productName: existing.productName,
        beforeSeo,
        afterSeo,
        seoDelta: afterSeo - beforeSeo,
        safe: diff.safe,
        bannedHits,
        addedFacts: diff.addedFacts.map((f) => f.label),
        droppedFacts: diff.droppedFacts.map((f) => f.label),
        addedPromises: diff.addedPromises,
        compliancePassed: compliance.passedCount,
        complianceTotal: compliance.totalCount,
        committed,
        revisionId,
        afterTitle: rewrite.optimizedTitle,
        afterDescription: rewrite.fullDescription,
        afterMeta: rewrite.metaDescription,
      });
    }

    const committedCount = results.filter((r) => r.committed).length;
    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: commitSafe ? "catalog.bulk_commit" : "catalog.bulk_preview",
      target: `${results.length} SKUs`,
      metadata: { committedCount, totalProcessed: results.length },
    });

    return NextResponse.json({
      processed: results.length,
      committed: committedCount,
      flagged: results.filter((r) => !r.safe || r.bannedHits.length > 0).length,
      results,
    });
  } catch {
    return NextResponse.json({ error: "Failed to run bulk optimization." }, { status: 400 });
  }
}
