import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  buildDeterministicRewrite,
  checkRewrite,
  scoreListing,
  type GeneratedListing,
} from "@/lib/listing-guard";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  if (!session) {
    return NextResponse.json({ error: "Please sign in to optimize listings." }, { status: 401 });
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

    const productName = (body.productName || "").trim();
    const currentDescription = (body.currentDescription || "").trim();
    const targetAudience = (body.targetAudience || "").trim();
    const price = (body.price || "").trim();
    const category = (body.category || "").trim();
    const keyword = (body.keyword || productName).trim();
    const tone = (body.tone || "Direct & Factual").trim();
    const titleMax = typeof body.titleMax === "number" ? body.titleMax : 70;
    const metaMax = typeof body.metaMax === "number" ? body.metaMax : 155;
    const targetWords = typeof body.targetWords === "number" ? body.targetWords : 50;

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
            .replace(/\s*```$/i, "");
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
        // Gracefully fall back to deterministic rewrite when external API fails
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
      });
    }

    const diff = checkRewrite(currentDescription, listing.fullDescription);
    const seo = scoreListing(
      listing.optimizedTitle,
      listing.fullDescription,
      keyword,
      listing.seoKeywords,
      targetWords
    );

    return NextResponse.json({
      ...listing,
      factualDiff: diff,
      seoScore: seo,
    });
  } catch {
    return NextResponse.json({ error: "Failed to process listing request." }, { status: 400 });
  }
}
