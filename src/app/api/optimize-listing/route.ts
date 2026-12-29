import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { dbGetWorkspaceSettings, dbWorkspaceIdForUser } from "@/lib/db-adapter";
import {
  MAX_FIELD_LENGTHS,
  buildDeterministicRewrite,
  checkMarketplaceCompliance,
  checkRewrite,
  findBannedBuzzwords,
  scoreListing,
  type GeneratedListing,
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

  const limit = checkRateLimit(`opt:${access.session.id}`, 40, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for listing optimization. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await req.json()) as {
      productName?: string;
      currentDescription?: string;
      targetAudience?: string;
      price?: string;
      category?: string;
      keyword?: string;
      tone?: string;
      titleMax?: number;
      metaMax?: number;
      targetWords?: number;
    };

    const wsId = await dbWorkspaceIdForUser(access.session);
    const settings = await dbGetWorkspaceSettings(wsId);

    const productName = (body.productName || "").trim().slice(0, MAX_FIELD_LENGTHS.productName);
    const currentDescription = (body.currentDescription || "")
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.description);
    const targetAudience = (body.targetAudience || "")
      .trim()
      .slice(0, MAX_FIELD_LENGTHS.targetAudience);
    const price = (body.price || "").trim().slice(0, MAX_FIELD_LENGTHS.price);
    const category = (body.category || "").trim().slice(0, MAX_FIELD_LENGTHS.category);
    const keyword = (body.keyword || productName).trim().slice(0, MAX_FIELD_LENGTHS.keyword);
    const tone = (body.tone || settings.tonePreset || "Direct & Factual").trim();
    const titleMax =
      typeof body.titleMax === "number"
        ? Math.max(20, Math.min(200, body.titleMax))
        : settings.rules.shopifyTitleMax;
    const metaMax =
      typeof body.metaMax === "number"
        ? Math.max(60, Math.min(320, body.metaMax))
        : settings.rules.shopifyMetaMax;
    const targetWords =
      typeof body.targetWords === "number"
        ? Math.max(15, Math.min(400, body.targetWords))
        : settings.rules.targetDescriptionWords;

    if (!productName) {
      return NextResponse.json({ error: "Product name is required." }, { status: 400 });
    }

    let listing: GeneratedListing | null = null;
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (apiKey && apiKey.trim().length > 0) {
      try {
        const client = new Anthropic({ apiKey });
        const message = await client.messages.create({
          model: "claude-sonnet-4-6",
          max_tokens: 2000,
          messages: [
            {
              role: "user",
              content: `You are an expert ecommerce catalog editor. Rewrite this existing product listing with strict factual discipline.
DO NOT invent numbers, dimensions, weights, materials, certifications, warranties, or shipping promises not present in the Current Description.
DO NOT use any of these banned buzzwords: ${settings.bannedBuzzwords || "(none)"}.
Apply the requested tone preset: ${tone}.

Product Name: ${productName}
Category: ${category || "General"}
Price: ${price || "Not specified"}
Target Audience: ${targetAudience || "General buyers"}
Primary Keyword: ${keyword}
Current Description: ${currentDescription || "(none provided)"}

Return ONLY valid JSON (no markdown fences):
{
  "optimizedTitle": "SEO-optimized product title (max ${titleMax} chars)",
  "bulletPoints": ["5 concise, factual bullet points"],
  "fullDescription": "Full product description (2-3 paragraphs, plain text, no invented specs)",
  "seoKeywords": ["8-12 relevant search keywords"],
  "pricingNotes": "Brief pricing positioning note",
  "metaDescription": "Meta description (max ${metaMax} chars)"
}`,
            },
          ],
        });

        const content = message.content[0];
        if (content.type === "text") {
          const cleaned = content.text
            .trim()
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/\s*```$/g, "");
          const parsed = JSON.parse(cleaned) as Omit<GeneratedListing, "mode">;
          if (parsed && parsed.optimizedTitle && parsed.fullDescription) {
            listing = {
              optimizedTitle: String(parsed.optimizedTitle),
              bulletPoints: Array.isArray(parsed.bulletPoints)
                ? parsed.bulletPoints.map(String)
                : [],
              fullDescription: String(parsed.fullDescription),
              seoKeywords: Array.isArray(parsed.seoKeywords)
                ? parsed.seoKeywords.map(String)
                : [],
              pricingNotes: String(parsed.pricingNotes || ""),
              metaDescription: String(parsed.metaDescription || ""),
              mode: "ai",
            };
          }
        }
      } catch {
        listing = null;
      }
    }

    if (!listing) {
      listing = buildDeterministicRewrite({
        productName,
        currentDescription,
        targetAudience,
        price,
        category,
        keyword,
        tone,
        titleMax,
        metaMax,
        bannedBuzzwords: settings.bannedBuzzwords,
      });
    }

    const diff = checkRewrite(currentDescription, listing.fullDescription);
    const bannedHits = findBannedBuzzwords(
      `${listing.optimizedTitle} ${listing.fullDescription}`,
      settings.bannedBuzzwords
    );
    const seo = scoreListing(
      listing.optimizedTitle,
      listing.fullDescription,
      keyword,
      listing.seoKeywords,
      targetWords
    );
    const compliance = checkMarketplaceCompliance(
      listing.optimizedTitle,
      listing.fullDescription,
      listing.metaDescription,
      {
        ...settings.rules,
        shopifyTitleMax: titleMax,
        shopifyMetaMax: metaMax,
        targetDescriptionWords: targetWords,
      }
    );

    return NextResponse.json({
      ...listing,
      factualDiff: diff,
      bannedHits,
      seoScore: seo,
      compliance,
    });
  } catch {
    return NextResponse.json({ error: "Failed to process listing request." }, { status: 400 });
  }
}
