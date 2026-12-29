"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Lock,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { LedgerRevision } from "@/lib/catalog-data";

type LedgerFilter = "all" | "active" | "flagged" | "rolled_back";

export default function ChangeLedgerPage() {
  const [userRole, setUserRole] = useState<"admin" | "editor" | "viewer">("editor");
  const [ledger, setLedger] = useState<LedgerRevision[]>([]);
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  const canRollback = userRole === "admin";

  async function loadAll() {
    const [meRes, ledRes] = await Promise.all([fetch("/api/auth/me"), fetch("/api/ledger")]);
    if (meRes.ok) {
      const me = await meRes.json();
      if (me?.user?.role) setUserRole(me.user.role);
    }
    if (ledRes.ok) {
      const data = await ledRes.json();
      const revs: LedgerRevision[] = Array.isArray(data.revisions) ? data.revisions : [];
      setLedger(revs);
      if (!expandedId && revs[0]) setExpandedId(revs[0].id);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/auth/me"), fetch("/api/ledger")])
      .then(async ([meRes, ledRes]) => {
        if (!active) return;
        if (meRes.ok) {
          const me = await meRes.json();
          if (me?.user?.role) setUserRole(me.user.role);
        }
        if (ledRes.ok) {
          const data = await ledRes.json();
          const revs: LedgerRevision[] = Array.isArray(data.revisions) ? data.revisions : [];
          setLedger(revs);
          if (revs[0]) setExpandedId(revs[0].id);
        }
      })
      .catch(() => {
        if (active) setNotice({ kind: "err", text: "Failed to load Change Ledger." });
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    return ledger.filter((rev) => {
      if (filter === "active" && rev.rolledBack) return false;
      if (filter === "flagged" && rev.safe) return false;
      if (filter === "rolled_back" && !rev.rolledBack) return false;
      return true;
    });
  }, [ledger, filter]);

  async function handleRollback(target: LedgerRevision) {
    setRollingBackId(target.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/ledger/${encodeURIComponent(target.id)}/rollback`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "err", text: data.error || "Rollback failed." });
        return;
      }
      setNotice({
        kind: "ok",
        text: `Restored ${target.sku} to its previous verified state (before ${target.id}).`,
      });
      setExpandedId(data.rollbackRevision?.id ?? null);
      await loadAll();
    } catch {
      setNotice({ kind: "err", text: "Network error while executing rollback." });
    } finally {
      setRollingBackId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-slate-200">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <History className="h-4 w-4 text-emerald-600" />
              Versioned Change Ledger
            </CardTitle>
            <CardDescription className="text-xs">
              Server-persisted audit timeline with before/after copy, factual-diff findings, and
              RBAC-protected 1-click rollback (<code className="font-mono">admin</code> role
              enforced server-side).
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "active", label: "Active" },
                { id: "flagged", label: "Flagged" },
                { id: "rolled_back", label: "Rolled Back" },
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
        </CardHeader>
      </Card>

      {!canRollback && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          <Lock className="h-4 w-4 text-slate-500 shrink-0" />
          <span>
            Rollback guard active: your session role is <strong>{userRole}</strong>. Executing
            rollbacks requires an <strong>admin</strong> account (enforced by{" "}
            <code className="font-mono">POST /api/ledger/[id]/rollback</code>).
          </span>
        </div>
      )}

      {notice && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            {notice.kind === "ok" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-600" />
            )}
            {notice.text}
          </span>
          {notice.kind === "ok" && (
            <Link href="/app" className="text-xs font-semibold underline">
              Return to Catalog Overview
            </Link>
          )}
        </div>
      )}

      <div className="space-y-4">
        {filtered.map((rev) => {
          const isExpanded = expandedId === rev.id;
          const bannedHits = rev.bannedHits ?? [];
          return (
            <Card
              key={rev.id}
              className={`border ${
                rev.rolledBack
                  ? "border-slate-200 bg-slate-50/70"
                  : !rev.safe
                    ? "border-amber-200 bg-white"
                    : "border-slate-200 bg-white"
              }`}
            >
              <CardContent className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {rev.id}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {rev.sku}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {rev.productName}
                      </span>
                      {rev.mode === "rollback" ? (
                        <Badge className="bg-slate-900 text-white text-[10px]">Rollback</Badge>
                      ) : rev.mode === "import" ? (
                        <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]">
                          CSV Import
                        </Badge>
                      ) : rev.safe ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 text-[10px]">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified safe
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-50 text-amber-800 border-amber-200 gap-1 text-[10px]">
                          <AlertTriangle className="h-3 w-3" />
                          Spec drift
                        </Badge>
                      )}
                      {bannedHits.length > 0 && (
                        <Badge className="bg-rose-50 text-rose-700 border-rose-200 gap-1 text-[10px]">
                          <Ban className="h-3 w-3" />
                          {bannedHits.length} banned
                        </Badge>
                      )}
                      {rev.rolledBack && (
                        <Badge variant="outline" className="text-[10px] text-slate-500">
                          Rolled back
                        </Badge>
                      )}
                    </div>

                    <p className="text-sm text-slate-700">{rev.summary}</p>
                    <p className="text-xs text-slate-500">
                      {rev.author} ·{" "}
                      {new Date(rev.timestamp).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}{" "}
                      · Mode: <span className="font-medium capitalize">{rev.mode}</span> · SEO{" "}
                      <span className="font-mono font-semibold text-slate-700">
                        {rev.before.seoScore}
                      </span>{" "}
                      <ArrowRight className="inline h-3 w-3 text-slate-400" />{" "}
                      <span className="font-mono font-semibold text-emerald-700">
                        {rev.after.seoScore}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setExpandedId(isExpanded ? null : rev.id)}
                      className="gap-1 text-xs"
                    >
                      {isExpanded ? (
                        <>
                          Hide diff <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          View diff <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </Button>
                    {rev.mode !== "rollback" && rev.mode !== "import" && !rev.rolledBack && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!canRollback || rollingBackId === rev.id}
                        title={
                          canRollback
                            ? "Restore previous verified version"
                            : "Admin role required to approve rollbacks"
                        }
                        onClick={() => void handleRollback(rev)}
                        className="gap-1.5 border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {rollingBackId === rev.id
                          ? "Restoring..."
                          : canRollback
                            ? "Rollback"
                            : "Admin only"}
                      </Button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                    {(rev.addedFacts.length > 0 ||
                      rev.droppedFacts.length > 0 ||
                      rev.addedPromises.length > 0 ||
                      bannedHits.length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {rev.addedFacts.map((f) => (
                          <span
                            key={`add-${f}`}
                            className="rounded border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-700"
                          >
                            + fact: {f}
                          </span>
                        ))}
                        {rev.addedPromises.map((p) => (
                          <span
                            key={`prom-${p}`}
                            className="rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700"
                          >
                            + claim: {p}
                          </span>
                        ))}
                        {bannedHits.map((b) => (
                          <span
                            key={`ban-${b}`}
                            className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                          >
                            banned: {b}
                          </span>
                        ))}
                        {rev.droppedFacts.map((f) => (
                          <span
                            key={`drop-${f}`}
                            className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800"
                          >
                            − dropped: {f}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Before
                        </p>
                        <p className="text-xs font-semibold text-slate-800">{rev.before.title}</p>
                        <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">
                          {rev.before.description}
                        </p>
                      </div>
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                          After
                        </p>
                        <p className="text-xs font-semibold text-slate-900">{rev.after.title}</p>
                        <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                          {rev.after.description}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}

        {filtered.length === 0 && (
          <Card className="border-slate-200">
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No ledger revisions match this filter.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
