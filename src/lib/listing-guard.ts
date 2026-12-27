// TypeScript port of Copyledger's deterministic Python guard tools:
// - tools/factual_diff.py
// - tools/seo_score.py
// - tools/title_length.py

export interface FactTuple {
  value: number;
  unit: string;
  label: string;
}

export interface FactualDiffResult {
  addedFacts: FactTuple[];
  droppedFacts: FactTuple[];
  addedPromises: string[];
  safe: boolean;
  needsReview: boolean;
}

export interface SeoScoreResult {
  title: number;
  description: number;
  tags: number;
  total: number;
  grade: "strong" | "ok" | "weak";
}

export interface TitleCheckResult {
  length: number;
  status: "empty" | "too-short" | "ok" | "too-long";
  coverage: number;
  missing: string[];
}

export interface MarketplaceRules {
  shopifyTitleMax: number;
  shopifyMetaMax: number;
  amazonTitleMax: number;
  gmcTitleMax: number;
  targetDescriptionWords: number;
}

export const DEFAULT_MARKETPLACE_RULES: MarketplaceRules = {
  shopifyTitleMax: 70,
  shopifyMetaMax: 155,
  amazonTitleMax: 140,
  gmcTitleMax: 150,
  targetDescriptionWords: 50,
};

const NUM_PATTERN = /(\d+(?:\.\d+)?)\s*(kg|g|lb|oz|cm|mm|in|inch|inches|ml|l|%|pack|pcs?)?\b/gi;

export const PROMISE_PHRASES = [
  "free shipping",
  "lifetime warranty",
  "waterproof",
  "organic",
  "certified",
  "guaranteed",
  "same-day",
  "fda approved",
] as const;

export function extractFacts(text: string): Map<string, FactTuple> {
  const result = new Map<string, FactTuple>();
  const source = text || "";
  NUM_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = NUM_PATTERN.exec(source)) !== null) {
    const num = Number.parseFloat(match[1]);
    if (Number.isNaN(num)) continue;
    const unit = (match[2] || "").toLowerCase();
    const key = `${num}|${unit}`;
    const label = unit ? `${num}${unit}` : `${num}`;
    result.set(key, { value: num, unit, label });
  }
  return result;
}

export function extractPromises(text: string): Set<string> {
  const low = (text || "").toLowerCase();
  const found = new Set<string>();
  for (const phrase of PROMISE_PHRASES) {
    if (low.includes(phrase)) {
      found.add(phrase);
    }
  }
  return found;
}

export function checkRewrite(original: string, rewritten: string): FactualDiffResult {
  const origFacts = extractFacts(original);
  const nextFacts = extractFacts(rewritten);

  const addedFacts: FactTuple[] = [];
  for (const [k, v] of nextFacts.entries()) {
    if (!origFacts.has(k)) addedFacts.push(v);
  }
  addedFacts.sort((a, b) => a.value - b.value || a.unit.localeCompare(b.unit));

  const droppedFacts: FactTuple[] = [];
  for (const [k, v] of origFacts.entries()) {
    if (!nextFacts.has(k)) droppedFacts.push(v);
  }
  droppedFacts.sort((a, b) => a.value - b.value || a.unit.localeCompare(b.unit));

  const origPromises = extractPromises(original);
  const nextPromises = extractPromises(rewritten);
  const addedPromises = [...nextPromises].filter((p) => !origPromises.has(p)).sort();

  const safe = addedFacts.length === 0 && addedPromises.length === 0;
  const needsReview = addedFacts.length > 0 || droppedFacts.length > 0 || addedPromises.length > 0;

  return {
    addedFacts,
    droppedFacts,
    addedPromises,
    safe,
    needsReview,
  };
}

function wordsOf(text: string): string[] {
  return (text || "").toLowerCase().match(/[a-z0-9]+/g) || [];
}

export function scoreTitle(title: string, keyword: string): number {
  const words = wordsOf(title);
  const kw = (keyword || "").trim().toLowerCase();
  if (words.length === 0) return 0;
  let score = 0;
  if (kw && (title || "").toLowerCase().includes(kw)) {
    score += 50;
  }
  if (words.length >= 5 && words.length <= 12) {
    score += 30;
  } else if (words.length < 5) {
    score += 15;
  }
  const firstKw = kw.split(/\s+/)[0];
  if (firstKw && words[0] === firstKw) {
    score += 20;
  }
  return Math.min(score, 100);
}

export function scoreDescription(description: string, keyword: string, targetWords = 50): number {
  const words = wordsOf(description);
  const kw = (keyword || "").trim().toLowerCase();
  if (words.length === 0) return 0;
  let score = 0;
  const firstKw = kw.split(/\s+/)[0];
  const hits = firstKw ? words.filter((w) => w === firstKw).length : 0;
  if (hits >= 1) score += 40;
  if (words.length >= targetWords) score += 40;
  else if (words.length >= Math.round(targetWords / 2)) score += 20;
  if (hits <= Math.max(1, Math.floor(words.length / 20))) score += 20;
  return Math.min(score, 100);
}

export function scoreListing(
  title: string,
  description: string,
  keyword: string,
  tags: string[] = [],
  targetWords = 50
): SeoScoreResult {
  const t = scoreTitle(title, keyword);
  const d = scoreDescription(description, keyword, targetWords);
  const kw = (keyword || "").trim().toLowerCase();
  const tagHit = kw.length > 0 && tags.some((tag) => tag.trim().toLowerCase() === kw);
  const tg = tagHit ? 100 : 0;
  const total = Math.round(0.5 * t + 0.4 * d + 0.1 * tg);
  const grade: SeoScoreResult["grade"] = total >= 80 ? "strong" : total >= 50 ? "ok" : "weak";
  return { title: t, description: d, tags: tg, total, grade };
}

