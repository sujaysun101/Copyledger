"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  History,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_SETTINGS,
  type CatalogSku,
  type WorkspaceSettings,
} from "@/lib/catalog-data";
import {
  buildCatalogCsv,
  checkMarketplaceCompliance,
  checkRewrite,
  findBannedBuzzwords,
  scoreListing,
  type GeneratedListing,
} from "@/lib/listing-guard";

function OptimizerWorkspace() {
  const searchParams = useSearchParams();
  const initialSkuParam = searchParams.get("sku") || "";

  const [userRole, setUserRole] = useState<"admin" | "editor" | "viewer">("editor");
  const [catalog, setCatalog] = useState<CatalogSku[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [selectedSku, setSelectedSku] = useState<string>("");

  const [form, setForm] = useState({
    sku: "CUSTOM-001",
    productName: "",
    currentTitle: "",
    category: "Kitchen & Dining",
    price: "",
    targetAudience: "",
    keyword: "",
    sourceDescription: "",
    draftTitle: "",
    draftDescription: "",
    metaDescription: "",
  });

  const [generated, setGenerated] = useState<GeneratedListing | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  const canEdit = userRole === "admin" || userRole === "editor";

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/auth/me"), fetch("/api/catalog")])
      .then(async ([meRes, catRes]) => {
        if (!active) return;
        if (meRes.ok) {
          const me = await meRes.json();
          if (me?.user?.role) setUserRole(me.user.role);
        }
        if (catRes.ok) {
          const data = await catRes.json();
          const items: CatalogSku[] = Array.isArray(data.items) ? data.items : [];
          setCatalog(items);
          if (data.settings) setSettings(data.settings);
          const match = items.find((i) => i.sku === initialSkuParam) || items[0] || null;
          if (match) applySkuToForm(match);
        }
      })
      .catch(() => {
        if (active) setError("Failed to load workspace data.");
      });
    return () => {
      active = false;
    };
  }, [initialSkuParam]);

  function applySkuToForm(item: CatalogSku) {
    setSelectedSku(item.sku);
    setGenerated(null);
    setSavedMessage("");
    setError("");
    setForm({
      sku: item.sku,
      productName: item.productName,
      currentTitle: item.title,
      category: item.category,
      price: item.price,
      targetAudience: item.targetAudience,
      keyword: item.keyword,
      sourceDescription: item.originalDescription,
      draftTitle: item.title,
      draftDescription: item.currentDescription,
      metaDescription: item.metaDescription,
    });
  }

  function handleSelectSku(skuCode: string) {
    if (skuCode === "__custom__") {
      setSelectedSku("__custom__");
      setGenerated(null);
      setSavedMessage("");
      setForm({
        sku: `CUSTOM-${Math.floor(100 + Math.random() * 899)}`,
        productName: "",
        currentTitle: "",
        category: "General",
        price: "",
        targetAudience: "",
        keyword: "",
        sourceDescription: "",
        draftTitle: "",
        draftDescription: "",
        metaDescription: "",
      });
      return;
    }
    const found = catalog.find((i) => i.sku === skuCode);
    if (found) applySkuToForm(found);
  }

  const liveDiff = useMemo(
    () => checkRewrite(form.sourceDescription, form.draftDescription),
    [form.sourceDescription, form.draftDescription]
  );

  const liveBannedHits = useMemo(
    () =>
      findBannedBuzzwords(
        `${form.draftTitle} ${form.draftDescription}`,
        settings.bannedBuzzwords
      ),
    [form.draftTitle, form.draftDescription, settings.bannedBuzzwords]
  );

  const liveSafe = liveDiff.safe && liveBannedHits.length === 0;

  const liveSeo = useMemo(
    () =>
      scoreListing(
        form.draftTitle,
        form.draftDescription,
        form.keyword || form.productName,
        form.keyword ? [form.keyword] : [],
        settings.rules.targetDescriptionWords
      ),
    [
      form.draftTitle,
      form.draftDescription,
      form.keyword,
      form.productName,
      settings.rules.targetDescriptionWords,
    ]
  );

  const liveCompliance = useMemo(
    () =>
      checkMarketplaceCompliance(
        form.draftTitle,
        form.draftDescription,
        form.metaDescription,
        settings.rules
      ),
    [form.draftTitle, form.draftDescription, form.metaDescription, settings.rules]
  );

  async function runRewrite() {
    if (!form.productName.trim()) {
      setError("Please enter a product name first.");
      return;
    }
    setLoading(true);
    setError("");
    setSavedMessage("");
    try {
      const res = await fetch("/api/optimize-listing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: form.productName,
          currentDescription: form.sourceDescription,
          targetAudience: form.targetAudience,
          price: form.price,
          category: form.category,
          keyword: form.keyword || form.productName,
          tone: settings.tonePreset,
          titleMax: settings.rules.shopifyTitleMax,
          metaMax: settings.rules.shopifyMetaMax,
          targetWords: settings.rules.targetDescriptionWords,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate listing rewrite.");
        return;
      }
      setGenerated(data);
      setForm((prev) => ({
        ...prev,
        draftTitle: data.optimizedTitle || prev.draftTitle,
        draftDescription: data.fullDescription || prev.draftDescription,
        metaDescription: data.metaDescription || prev.metaDescription,
      }));
    } catch {
      setError("Network error while optimizing listing.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveToLedger() {
    if (!form.productName.trim()) return;
    setSaving(true);
    setError("");
    setSavedMessage("");
    try {
      const res = await fetch("/api/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: form.sku,
          productName: form.productName,
          category: form.category,
          price: form.price,
          targetAudience: form.targetAudience,
          keyword: form.keyword || form.productName,
          sourceDescription: form.sourceDescription,
          draftTitle: form.draftTitle,
          draftDescription: form.draftDescription,
          metaDescription: form.metaDescription,
          mode: generated?.mode === "ai" ? "ai" : "deterministic",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save revision.");
        return;
      }
      const savedSku = data.sku as CatalogSku;
      setCatalog((prev) => {
        const exists = prev.some((i) => i.sku === savedSku.sku);
        return exists
          ? prev.map((i) => (i.sku === savedSku.sku ? savedSku : i))
          : [savedSku, ...prev];
      });
      setSelectedSku(savedSku.sku);
      setSavedMessage(
        `Revision ${data.revision.id} persisted to database & Change Ledger (server verified: ${
          data.revision.safe ? "safe" : "flagged for review"
        }).`
      );
    } catch {
      setError("Network error while saving revision.");
    } finally {
      setSaving(false);
    }
  }

  function handleExportCurrentCsv() {
    const csv = buildCatalogCsv([
      {
        sku: form.sku,
        title: form.draftTitle,
        category: form.category,
        price: form.price,
        keyword: form.keyword,
        seoScore: liveSeo.total,
        status: liveSafe ? "verified" : "review-required",
        description: form.draftDescription,
        metaDescription: form.metaDescription,
      },
    ]);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${form.sku.toLowerCase()}-copyledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          You are signed in with the <strong>viewer</strong> role (read-only). Generating rewrites
          and saving ledger revisions require the <strong>editor</strong> or <strong>admin</strong>{" "}
          role.
        </div>
      )}

      {/* Top Toolbar */}
      <Card className="border-slate-200">
        <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-end md:justify-between">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="sku-select" className="text-xs font-semibold text-slate-600">
              Select SKU from Catalog (or paste custom)
            </Label>
            <select
              id="sku-select"
              value={selectedSku}
              onChange={(e) => handleSelectSku(e.target.value)}
              className="flex h-10 w-full max-w-md rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              {catalog.map((item) => (
                <option key={item.sku} value={item.sku}>
                  {item.sku} — {item.productName}
                </option>
              ))}
              <option value="__custom__">+ Paste custom SKU</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-slate-100 text-slate-700 border-slate-200 font-medium">
              Tone: {settings.tonePreset}
            </Badge>
            <Button variant="outline" size="sm" onClick={handleExportCurrentCsv} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              Export SKU CSV
            </Button>
            <Button
              size="sm"
              onClick={() => void runRewrite()}
              disabled={loading || !canEdit}
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loading ? "Rewriting..." : "Generate Rewrite"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {savedMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {savedMessage}
          </span>
          <Link
            href="/app/ledger"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-900 underline"
          >
            <History className="h-3.5 w-3.5" />
            View in Change Ledger
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Source & Draft Editor */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Source SKU Data</CardTitle>
              <CardDescription className="text-xs">
                Anchor truth for the factual-diff guard. Any number, unit, or promise added outside
                this box will be flagged server-side on save.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>SKU Code</Label>
                  <Input
                    className="font-mono text-sm"
                    value={form.sku}
                    onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Product Name *</Label>
                  <Input
                    value={form.productName}
                    onChange={(e) => setForm((f) => ({ ...f, productName: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Input
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Price</Label>
                  <Input
                    placeholder="$29.99"
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Primary SEO Keyword</Label>
                  <Input
                    placeholder="e.g. bamboo cutting board"
                    value={form.keyword}
                    onChange={(e) => setForm((f) => ({ ...f, keyword: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Target Audience</Label>
                  <Input
                    placeholder="e.g. Home cooks"
                    value={form.targetAudience}
                    onChange={(e) => setForm((f) => ({ ...f, targetAudience: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Original Source Description</Label>
                <Textarea
                  className="min-h-24 text-sm"
                  placeholder="Paste the existing verified product description..."
                  value={form.sourceDescription}
                  onChange={(e) => setForm((f) => ({ ...f, sourceDescription: e.target.value }))}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold">Rewritten Draft</CardTitle>
                <CardDescription className="text-xs">
                  Every keystroke updates the live factual-diff, banned-buzzword, SEO, and
                  marketplace compliance guards.
                </CardDescription>
              </div>
              {generated && (
                <Badge
                  className={
                    generated.mode === "ai"
                      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                  }
                >
                  {generated.mode === "ai" ? "Claude AI Rewrite" : "Deterministic Guard Draft"}
                </Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Draft Title</Label>
                  <span
                    className={`font-mono text-[11px] ${
                      form.draftTitle.length > settings.rules.shopifyTitleMax
                        ? "text-amber-700 font-semibold"
                        : "text-slate-500"
                    }`}
                  >
                    {form.draftTitle.length} / {settings.rules.shopifyTitleMax} Shopify chars
                  </span>
                </div>
                <Input
                  value={form.draftTitle}
                  onChange={(e) => setForm((f) => ({ ...f, draftTitle: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Draft Description</Label>
                <Textarea
                  className="min-h-36 text-sm leading-relaxed"
                  value={form.draftDescription}
                  onChange={(e) => setForm((f) => ({ ...f, draftDescription: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Meta Description</Label>
                  <span
                    className={`font-mono text-[11px] ${
                      form.metaDescription.length > settings.rules.shopifyMetaMax
                        ? "text-amber-700 font-semibold"
                        : "text-slate-500"
                    }`}
                  >
                    {form.metaDescription.length} / {settings.rules.shopifyMetaMax} chars
                  </span>
                </div>
                <Textarea
                  className="min-h-20 text-sm"
                  value={form.metaDescription}
                  onChange={(e) => setForm((f) => ({ ...f, metaDescription: e.target.value }))}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-xs text-slate-500">
                  Server recomputes all guard checks on save so audit history cannot be spoofed.
                </p>
                <Button
                  onClick={() => void handleSaveToLedger()}
                  disabled={saving || !canEdit}
                  className="gap-2 bg-slate-900 text-white hover:bg-slate-800"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Revision to Change Ledger"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Guardrails, Compliance & SEO */}
        <div className="space-y-6 lg:col-span-5">
          <Card
            className={
              liveSafe
                ? "border-emerald-200 bg-emerald-50/30"
                : "border-amber-300 bg-amber-50/30"
            }
          >
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  {liveSafe ? (
                    <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-amber-600" />
                  )}
                  Factual-Diff &amp; Brand Guard
                </CardTitle>
                <Badge
                  className={
                    liveSafe
                      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                      : "bg-amber-100 text-amber-900 border-amber-300"
                  }
                >
                  {liveSafe ? "Safe" : "Review Required"}
                </Badge>
              </div>
              <CardDescription className="text-xs text-slate-600">
                Catches added numbers, dropped specs, risky promises, and workspace banned
                buzzwords.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Added numbers / units
                </p>
                {liveDiff.addedFacts.length === 0 ? (
                  <p className="mt-1 text-xs text-emerald-700">None detected.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {liveDiff.addedFacts.map((fact) => (
                      <span
                        key={fact.label}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-100 px-2 py-0.5 font-mono text-xs font-semibold text-red-800"
                      >
                        <AlertTriangle className="h-3 w-3" />+{fact.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Added promise claims
                </p>
                {liveDiff.addedPromises.length === 0 ? (
                  <p className="mt-1 text-xs text-emerald-700">None detected.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {liveDiff.addedPromises.map((promise) => (
                      <span
                        key={promise}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800"
                      >
                        +{promise}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Banned buzzwords
                </p>
                {liveBannedHits.length === 0 ? (
                  <p className="mt-1 text-xs text-emerald-700">No banned buzzwords found.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {liveBannedHits.map((term) => (
                      <span
                        key={term}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-900"
                      >
                        <Ban className="h-3 w-3" />
                        {term}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Dropped source numbers / units
                </p>
                {liveDiff.droppedFacts.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-600">All source specs retained.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {liveDiff.droppedFacts.map((fact) => (
                      <span
                        key={fact.label}
                        className="inline-flex items-center rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900"
                      >
                        −{fact.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">Marketplace Compliance</CardTitle>
                <Badge
                  className={
                    liveCompliance.allPassed
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                  }
                >
                  {liveCompliance.passedCount}/{liveCompliance.totalCount} Passed
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Checked against your configured rules in Voice &amp; Rules.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {liveCompliance.checks.map((c) => (
                <div
                  key={`${c.channel}-${c.metric}`}
                  className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    {c.passed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-rose-500" />
                    )}
                    {c.channel} &middot; {c.metric}
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      c.passed ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {c.actual} / {c.kind === "max" ? `≤${c.limit}` : `≥${c.limit}`}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-slate-200">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">Deterministic SEO Score</CardTitle>
                <span className="font-mono text-2xl font-bold text-slate-900">
                  {liveSeo.total}
                  <span className="text-sm font-normal text-slate-400">/100</span>
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { label: "Title score (50% weight)", val: liveSeo.title },
                { label: "Description depth (40% weight)", val: liveSeo.description },
                { label: "Tag match (10% weight)", val: liveSeo.tags },
              ].map((metric) => (
                <div key={metric.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">{metric.label}</span>
                    <span className="font-mono font-semibold text-slate-900">{metric.val}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        metric.val >= 80
                          ? "bg-emerald-500"
                          : metric.val >= 50
                            ? "bg-amber-400"
                            : "bg-rose-500"
                      }`}
                      style={{ width: `${metric.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {generated && generated.bulletPoints.length > 0 && (
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Suggested Bullet Points</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <ul className="space-y-2 text-xs leading-relaxed text-slate-700">
                  {generated.bulletPoints.map((bp, idx) => (
                    <li key={idx} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{bp}</span>
                    </li>
                  ))}
                </ul>
                {generated.seoKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-2 border-t border-slate-100">
                    {generated.seoKeywords.map((kw) => (
                      <Badge key={kw} variant="secondary" className="text-[11px] font-normal">
                        {kw}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OptimizerPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <OptimizerWorkspace />
    </Suspense>
  );
}
