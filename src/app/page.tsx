import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  GitCompareArrows,
  History,
  Layers,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  WalletCards,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/badge";

const PAIN_POINTS = [
  {
    icon: Layers,
    title: "Built for existing catalogs, not blank pages",
    body: "General AI writers optimize for single blog posts. Copyledger starts from your structured SKU data so thin, inconsistent legacy descriptions get upgraded without breaking product identity.",
  },
  {
    icon: ShieldAlert,
    title: "Catches hallucinated specs before returns happen",
    body: "Fabricated materials, heat retention numbers, or claims like \"waterproof\" and \"lifetime warranty\" create refund liability. Every rewrite runs through a deterministic factual-diff guard.",
  },
  {
    icon: FileSpreadsheet,
    title: "Ends CSV ping-pong round trips",
    body: "Native bulk editors lack guided rewriting, forcing error-prone spreadsheet edits that corrupt variants. Review diffs side by side and export clean, verified CSVs only when ready.",
  },
  {
    icon: SlidersHorizontal,
    title: "Prevents brand voice drift across categories",
    body: "Apply category tone presets and banned-buzzword lists so outdoor gear reads spec-first while home goods stay calm and editorial across every operator on your team.",
  },
  {
    icon: CheckCircle2,
    title: "Enforces SEO and marketplace length limits",
    body: "Built-in deterministic scoring checks primary keyword placement, description depth, and Shopify, Amazon A9, and Google Merchant Center title/meta character caps.",
  },
  {
    icon: WalletCards,
    title: "Eliminates credit anxiety during iteration",
    body: "Deterministic scoring, diffing, and preview rewrites run without burning token meters, so catalog managers can tune weak listings freely before committing to live changes.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Import SKUs",
    desc: "Load existing titles, source descriptions, prices, keywords, and category tags into your catalog queue and flag weak listings automatically.",
  },
  {
    step: "02",
    title: "Rewrite with guardrails",
    desc: "Generate structured copy using your category tone preset and marketplace caps. Runs with Claude when configured, or deterministic templates out of the box.",
  },
  {
    step: "03",
    title: "Review factual diff",
    desc: "Inspect every added number, unit, dropped spec, and risky promise word highlighted directly against the source SKU description.",
  },
  {
    step: "04",
    title: "Publish or Rollback",
    desc: "Commit approved drafts to the versioned Change Ledger, export clean CSVs, or restore any prior listing version in a single click.",
  },
];

