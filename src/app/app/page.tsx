"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Download,
  History,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_SETTINGS,
  evaluateSku,
  type CatalogSku,
  type LedgerRevision,
  type WorkspaceSettings,
} from "@/lib/catalog-data";
import { buildCatalogCsv } from "@/lib/listing-guard";

type FilterMode = "all" | "weak" | "drift" | "buzzword" | "strong";

interface BulkResultItem {
  sku: string;
  productName: string;
  beforeSeo: number;
  afterSeo: number;
  seoDelta: number;
  safe: boolean;
  bannedHits: string[];
  addedFacts: string[];
  addedPromises: string[];
  compliancePassed: number;
  complianceTotal: number;
  committed: boolean;
}

export default function CatalogOverviewPage() {
  const [userRole, setUserRole] = useState<"admin" | "editor" | "viewer">("editor");
  const [catalog, setCatalog] = useState<CatalogSku[]>([]);
  const [ledger, setLedger] = useState<LedgerRevision[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [loaded, setLoaded] = useState(false);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Multi-select & bulk optimize
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkResults, setBulkResults] = useState<BulkResultItem[] | null>(null);

  // Import CSV modal
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");
  const [importing, setImporting] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    rowCount: number;
    skipped: number;
    mappedColumns: Record<string, string | null>;
  } | null>(null);

  // Add SKU modal
  const [addOpen, setAddOpen] = useState(false);
  const [newSku, setNewSku] = useState({
    sku: "",
    productName: "",
    title: "",
    category: "Kitchen & Dining",
    price: "$29.00",
    keyword: "",
    originalDescription: "",
  });

  const canEdit = userRole === "admin" || userRole === "editor";

  async function refreshAll() {
    try {
      const [meRes, catRes, ledRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/catalog"),
        fetch("/api/ledger"),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        if (me?.user?.role) setUserRole(me.user.role);
      }
      if (catRes.ok) {
        const data = await catRes.json();
        setCatalog(Array.isArray(data.items) ? data.items : []);
        if (data.settings) setSettings(data.settings);
      }
      if (ledRes.ok) {
        const data = await ledRes.json();
        setLedger(Array.isArray(data.revisions) ? data.revisions : []);
      }
    } catch {
      setBanner({ kind: "err", text: "Failed to load catalog from server." });
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/auth/me"), fetch("/api/catalog"), fetch("/api/ledger")])
      .then(async ([meRes, catRes, ledRes]) => {
        if (!active) return;
        if (meRes.ok) {
          const me = await meRes.json();
          if (me?.user?.role) setUserRole(me.user.role);
        }
        if (catRes.ok) {
          const data = await catRes.json();
          setCatalog(Array.isArray(data.items) ? data.items : []);
          if (data.settings) setSettings(data.settings);
        }
        if (ledRes.ok) {
          const data = await ledRes.json();
          setLedger(Array.isArray(data.revisions) ? data.revisions : []);
        }
      })
      .catch(() => {
        if (active) setBanner({ kind: "err", text: "Failed to load catalog from server." });
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const evaluated = useMemo(
    () =>
      catalog.map((sku) => {
        const result = evaluateSku(
          sku,
          settings.rules.targetDescriptionWords,
          settings.bannedBuzzwords,
          settings.rules
        );
        const hasDrift = sku.specDriftWarning || result.diff.needsReview;
        const hasBuzzword = result.bannedHits.length > 0;
        return { sku, ...result, hasDrift, hasBuzzword };
      }),
    [catalog, settings]
  );

  const stats = useMemo(() => {
    const total = evaluated.length;
    const weak = evaluated.filter((x) => x.seo.grade === "weak").length;
    const drift = evaluated.filter((x) => x.hasDrift || x.hasBuzzword).length;
    const rollbackReady = ledger.filter((r) => r.mode !== "rollback" && !r.rolledBack).length;
    return { total, weak, drift, rollbackReady };
  }, [evaluated, ledger]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluated.filter(({ sku, seo, hasDrift, hasBuzzword }) => {
      if (filter === "weak" && seo.grade !== "weak") return false;
      if (filter === "drift" && !hasDrift) return false;
      if (filter === "buzzword" && !hasBuzzword) return false;
      if (filter === "strong" && seo.grade !== "strong") return false;
      if (!q) return true;
      return (
        sku.sku.toLowerCase().includes(q) ||
        sku.productName.toLowerCase().includes(q) ||
        sku.title.toLowerCase().includes(q) ||
        sku.category.toLowerCase().includes(q)
      );
    });
  }, [evaluated, search, filter]);

  function toggleOne(skuCode: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(skuCode)) next.delete(skuCode);
      else next.add(skuCode);
      return next;
    });
  }

  function selectAllFiltered() {
    setSelected(new Set(filtered.map((x) => x.sku.sku)));
  }

  function selectWeak() {
    setSelected(new Set(evaluated.filter((x) => x.seo.grade === "weak").map((x) => x.sku.sku)));
  }

  function handleExportCsv() {
    const csv = buildCatalogCsv(
      evaluated.map(({ sku, seo, hasDrift, hasBuzzword }) => ({
        sku: sku.sku,
        title: sku.title,
        category: sku.category,
        price: sku.price,
        keyword: sku.keyword,
        seoScore: seo.total,
        status: hasDrift ? "spec-drift-review" : hasBuzzword ? "banned-buzzword" : seo.grade,
        description: sku.currentDescription,
        metaDescription: sku.metaDescription,
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `copyledger-catalog.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleBulkRun(commitSafe: boolean) {
    if (selected.size === 0) return;
    setBulkOpen(true);
    setBulkLoading(true);
    setBanner(null);
    try {
      const res = await fetch("/api/optimize-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skus: Array.from(selected), commitSafe }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: data.error || "Bulk optimization failed." });
        return;
      }
      setBulkResults(data.results || []);
      if (commitSafe) {
        setBanner({
          kind: "ok",
          text: `Committed ${data.committed} verified-safe rewrite(s) to Change Ledger (${data.flagged} flagged & held back).`,
        });
        setSelected(new Set());
        await refreshAll();
      }
    } catch {
      setBanner({ kind: "err", text: "Network error during bulk optimization." });
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setImportPreview(null);
  }

  async function handlePreviewCsv() {
    if (!csvText.trim()) return;
    setImporting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/catalog/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, previewOnly: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: data.error || "Could not parse CSV." });
        return;
      }
      setImportPreview({
        rowCount: data.rowCount,
        skipped: data.skipped,
        mappedColumns: data.mappedColumns,
      });
    } finally {
      setImporting(false);
    }
  }

  async function handleCommitCsv() {
    if (!csvText.trim()) return;
    setImporting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/catalog/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, duplicateMode, previewOnly: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: data.error || "CSV import failed." });
        return;
      }
      setBanner({
        kind: "ok",
        text: `Imported CSV: ${data.created} created, ${data.updated} updated, ${data.skipped} skipped.`,
      });
      setImportOpen(false);
      setCsvText("");
      setImportPreview(null);
      await refreshAll();
    } finally {
      setImporting(false);
    }
  }

  async function handleAddSku(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newSku),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ kind: "err", text: data.error || "Could not add SKU." });
      return;
    }
    setBanner({ kind: "ok", text: `Added SKU ${data.item.sku} to catalog.` });
    setAddOpen(false);
    setNewSku({
      sku: "",
      productName: "",
      title: "",
      category: "Kitchen & Dining",
      price: "$29.00",
      keyword: "",
      originalDescription: "",
    });
    await refreshAll();
  }

  async function handleDeleteSku(skuCode: string) {
    if (!confirm(`Delete SKU "${skuCode}" from the catalog? Ledger history will remain preserved.`)) {
      return;
    }
    const res = await fetch(`/api/catalog/${encodeURIComponent(skuCode)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setBanner({ kind: "err", text: data.error || "Failed to delete SKU." });
      return;
    }
    setBanner({ kind: "ok", text: `Removed SKU ${skuCode} from active catalog.` });
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(skuCode);
      return next;
    });
    await refreshAll();
  }

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm ${
            banner.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-200">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                SKUs Tracked
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Layers className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              {loaded ? stats.total : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">SQLite-backed workspace</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Weak Listings Flagged
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <TrendingDown className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              {loaded ? stats.weak : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">SEO score below 50</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Guard Warnings
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              {loaded ? stats.drift : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">Spec drift or banned buzzwords</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Rollback-Ready Changes
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <History className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              {loaded ? stats.rollbackReady : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">Tracked in Change Ledger</p>
          </CardContent>
        </Card>
      </div>

      {/* Catalog Table */}
      <Card className="border-slate-200">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base font-semibold text-slate-900">
              Catalog Audit Queue
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Server-persisted catalog with deterministic SEO scoring, factual-diff guard, CSV
              import/export, and bulk rewrites.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAddOpen(true)}
                  className="gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add SKU
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setImportOpen(true)}
                  className="gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import CSV
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={handleExportCsv} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Link
              href="/app/ledger"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5" />
              View Ledger
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Bulk Action Bar */}
          {canEdit && selected.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs">
              <span className="font-semibold text-emerald-900">
                {selected.size} SKU(s) selected for bulk rewrite
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelected(new Set())}
                  className="h-8 text-xs"
                >
                  Clear
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleBulkRun(false)}
                  disabled={bulkLoading}
                  className="h-8 text-xs border-emerald-300 text-emerald-900"
                >
                  Preview Diffs
                </Button>
                <Button
                  size="sm"
                  onClick={() => void handleBulkRun(true)}
                  disabled={bulkLoading}
                  className="h-8 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {bulkLoading ? "Running..." : `Rewrite & Commit Safe (${selected.size})`}
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search SKU, title, or category..."
                className="pl-9 h-9 text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={selectWeak}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Select Weak
                  </button>
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 mr-1"
                  >
                    Select All
                  </button>
                </>
              )}
              {(
                [
                  { id: "all", label: "All" },
                  { id: "weak", label: "Weak" },
                  { id: "drift", label: "Spec Drift" },
                  { id: "buzzword", label: "Buzzwords" },
                  { id: "strong", label: "Strong" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors border ${
                    filter === pill.id
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  {canEdit && <th className="w-10 px-4 py-3" />}
                  <th className="px-4 py-3 font-semibold">SKU</th>
                  <th className="px-4 py-3 font-semibold">Listing Title</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">SEO Score</th>
                  <th className="px-4 py-3 font-semibold">Channels</th>
                  <th className="px-4 py-3 font-semibold">Guard Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map(({ sku, seo, hasDrift, hasBuzzword, compliance, bannedHits }) => (
                  <tr key={sku.sku} className="hover:bg-slate-50/70 transition-colors">
                    {canEdit && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${sku.sku}`}
                          checked={selected.has(sku.sku)}
                          onChange={() => toggleOne(sku.sku)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                        />
                      </td>
                    )}
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                      {sku.sku}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{sku.title}</p>
                      <p className="text-xs text-slate-500">{sku.price}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{sku.category}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              seo.grade === "strong"
                                ? "bg-emerald-500"
                                : seo.grade === "ok"
                                  ? "bg-amber-400"
                                  : "bg-rose-500"
                            }`}
                            style={{ width: `${seo.total}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {seo.total}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-mono text-xs font-semibold ${
                          compliance.allPassed ? "text-emerald-700" : "text-slate-600"
                        }`}
                      >
                        {compliance.passedCount}/{compliance.totalCount}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {hasDrift ? (
                          <Badge className="bg-amber-50 text-amber-800 border-amber-200 gap-1 font-medium">
                            <AlertTriangle className="h-3 w-3" />
                            Drift warning
                          </Badge>
                        ) : seo.grade === "strong" && !hasBuzzword ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 font-medium">
                            <CheckCircle2 className="h-3 w-3" />
                            Verified
                          </Badge>
                        ) : (
                          <Badge className="bg-slate-100 text-slate-700 border-slate-200 font-medium">
                            Needs rewrite
                          </Badge>
                        )}
                        {hasBuzzword && (
                          <Badge
                            title={`Banned terms: ${bannedHits.join(", ")}`}
                            className="bg-rose-50 text-rose-700 border-rose-200 gap-1 font-medium"
                          >
                            <Ban className="h-3 w-3" />
                            {bannedHits.length} banned
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/app/optimizer?sku=${encodeURIComponent(sku.sku)}`}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                        >
                          <Sparkles className="h-3 w-3" />
                          Optimize
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Delete ${sku.sku}`}
                            onClick={() => void handleDeleteSku(sku.sku)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {loaded && filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={canEdit ? 8 : 7}
                      className="px-4 py-12 text-center text-sm text-slate-500"
                    >
                      {catalog.length === 0
                        ? "Your catalog is empty. Click Import CSV or Add SKU to get started."
                        : "No SKUs match your current filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Results Drawer/Card */}
      {bulkOpen && bulkResults && (
        <Card className="border-emerald-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">
                Bulk Rewrite Report ({bulkResults.length} SKU(s))
              </CardTitle>
              <CardDescription className="text-xs">
                Verified-safe drafts can be committed directly to the Change Ledger. Flagged SKUs
                require manual review in the Optimizer.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(false)}>
              Close
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Product</th>
                  <th className="py-2 pr-4">SEO Delta</th>
                  <th className="py-2 pr-4">Channels</th>
                  <th className="py-2 pr-4">Guardrail</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bulkResults.map((r) => (
                  <tr key={r.sku}>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-slate-700">{r.sku}</td>
                    <td className="py-2.5 pr-4 text-slate-900">{r.productName}</td>
                    <td className="py-2.5 pr-4 font-mono">
                      {r.beforeSeo} → <strong>{r.afterSeo}</strong>{" "}
                      <span className={r.seoDelta >= 0 ? "text-emerald-700" : "text-rose-700"}>
                        ({r.seoDelta >= 0 ? "+" : ""}
                        {r.seoDelta})
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono">
                      {r.compliancePassed}/{r.complianceTotal}
                    </td>
                    <td className="py-2.5 pr-4">
                      {r.safe && r.bannedHits.length === 0 ? (
                        <span className="text-emerald-700 font-semibold">Clean</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">
                          Flagged ({r.addedFacts.length} facts, {r.addedPromises.length} claims,{" "}
                          {r.bannedHits.length} banned)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5">
                      {r.committed ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
                          Committed
                        </Badge>
                      ) : (
                        <Badge variant="outline">Preview only</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Import Product CSV</h2>
                <p className="text-xs text-slate-500">
                  Auto-maps Shopify, WooCommerce, or generic CSV headers. HTML descriptions are
                  cleaned automatically for factual diffing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <Label htmlFor="csv-file">Upload CSV file</Label>
              <Input
                id="csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFileChange(e)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="csv-paste">Or paste CSV rows</Label>
              <Textarea
                id="csv-paste"
                className="min-h-36 font-mono text-xs"
                placeholder={`Variant SKU,Title,Body (HTML),Variant Price,Product Category,Tags\nSKU-001,Stainless Travel Tumbler,"<p>16 oz insulated tumbler.</p>",24.99,Outdoor,tumbler`}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setImportPreview(null);
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="font-semibold text-slate-700">Duplicate SKU handling:</span>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="radio"
                  name="dupMode"
                  checked={duplicateMode === "skip"}
                  onChange={() => setDuplicateMode("skip")}
                />
                Skip existing SKUs
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="radio"
                  name="dupMode"
                  checked={duplicateMode === "update"}
                  onChange={() => setDuplicateMode("update")}
                />
                Update existing SKUs
              </label>
            </div>

            {importPreview && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1">
                <p className="font-semibold text-emerald-900">
                  Ready to import {importPreview.rowCount} valid SKU(s) ({importPreview.skipped}{" "}
                  skipped)
                </p>
                <p className="text-emerald-800">
                  Mapped columns:{" "}
                  {Object.entries(importPreview.mappedColumns)
                    .filter(([, v]) => Boolean(v))
                    .map(([k, v]) => `${k}←"${v}"`)
                    .join(", ")}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setImportOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handlePreviewCsv()}
                disabled={importing || !csvText.trim()}
              >
                Preview Mapping
              </Button>
              <Button
                size="sm"
                onClick={() => void handleCommitCsv()}
                disabled={importing || !csvText.trim()}
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {importing ? "Importing..." : "Import SKUs"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Add Single SKU Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={(e) => void handleAddSku(e)}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Add Product SKU</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>SKU Code *</Label>
                <Input
                  required
                  className="font-mono text-sm"
                  placeholder="HT-NEW-901"
                  value={newSku.sku}
                  onChange={(e) => setNewSku((s) => ({ ...s, sku: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Price</Label>
                <Input
                  placeholder="$29.00"
                  value={newSku.price}
                  onChange={(e) => setNewSku((s) => ({ ...s, price: e.target.value }))}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Product Name *</Label>
                <Input
                  required
                  placeholder="Stainless Steel Pour-Over Kettle"
                  value={newSku.productName}
                  onChange={(e) => setNewSku((s) => ({ ...s, productName: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Input
                  value={newSku.category}
                  onChange={(e) => setNewSku((s) => ({ ...s, category: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Primary Keyword</Label>
                <Input
                  placeholder="pour-over kettle"
                  value={newSku.keyword}
                  onChange={(e) => setNewSku((s) => ({ ...s, keyword: e.target.value }))}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Verified Source Description</Label>
                <Textarea
                  className="min-h-24 text-sm"
                  placeholder="Paste verified dimensions, weight, materials, and care instructions..."
                  value={newSku.originalDescription}
                  onChange={(e) =>
                    setNewSku((s) => ({ ...s, originalDescription: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700">
                Save SKU
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
