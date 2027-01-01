// MongoDB 7 index bootstrap for Vellum versioned listing diffs (no Supabase).
db.listing_diffs.createIndex({ sku: 1, created_at: -1 });
db.brand_voice_rules.createIndex({ owner_id: 1, category: 1 }, { unique: true });