export function checkTitle(title: string, keywords: string[], maxLen = 140): TitleCheckResult {
  const length = (title || "").length;
  let status: TitleCheckResult["status"] = "ok";
  if (length === 0) status = "empty";
  else if (length > maxLen) status = "too-long";
  else if (length < 30) status = "too-short";

  const lowered = (title || "").toLowerCase();
  const missing = keywords.filter((k) => k.trim().length > 0 && !lowered.includes(k.toLowerCase()));
  const coverage =
    keywords.length === 0 ? 1 : Number(((keywords.length - missing.length) / keywords.length).toFixed(3));

  return { length, status, coverage, missing };
}

export interface GeneratedListing {
  optimizedTitle: string;
  bulletPoints: string[];
  fullDescription: string;
  seoKeywords: string[];
  pricingNotes: string;
  metaDescription: string;
  mode: "ai" | "deterministic";
}

export function buildDeterministicRewrite(params: {
  productName: string;
  currentDescription: string;
  targetAudience: string;
  price: string;
  category: string;
  keyword: string;
  tone?: string;
  titleMax?: number;
  metaMax?: number;
}): GeneratedListing {
  const name = params.productName.trim() || "Product";
  const category = params.category.trim() || "Everyday Goods";
  const audience = params.targetAudience.trim() || "discerning buyers";
  const keyword = params.keyword.trim() || name.toLowerCase();
  const price = params.price.trim();
  const tone = params.tone || "Direct & Factual";
  const titleMax = params.titleMax ?? 70;
  const metaMax = params.metaMax ?? 155;
  const source = params.currentDescription.trim();

  // Keep source sentences strictly intact so we do not invent numbers or promises.
  const cleanSource = source
    .replace(/\s+/g, " ")
    .trim();

  const toneLead =
    tone === "Warm & Lifestyle"
      ? `Designed to bring dependable comfort to ${audience},`
      : tone === "Technical Spec-First"
        ? `Built for repeatable performance in ${category.toLowerCase()} workflows,`
        : tone === "Minimalist Editorial"
          ? `A focused ${category.toLowerCase()} essential for ${audience}.`
          : `Built for ${audience} looking for a reliable ${category.toLowerCase()} staple.`;

  const baseTitle = `${name} — ${category}`;
  const optimizedTitle =
    baseTitle.length <= titleMax ? baseTitle : `${name}`.slice(0, titleMax).trim();

  const bulletPoints = [
    `Primary focus: ${name} tailored for ${audience}.`,
    cleanSource
      ? `Source details preserved verbatim: ${cleanSource.slice(0, 140)}${cleanSource.length > 140 ? "..." : ""}`
      : `Ready for catalog enrichment — add verified dimensions, materials, and care specs before publish.`,
    `Structured around keyword "${keyword}" without fluff or unverified claims.`,
    `Tone guardrail applied: ${tone} (${category} category profile).`,
    price
      ? `Listed at ${price} — pair with clear variant selection and shipping policy text.`
      : `Verify variant pricing and shipping details in Shopify before publishing.`,
  ];

  const fullDescription = [
    `${name} is a ${category.toLowerCase()} listing prepared with Copyledger's factual-diff guardrail. ${toneLead}`,
    cleanSource
      ? `Verified product copy: ${cleanSource}`
      : `This SKU currently has a thin source description. Before publishing to your storefront, add confirmed materials, sizing, and care guidance so shoppers have complete buying context.`,
    `Every line in this draft preserves only the numbers, units, and claims present in the source listing. Review the factual-diff panel below to confirm zero unintended spec drift before saving to the Change Ledger or exporting to CSV.`,
  ].join("\n\n");

  const seoKeywords = Array.from(
    new Set(
      [
        keyword,
        name.toLowerCase(),
        category.toLowerCase(),
        ...name
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length > 3),
        `${category.toLowerCase()} essentials`,
        `${name.toLowerCase()} review`,
      ].filter(Boolean)
    )
  ).slice(0, 10);

  const rawMeta = cleanSource
    ? `${name}: ${cleanSource}`
    : `${name} for ${audience}. Reviewed with factual-diff guardrails for ${category}.`;
  const metaDescription = rawMeta.slice(0, metaMax).trim();

  const pricingNotes = price
    ? `Current price point: ${price}. Keep value framing anchored strictly to verified specs rather than unsupported superlatives.`
    : "No price provided. Add SKU pricing to align title positioning and bundle recommendations.";

  return {
    optimizedTitle,
    bulletPoints,
    fullDescription,
    seoKeywords,
    pricingNotes,
    metaDescription,
    mode: "deterministic",
  };
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCatalogCsv(
  rows: Array<{
    sku: string;
    title: string;
    category: string;
    price: string;
    keyword: string;
    seoScore: number;
    status: string;
    description: string;
    metaDescription: string;
  }>
): string {
  const header = [
    "SKU",
    "Title",
    "Category",
    "Price",
    "Primary Keyword",
    "SEO Score",
    "Status",
    "Meta Description",
    "Description",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.sku,
        r.title,
        r.category,
        r.price,
        r.keyword,
        r.seoScore,
        r.status,
        r.metaDescription,
        r.description,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return lines.join("\n");
}
