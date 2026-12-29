import {
  DEFAULT_MARKETPLACE_RULES,
  checkMarketplaceCompliance,
  checkRewrite,
  findBannedBuzzwords,
  scoreListing,
  type MarketplaceRules,
} from "./listing-guard";

export interface CatalogSku {
  sku: string;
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
  updatedAt: string;
  lastAuthor: string;
  specDriftWarning: boolean;
}

export interface LedgerRevision {
  id: string;
  sku: string;
  productName: string;
  author: string;
  timestamp: string;
  mode: "ai" | "deterministic" | "rollback" | "import";
  summary: string;
  before: {
    title: string;
    description: string;
    metaDescription: string;
    seoScore: number;
  };
  after: {
    title: string;
    description: string;
    metaDescription: string;
    seoScore: number;
  };
  addedFacts: string[];
  droppedFacts: string[];
  addedPromises: string[];
  bannedHits?: string[];
  safe: boolean;
  rolledBack?: boolean;
}

export interface WorkspaceSettings {
  tonePreset:
    | "Direct & Factual"
    | "Warm & Lifestyle"
    | "Technical Spec-First"
    | "Minimalist Editorial";
  bannedBuzzwords: string;
  brandNotes: string;
  rules: MarketplaceRules;
  shopifyDomain?: string;
  shopifyDryRun?: boolean;
}

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  tonePreset: "Direct & Factual",
  bannedBuzzwords: "revolutionary, game-changing, ultimate, best-in-class, miracle",
  brandNotes:
    "Lead with concrete materials and dimensions from the source SKU. Never claim waterproof, organic, or warranty terms unless verified in source data.",
  rules: { ...DEFAULT_MARKETPLACE_RULES },
};