const COMPARISON = [
  {
    tool: "Copyledger",
    highlight: true,
    bulkPipeline: "SKU-first workspace",
    factualGuard: "Deterministic number, unit & promise diff",
    rollback: "Versioned ledger + 1-click rollback",
    pricingFit: "Self-hostable, zero credit anxiety",
  },
  {
    tool: "Shopify Magic",
    highlight: false,
    bulkPipeline: "One-off per product page",
    factualGuard: "Manual review only",
    rollback: "None built in",
    pricingFit: "Free, basic output",
  },
  {
    tool: "Hypotenuse AI",
    highlight: false,
    bulkPipeline: "CSV enrichment",
    factualGuard: "Limited diff visibility",
    rollback: "Manual re-import",
    pricingFit: "Heavy prompt setup",
  },
  {
    tool: "Jasper",
    highlight: false,
    bulkPipeline: "Marketing-first templates",
    factualGuard: "General tone checks",
    rollback: "No SKU ledger",
    pricingFit: "$99+/mo SMB cost",
  },
  {
    tool: "Describely",
    highlight: false,
    bulkPipeline: "Mini-PIM enrichment",
    factualGuard: "Manual approval flow",
    rollback: "Limited revision history",
    pricingFit: "Steeper setup curve",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Nav */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/">
            <BrandLogo />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#pain-points" className="hover:text-slate-900 transition-colors">
              Why Copyledger
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors">
              Workflow
            </a>
            <a href="#compare" className="hover:text-slate-900 transition-colors">
              Compare
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/sign-in"
              className="inline-flex h-9 items-center rounded-md px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
            >
              Get started
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-emerald-50/70 via-white to-slate-50/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6">
              <Badge className="bg-emerald-100/80 text-emerald-800 border-emerald-200 px-3 py-1 font-medium">
                For Shopify, WooCommerce &amp; Amazon catalog managers
              </Badge>
              <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl leading-[1.1]">
                Human-in-the-loop bulk rewrite pipeline with a factual-diff ledger
              </h1>
              <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
                Audit weak SKUs, rewrite product listings under per-category tone guardrails,
                catch hallucinated numbers or warranty claims before they go live, and roll back
                any change in one click.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/sign-up"
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                >
                  Get started
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/sign-in?demo=1"
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50 transition-colors"
                >
                  Open demo catalog
                </Link>
                <Link
                  href="/sign-in"
                  className="inline-flex h-11 items-center px-3 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  Sign in
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Deterministic spec-drift check
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <History className="h-4 w-4 text-emerald-600" />
                  1-click version rollback
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GitCompareArrows className="h-4 w-4 text-emerald-600" />
                  Clean CSV export
                </span>
              </div>
            </div>

            {/* Interactive-style Preview Card */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/5 sm:p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <p className="font-mono text-xs font-semibold text-slate-500">
                      SKU: HT-TRL-218
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      Insulated Steel Camp Mug
                    </p>
                  </div>
                  <Badge className="bg-amber-50 text-amber-800 border-amber-200 gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    Spec drift flagged
                  </Badge>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Source description
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-700">
                      12 oz stainless steel double-wall camp mug with press-in lid. Weighs{" "}
                      <span className="rounded bg-emerald-100 px-1 font-medium text-emerald-900">
                        240 g
                      </span>
                      . Keeps drinks hot for{" "}
                      <span className="rounded bg-slate-200 px-1 font-medium text-slate-900">
                        3 hours
                      </span>
                      .
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                      AI draft (blocked)
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-800">
                      12 oz stainless steel double-wall{" "}
                      <span className="rounded bg-red-100 px-1 font-semibold text-red-800">
                        waterproof
                      </span>{" "}
                      camp mug with{" "}
                      <span className="rounded bg-red-100 px-1 font-semibold text-red-800">
                        lifetime warranty
                      </span>
                      . Weighs 240 g. Keeps drinks hot for{" "}
                      <span className="rounded bg-amber-200 px-1 font-semibold text-amber-950">
                        5 hours
                      </span>
                      .
                    </p>
                  </div>
                </div>

                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-900 p-3.5 text-slate-100">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-emerald-400">factual_diff.check_rewrite()</span>
                    <span className="text-amber-300">needs_review: true</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                    <span className="rounded bg-red-500/20 px-2 py-0.5 text-red-200 border border-red-400/30">
                      + added promise: waterproof
                    </span>
                    <span className="rounded bg-red-500/20 px-2 py-0.5 text-red-200 border border-red-400/30">
                      + added promise: lifetime warranty
                    </span>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-200 border border-amber-400/30">
                      changed fact: 3 → 5
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                  <span>Revision logged to Change Ledger</span>
                  <span className="font-semibold text-emerald-700">1-click rollback ready</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pain Points */}
      <section id="pain-points" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Real catalog pain points solved
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            Built for stores managing 500 to 5,000+ legacy SKUs
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Generic AI copy generators treat product listings like blank-page ads. Copyledger treats
            them like audited production records.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {PAIN_POINTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white p-6 transition-shadow hover:shadow-md"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              Four steps from thin CSV to verified storefront copy
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  STEP {s.step}
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {s.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Honest Comparison */}
      <section id="compare" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Honest comparison
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            How Copyledger compares to generic AI copy tools
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Each tool has a clear lane. Copyledger focuses narrowly on factual accuracy, diff
            visibility, and fast rollback for existing SKU catalogs.
          </p>
        </div>

        <div className="mt-10 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Tool</th>
                <th className="px-5 py-3.5 font-semibold">Catalog Workflow</th>
                <th className="px-5 py-3.5 font-semibold">Factual Guardrail</th>
                <th className="px-5 py-3.5 font-semibold">Rollback &amp; Ledger</th>
                <th className="px-5 py-3.5 font-semibold">Trade-off</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {COMPARISON.map((row) => (
                <tr
                  key={row.tool}
                  className={row.highlight ? "bg-emerald-50/50" : "bg-white"}
                >
                  <td className="px-5 py-4 font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-2">
                      {row.tool}
                      {row.highlight && (
                        <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0">
                          You&apos;re here
                        </Badge>
                      )}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-slate-700">{row.bulkPipeline}</td>
                  <td className="px-5 py-4 text-slate-700">{row.factualGuard}</td>
                  <td className="px-5 py-4 text-slate-700">{row.rollback}</td>
                  <td className="px-5 py-4 text-slate-600">{row.pricingFit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-emerald-200 bg-slate-950 px-6 py-12 text-center text-white sm:px-12">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-3xl font-bold tracking-tight">
            Audit your catalog with zero risk
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Jump straight into the pre-loaded Demo Store workspace or create an account to test
            Copyledger&apos;s SEO scorer, factual-diff guard, and 1-click rollback ledger.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/sign-in?demo=1"
              className="inline-flex h-11 items-center gap-2 rounded-md bg-emerald-500 px-5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
            >
              Open demo catalog
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/sign-up"
              className="inline-flex h-11 items-center rounded-md border border-slate-700 bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              Create account
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <BrandLogo />
          <p>
            Next.js 16 App Router · Deterministic Python &amp; TypeScript Factual-Diff Guard · Demo
            workspace uses browser localStorage persistence.
          </p>
        </div>
      </footer>
    </div>
  );
}
