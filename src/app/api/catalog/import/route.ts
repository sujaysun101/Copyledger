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
  checkRewrite,
  parseCatalogCsv,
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

  const limit = checkRateLimit(`import:${access.session.id}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "CSV import rate limit reached. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await req.json()) as {
      csvText?: string;
      duplicateMode?: "skip" | "update";
      previewOnly?: boolean;
    };

    const csvText = body.csvText || "";
    if (!csvText.trim()) {
      return NextResponse.json({ error: "CSV content is empty." }, { status: 400 });
    }
    if (csvText.length > 5_000_000) {
      return NextResponse.json(
        { error: "CSV file exceeds maximum allowed size (5 MB)." },
        { status: 413 }
      );
    }

    const parsed = parseCatalogCsv(csvText, MAX_FIELD_LENGTHS.csvImportMaxRows);
    if (parsed.rows.length === 0) {
      return NextResponse.json(
        { error: "No valid product rows found in CSV. Ensure headers include SKU and Title." },
        { status: 400 }
      );
    }

    if (body.previewOnly) {
      return NextResponse.json({
        preview: true,
        headers: parsed.headers,
        mappedColumns: parsed.mappedColumns,
        rowCount: parsed.rows.length,
        skipped: parsed.skipped,
        sample: parsed.rows.slice(0, 5),
      });
    }

    const wsId = await dbWorkspaceIdForUser(access.session);
    const settings = await dbGetWorkspaceSettings(wsId);
    const duplicateMode = body.duplicateMode === "update" ? "update" : "skip";
    const nowIso = new Date().toISOString();

    let created = 0;
    let updated = 0;
    let skipped = parsed.skipped;

    for (const row of parsed.rows) {
      const existing = await dbGetCatalogSku(wsId, row.sku);
      if (existing && duplicateMode === "skip") {
        skipped++;
        continue;
      }

      const diff = checkRewrite(row.originalDescription, row.currentDescription);
      await dbUpsertCatalogSku(wsId, {
        sku: row.sku,
        productName: row.productName,
        title: row.title,
        category: row.category,
        price: row.price,
        targetAudience: row.targetAudience,
        keyword: row.keyword,
        tags: row.tags,
        originalDescription: row.originalDescription,
        currentDescription: row.currentDescription,
        metaDescription: row.metaDescription,
        updatedAt: nowIso,
        lastAuthor: `${access.session.name} (CSV Import)`,
        specDriftWarning: !diff.safe,
      });

      if (existing) {
        updated++;
      } else {
        created++;
      }
    }

    const firstRow = parsed.rows[0];
    if (created > 0 || updated > 0) {
      const seo = scoreListing(
        firstRow.title,
        firstRow.currentDescription,
        firstRow.keyword,
        firstRow.tags,
        settings.rules.targetDescriptionWords
      ).total;
      await dbInsertLedgerRevision(
        wsId,
        {
          id: `rev_${crypto.randomBytes(5).toString("hex")}`,
          sku: created + updated === 1 ? firstRow.sku : `CSV-BATCH`,
          productName: `CSV Import (${created} new, ${updated} updated)`,
          author: access.session.name,
          timestamp: nowIso,
          mode: "import",
          summary: `Imported ${created + updated} SKU(s) via CSV (${skipped} skipped, duplicate mode: ${duplicateMode}).`,
          before: { title: "Previous catalog state", description: "", metaDescription: "", seoScore: 0 },
          after: {
            title: firstRow.title,
            description: firstRow.currentDescription.slice(0, 300),
            metaDescription: firstRow.metaDescription,
            seoScore: seo,
          },
          addedFacts: [],
          droppedFacts: [],
          addedPromises: [],
          bannedHits: [],
          safe: true,
        },
        access.session.id
      );
    }

    await dbLogAuditEvent({
      workspaceId: wsId,
      actorId: access.session.id,
      actorEmail: access.session.email,
      action: "catalog.csv_import",
      target: `${created + updated} SKUs`,
      metadata: { created, updated, skipped, duplicateMode },
    });

    return NextResponse.json({
      created,
      updated,
      skipped,
      mappedColumns: parsed.mappedColumns,
    });
  } catch {
    return NextResponse.json({ error: "Failed to parse CSV import." }, { status: 400 });
  }
}