export const STARTER_CATALOG: CatalogSku[] = [
  {
    sku: "HT-KIT-104",
    productName: "End-Grain Bamboo Cutting Board Set",
    title: "Bamboo Board",
    category: "Kitchen & Dining",
    price: "$34.99",
    targetAudience: "Home cooks and meal preppers",
    keyword: "bamboo cutting board",
    tags: ["kitchen", "prep", "bamboo"],
    originalDescription:
      "3-piece bamboo cutting board set. Sizes: 15x10 in, 12x8 in, 9x6 in. Hand wash only. Juice groove on large board.",
    currentDescription:
      "3-piece bamboo cutting board set. Sizes: 15x10 in, 12x8 in, 9x6 in. Hand wash only. Juice groove on large board.",
    metaDescription: "3-piece bamboo cutting board set with juice groove.",
    updatedAt: "2026-12-20T14:12:00.000Z",
    lastAuthor: "CSV Import",
    specDriftWarning: false,
  },
  {
    sku: "HT-TRL-218",
    productName: "Insulated Steel Camp Mug",
    title: "Camp Mug 12oz",
    category: "Outdoor & Trail",
    price: "$24.00",
    targetAudience: "Campers, hikers, commuters",
    keyword: "insulated camp mug",
    tags: ["insulated camp mug", "camping", "coffee"],
    originalDescription:
      "12 oz stainless steel double-wall camp mug with press-in lid. Weighs 240 g. Keeps drinks hot for 3 hours.",
    currentDescription:
      "12 oz stainless steel double-wall waterproof camp mug with lifetime warranty. Weighs 240 g. Keeps drinks hot for 5 hours.",
    metaDescription: "12 oz stainless steel double-wall camp mug for trail mornings.",
    updatedAt: "2026-12-22T18:40:00.000Z",
    lastAuthor: "Legacy AI Draft",
    specDriftWarning: true,
  },
  {
    sku: "HT-HOM-302",
    productName: "Stoneware Pour-Over Coffee Dripper",
    title: "Stoneware Pour-Over Coffee Dripper — Matte Slate",
    category: "Coffee & Tea",
    price: "$28.50",
    targetAudience: "Specialty coffee drinkers",
    keyword: "pour-over coffee dripper",
    tags: ["pour-over coffee dripper", "coffee", "ceramic"],
    originalDescription:
      "Matte stoneware cone dripper sized for #2 paper filters. Holds 1 to 2 cups per brew. Dishwasher safe top rack. Diameter 115 mm.",
    currentDescription:
      "Stoneware pour-over coffee dripper designed for consistent extraction with standard #2 paper filters. Sized to brew 1 to 2 cups with a 115 mm rim diameter, this matte stoneware cone fits cleanly over standard mugs and carafes. Rinse easily or place on the top rack of your dishwasher between morning pours.",
    metaDescription:
      "Matte stoneware pour-over coffee dripper sized for #2 paper filters and 1 to 2 cup brews. Top-rack dishwasher safe.",
    updatedAt: "2026-12-24T10:05:00.000Z",
    lastAuthor: "Demo Catalog Manager",
    specDriftWarning: false,
  },
  {
    sku: "HT-KIT-119",
    productName: "Cast Iron Skillet Care Brush",
    title: "Cast Iron Brush",
    category: "Kitchen & Dining",
    price: "$16.00",
    targetAudience: "Cast iron cookware owners",
    keyword: "cast iron brush",
    tags: ["cast iron", "cleaning"],
    originalDescription:
      "Beechwood handle scrubber with stiff tampico bristles. Length 21 cm. Rinse and air dry.",
    currentDescription:
      "Beechwood handle scrubber with stiff tampico bristles. Length 21 cm. Rinse and air dry.",
    metaDescription: "Wooden cast iron skillet brush with stiff bristles.",
    updatedAt: "2026-12-19T11:30:00.000Z",
    lastAuthor: "CSV Import",
    specDriftWarning: false,
  },
  {
    sku: "HT-TRL-245",
    productName: "Canvas Utility Tool Roll",
    title: "Waxed Canvas Tool Roll Organizer — 12 Pockets",
    category: "Outdoor & Trail",
    price: "$46.00",
    targetAudience: "Overlanders, mechanics, woodworkers",
    keyword: "canvas tool roll",
    tags: ["canvas tool roll", "storage", "workshop"],
    originalDescription:
      "Heavyweight 16 oz waxed canvas roll with 12 tool slots and brass buckles. Unrolled width 52 cm.",
    currentDescription:
      "Heavyweight 16 oz waxed canvas roll with 12 tool slots and brass buckles. Unrolled width 52 cm. Folds flat for truck boxes or workbench drawers.",
    metaDescription: "16 oz waxed canvas tool roll with 12 slots and brass buckles.",
    updatedAt: "2026-12-21T16:22:00.000Z",
    lastAuthor: "Demo Catalog Manager",
    specDriftWarning: false,
  },
  {
    sku: "HT-HOM-315",
    productName: "Merino Wool Throw Blanket",
    title: "Wool Throw",
    category: "Home Goods",
    price: "$118.00",
    targetAudience: "Design-conscious homeowners, gift buyers",
    keyword: "merino wool throw",
    tags: ["home", "blanket"],
    originalDescription:
      "100% merino wool throw blanket, 50x70 inches. Weight 1.1 kg. Dry clean recommended.",
    currentDescription:
      "100% organic merino wool throw blanket, 50x70 inches. Weight 1.1 kg. Guaranteed pill-free with free shipping.",
    metaDescription: "Soft merino wool blanket 50x70 inches.",
    updatedAt: "2026-12-23T09:15:00.000Z",
    lastAuthor: "Legacy AI Draft",
    specDriftWarning: true,
  },
  {
    sku: "HT-COF-408",
    productName: "Electric Gooseneck Kettle",
    title: "Gooseneck Kettle 0.8L — Matte Black",
    category: "Coffee & Tea",
    price: "$89.00",
    targetAudience: "Pour-over coffee and loose-leaf tea brewers",
    keyword: "gooseneck kettle",
    tags: ["gooseneck kettle", "coffee", "tea"],
    originalDescription:
      "0.8 l stainless steel electric gooseneck kettle with 1200W base and hold-temp mode. Auto shutoff after 60 minutes.",
    currentDescription:
      "0.8 l stainless steel electric gooseneck kettle with a 1200W heating base and built-in hold-temp mode for steady pour-over control. Designed for coffee and loose-leaf tea drinkers who want measured flow without guesswork, complete with automatic shutoff after 60 minutes of idle time.",
    metaDescription:
      "0.8 l matte black electric gooseneck kettle with 1200W base, hold-temp mode, and 60-minute auto shutoff.",
    updatedAt: "2026-12-25T13:50:00.000Z",
    lastAuthor: "Demo Catalog Manager",
    specDriftWarning: false,
  },
  {
    sku: "HT-WEL-512",
    productName: "Refillable Amber Glass Soap Dispenser",
    title: "Amber Glass Dispenser Set (2 Pack)",
    category: "Home Goods",
    price: "$29.00",
    targetAudience: "Minimalist kitchens and bathrooms",
    keyword: "amber glass soap dispenser",
    tags: ["kitchen", "bath", "glass"],
    originalDescription:
      "2 pack of 16 oz amber glass pump bottles with matte black stainless pumps. Includes 4 waterproof labels.",
    currentDescription:
      "2 pack of 16 oz amber glass pump bottles with matte black stainless pumps. Includes 4 waterproof labels.",
    metaDescription: "2 pack amber glass 16 oz soap dispensers.",
    updatedAt: "2026-12-18T15:00:00.000Z",
    lastAuthor: "CSV Import",
    specDriftWarning: false,
  },
];

