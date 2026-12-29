import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCatalogCsv,
  buildDeterministicRewrite,
  checkMarketplaceCompliance,
  checkRewrite,
  escapeCsvCell,
  findBannedBuzzwords,
  parseCatalogCsv,
  scoreListing,
  stripHtml,
} from "../src/lib/listing-guard.ts";
import { checkRateLimit } from "../src/lib/rate-limit.ts";

describe("CSV parser & Shopify auto-mapping", () => {
  it("handles UTF-8 BOM, quoted commas, escaped quotes, and multiline descriptions", () => {
    const raw =
      '\uFEFFVariant SKU,Title,Body (HTML),Variant Price,Product Category,Tags\r\n' +
      'HT-100,"Kettle, Matte ""Black""","<p>0.8 l kettle.<br/>1200W base.</p>",89,"Coffee & Tea","kettle, coffee"\r\n' +
      'HT-101,Camp Mug,"Line 1\nLine 2 with 12 oz",24.5,Outdoor,mug\r\n';
    const parsed = parseCatalogCsv(raw);
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[0].sku, "HT-100");
    assert.equal(parsed.rows[0].title, 'Kettle, Matte "Black"');
    assert.equal(parsed.rows[0].price, "$89.00");
    assert.ok(!parsed.rows[0].originalDescription.includes("<p>"));
    assert.ok(parsed.rows[0].originalDescription.includes("0.8 l kettle."));
    assert.equal(parsed.rows[1].price, "$24.50");
    assert.ok(parsed.rows[1].originalDescription.includes("12 oz"));
  });

  it("deduplicates repeated SKUs and skips blank rows", () => {
    const raw = "SKU,Title\nA-1,First\nA-1,Duplicate\n,\nA-2,Second";
    const parsed = parseCatalogCsv(raw);
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.skipped, 1);
  });

  it("neutralizes CSV formula injection on export", () => {
    assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
    assert.equal(escapeCsvCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
    assert.equal(escapeCsvCell("@evil"), "'@evil");
    const csv = buildCatalogCsv([
      {
        sku: "X-1",
        title: "=HYPERLINK(\"http://evil\")",
        category: "Test",
        price: "$1.00",
        keyword: "test",
        seoScore: 50,
        status: "ok",
        description: "desc",
        metaDescription: "meta",
      },
    ]);
    assert.ok(csv.includes("\"'=HYPERLINK"));
  });
});

describe("HTML stripping & banned buzzwords", () => {
  it("strips HTML tags and entities cleanly", () => {
    const out = stripHtml("<p>100% cotton &amp; <strong>soft</strong><br/>Wash cold.</p>");
    assert.equal(out, "100% cotton & soft \nWash cold.");
  });

  it("detects banned buzzwords with case-insensitive word boundaries", () => {
    const hits = findBannedBuzzwords(
      "A REVOLUTIONARY, game-changing mug with ultimate polish.",
      "revolutionary, game-changing, ultimate, best-in-class"
    );
    assert.deepEqual(hits, ["game-changing", "revolutionary", "ultimate"]);
    assert.deepEqual(findBannedBuzzwords("12 oz steel camp mug.", "ultimate, miracle"), []);
  });
});

describe("Marketplace compliance & factual-diff guard stress tests", () => {
  it("evaluates Shopify, Amazon A9, GMC, and description word depth", () => {
    const res = checkMarketplaceCompliance(
      "Insulated Steel Camp Mug 12oz",
      Array(55).fill("steel").join(" "),
      "12 oz stainless steel double-wall camp mug."
    );
    assert.equal(res.totalCount, 5);
    assert.equal(res.allPassed, true);

    const failRes = checkMarketplaceCompliance(
      "A".repeat(160),
      "Short copy",
      "M".repeat(200)
    );
    assert.equal(failRes.allPassed, false);
    assert.equal(failRes.passedCount, 0);
  });

  it("catches hallucinated numbers, units, and promises", () => {
    const diff = checkRewrite(
      "12 oz stainless steel mug. Weighs 240 g. Keeps hot for 3 hours.",
      "12 oz waterproof organic stainless steel mug with lifetime warranty. Weighs 240 g. Keeps hot for 5 hours."
    );
    assert.equal(diff.safe, false);
    assert.equal(diff.needsReview, true);
    assert.ok(diff.addedFacts.some((f) => f.label === "5"));
    assert.ok(diff.droppedFacts.some((f) => f.label === "3"));
    assert.deepEqual(diff.addedPromises, ["lifetime warranty", "organic", "waterproof"]);
  });

  it("deterministic rewrite produces zero added facts or promises", () => {
    const out = buildDeterministicRewrite({
      productName: "End-Grain Bamboo Cutting Board Set",
      currentDescription: "3-piece bamboo cutting board set. Sizes: 15x10 in, 12x8 in, 9x6 in.",
      targetAudience: "Home cooks",
      price: "$34.99",
      category: "Kitchen & Dining",
      keyword: "bamboo cutting board",
      bannedBuzzwords: "revolutionary, ultimate",
    });
    const diff = checkRewrite(
      "3-piece bamboo cutting board set. Sizes: 15x10 in, 12x8 in, 9x6 in.",
      out.fullDescription
    );
    assert.equal(diff.safe, true);
    const seo = scoreListing(out.optimizedTitle, out.fullDescription, "bamboo cutting board", out.seoKeywords);
    assert.ok(seo.total >= 50, `Expected SEO >= 50, got ${seo.total}`);
  });
});

describe("Rate limiter stress test", () => {
  it("allows up to limit and returns 429-ready retryAfterSeconds afterward", () => {
    const key = `stress-${Date.now()}`;
    for (let i = 0; i < 5; i++) {
      const r = checkRateLimit(key, 5, 60_000);
      assert.equal(r.allowed, true);
    }
    const blocked = checkRateLimit(key, 5, 60_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
  });
});
