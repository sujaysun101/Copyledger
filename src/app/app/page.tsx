"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  History,
  Layers,
  Search,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { evaluateSku, type CatalogSku, type LedgerRevision } from "@/lib/catalog-data";
import { buildCatalogCsv } from "@/lib/listing-guard";
import { loadCatalog, loadLedger, loadSettings } from "@/lib/storage";

type FilterMode = "all" | "weak" | "drift" | "strong";

export default function CatalogOverviewPage() {
  const [userKey, setUserKey] = useState<string>("demo");
  const [catalog, setCatalog] = useState<CatalogSku[]>([]);
  const [ledger, setLedger] = useState<LedgerRevision[]>([]);
  const [targetWords, setTargetWords] = useState<number>(50);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const key = data?.user?.id || "demo";
        setUserKey(key);
        setCatalog(loadCatalog(key));
        setLedger(loadLedger(key));
        setTargetWords(loadSettings(key).rules.targetDescriptionWords);
        setLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setCatalog(loadCatalog("demo"));
        setLedger(loadLedger("demo"));
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const evaluated = useMemo(
    () =>
      catalog.map((sku) => {
        const result = evaluateSku(sku, targetWords);
        const hasDrift = sku.specDriftWarning || result.diff.needsReview;
        return { sku, ...result, hasDrift };
      }),
    [catalog, targetWords]
  );

  const stats = useMemo(() => {
    const total = evaluated.length;
    const weak = evaluated.filter((x) => x.seo.grade === "weak").length;
    const drift = evaluated.filter((x) => x.hasDrift).length;
    const rollbackReady = ledger.filter((r) => !r.rolledBack).length;
    return { total, weak, drift, rollbackReady };
  }, [evaluated, ledger]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluated.filter(({ sku, seo, hasDrift }) => {
      if (filter === "weak" && seo.grade !== "weak") return false;
      if (filter === "drift" && !hasDrift) return false;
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

  function handleExportCsv() {
    const csv = buildCatalogCsv(
      evaluated.map(({ sku, seo, hasDrift }) => ({
        sku: sku.sku,
        title: sku.title,
        category: sku.category,
        price: sku.price,
        keyword: sku.keyword,
        seoScore: seo.total,
        status: hasDrift ? "spec-drift-review" : seo.grade,
        description: sku.currentDescription,
        metaDescription: sku.metaDescription,
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `copyledger-catalog-${userKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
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
            <p className="mt-1 text-xs text-slate-500">Active catalog queue</p>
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
                Spec-Drift Warnings
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              {loaded ? stats.drift : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">Added facts or promises</p>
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
              Deterministic SEO scoring and factual-diff status for every SKU. Click Optimize to
              rewrite with guardrails.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "weak", label: "Weak" },
                  { id: "drift", label: "Spec Drift" },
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
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">SKU</th>
                  <th className="px-4 py-3 font-semibold">Listing Title</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">SEO Score</th>
                  <th className="px-4 py-3 font-semibold">Guard Status</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map(({ sku, seo, hasDrift }) => (
                  <tr key={sku.sku} className="hover:bg-slate-50/70 transition-colors">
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
                      {hasDrift ? (
                        <Badge className="bg-amber-50 text-amber-800 border-amber-200 gap-1 font-medium">
                          <AlertTriangle className="h-3 w-3" />
                          Drift warning
                        </Badge>
                      ) : seo.grade === "strong" ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 font-medium">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified
                        </Badge>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-700 border-slate-200 font-medium">
                          Needs rewrite
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(sku.updatedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/app/optimizer?sku=${encodeURIComponent(sku.sku)}`}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                      >
                        <Sparkles className="h-3 w-3" />
                        Optimize
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}

                {loaded && filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                      No SKUs match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