export const STARTER_LEDGER: LedgerRevision[] = [
  {
    id: "rev_904",
    sku: "HT-COF-408",
    productName: "Electric Gooseneck Kettle",
    author: "Demo Catalog Manager",
    timestamp: "2026-12-25T13:50:00.000Z",
    mode: "deterministic",
    summary: "Expanded thin spec line with SEO phrasing; verified zero added facts.",
    before: {
      title: "Kettle 0.8L",
      description:
        "0.8 l stainless steel electric gooseneck kettle with 1200W base and hold-temp mode. Auto shutoff after 60 minutes.",
      metaDescription: "Electric gooseneck kettle.",
      seoScore: 44,
    },
    after: {
      title: "Gooseneck Kettle 0.8L — Matte Black",
      description:
        "0.8 l stainless steel electric gooseneck kettle with a 1200W heating base and built-in hold-temp mode for steady pour-over control. Designed for coffee and loose-leaf tea drinkers who want measured flow without guesswork, complete with automatic shutoff after 60 minutes of idle time.",
      metaDescription:
        "0.8 l matte black electric gooseneck kettle with 1200W base, hold-temp mode, and 60-minute auto shutoff.",
      seoScore: 86,
    },
    addedFacts: [],
    droppedFacts: [],
    addedPromises: [],
    safe: true,
  },
  {
    id: "rev_903",
    sku: "HT-HOM-315",
    productName: "Merino Wool Throw Blanket",
    author: "Legacy AI Draft",
    timestamp: "2026-12-23T09:15:00.000Z",
    mode: "ai",
    summary: "Flagged by Factual-Diff Guard: added unverified promises before publish.",
    before: {
      title: "Wool Throw",
      description: "100% merino wool throw blanket, 50x70 inches. Weight 1.1 kg. Dry clean recommended.",
      metaDescription: "Merino wool throw.",
      seoScore: 36,
    },
    after: {
      title: "Wool Throw",
      description:
        "100% organic merino wool throw blanket, 50x70 inches. Weight 1.1 kg. Guaranteed pill-free with free shipping.",
      metaDescription: "Soft merino wool blanket 50x70 inches.",
      seoScore: 36,
    },
    addedFacts: [],
    droppedFacts: [],
    addedPromises: ["organic", "guaranteed", "free shipping"],
    safe: false,
  },
  {
    id: "rev_902",
    sku: "HT-TRL-218",
    productName: "Insulated Steel Camp Mug",
    author: "Legacy AI Draft",
    timestamp: "2026-12-22T18:40:00.000Z",
    mode: "ai",
    summary: "Flagged by Factual-Diff Guard: changed heat retention from 3 hours to 5 hours and added claims.",
    before: {
      title: "Camp Mug 12oz",
      description: "12 oz stainless steel double-wall camp mug with press-in lid. Weighs 240 g. Keeps drinks hot for 3 hours.",
      metaDescription: "12 oz stainless camp mug.",
      seoScore: 44,
    },
    after: {
      title: "Camp Mug 12oz",
      description:
        "12 oz stainless steel double-wall waterproof camp mug with lifetime warranty. Weighs 240 g. Keeps drinks hot for 5 hours.",
      metaDescription: "12 oz stainless steel double-wall camp mug for trail mornings.",
      seoScore: 44,
    },
    addedFacts: ["5"],
    droppedFacts: ["3"],
    addedPromises: ["waterproof", "lifetime warranty"],
    safe: false,
  },
  {
    id: "rev_901",
    sku: "HT-HOM-302",
    productName: "Stoneware Pour-Over Coffee Dripper",
    author: "Demo Catalog Manager",
    timestamp: "2026-12-24T10:05:00.000Z",
    mode: "deterministic",
    summary: "Optimized title and description for #2 filter searches with 0 spec drift.",
    before: {
      title: "Coffee Dripper",
      description: "Matte stoneware cone dripper sized for #2 paper filters. Holds 1 to 2 cups per brew. Dishwasher safe top rack. Diameter 115 mm.",
      metaDescription: "Stoneware coffee dripper.",
      seoScore: 42,
    },
    after: {
      title: "Stoneware Pour-Over Coffee Dripper — Matte Slate",
      description:
        "Stoneware pour-over coffee dripper designed for consistent extraction with standard #2 paper filters. Sized to brew 1 to 2 cups with a 115 mm rim diameter, this matte stoneware cone fits cleanly over standard mugs and carafes. Rinse easily or place on the top rack of your dishwasher between morning pours.",
      metaDescription:
        "Matte stoneware pour-over coffee dripper sized for #2 paper filters and 1 to 2 cup brews. Top-rack dishwasher safe.",
      seoScore: 86,
    },
    addedFacts: [],
    droppedFacts: [],
    addedPromises: [],
    safe: true,
  },
];

export function evaluateSku(
  sku: CatalogSku,
  targetWords = 50,
  bannedBuzzwords = "",
  rules: MarketplaceRules = DEFAULT_MARKETPLACE_RULES
) {
  const seo = scoreListing(sku.title, sku.currentDescription, sku.keyword, sku.tags, targetWords);
  const diff = checkRewrite(sku.originalDescription, sku.currentDescription);
  const bannedHits = bannedBuzzwords
    ? findBannedBuzzwords(`${sku.title} ${sku.currentDescription}`, bannedBuzzwords)
    : [];
  const compliance = checkMarketplaceCompliance(
    sku.title,
    sku.currentDescription,
    sku.metaDescription,
    rules
  );
  return { seo, diff, bannedHits, compliance };
}
