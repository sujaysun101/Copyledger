"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Lock,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_SETTINGS, type WorkspaceSettings } from "@/lib/catalog-data";

const TONE_PRESETS: Array<{
  id: WorkspaceSettings["tonePreset"];
  desc: string;
}> = [
  { id: "Direct & Factual", desc: "Plain, crisp product copy anchored strictly in verified specs." },
  { id: "Warm & Lifestyle", desc: "Approachable tone suited for home goods, gifts, and apparel." },
  { id: "Technical Spec-First", desc: "Highlights materials, tolerances, and measurements upfront." },
  { id: "Minimalist Editorial", desc: "Short, restrained sentences with zero filler adjectives." },
];

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<{
    id: string;
    name: string;
    email: string;
    storeName: string;
    role: "admin" | "editor" | "viewer";
    isDemo: boolean;
  } | null>(null);
  const [settings, setSettings] = useState<WorkspaceSettings>({
    ...DEFAULT_SETTINGS,
    shopifyDomain: "",
    shopifyDryRun: true,
  });
  const [integrations, setIntegrations] = useState<{
    shopifyTokenConfigured: boolean;
    shopifyEnvDomain: string | null;
    aiConfigured: boolean;
  }>({
    shopifyTokenConfigured: false,
    shopifyEnvDomain: null,
    aiConfigured: false,
  });
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === "admin";

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/auth/me"), fetch("/api/settings")]).then(
      async ([meRes, setRes]) => {
        if (!active) return;
        if (meRes.ok) {
          const me = await meRes.json();
          setUser(me?.user || null);
        }
        if (setRes.ok) {
          const data = await setRes.json();
          if (data.settings) setSettings(data.settings);
          if (data.integrations) setIntegrations(data.integrations);
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  async function handleSave() {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "err", text: data.error || "Could not save rules." });
        return;
      }
      if (data.settings) setSettings(data.settings);
      setNotice({ kind: "ok", text: "Saved workspace rules & guardrails to database." });
    } catch {
      setNotice({ kind: "err", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDemoData() {
    if (!confirm("Reset starter catalog, Change Ledger, and workspace rules to defaults?")) return;
    setNotice(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setNotice({ kind: "err", text: data.error || "Reset failed." });
      return;
    }
    setSettings({ ...DEFAULT_SETTINGS, shopifyDomain: "", shopifyDryRun: true });
    setNotice({ kind: "ok", text: "Starter catalog & ledger restored on server." });
  }

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {!isAdmin && user && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          <Lock className="h-4 w-4 text-slate-500 shrink-0" />
          <span>
            Workspace guardrails are read-only for the <strong>{user.role}</strong> role. An{" "}
            <strong>admin</strong> account is required to modify tone presets, banned buzzwords, or
            marketplace length caps.
          </span>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.kind === "ok" && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Brand Voice */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Category Brand Voice</CardTitle>
          <CardDescription className="text-xs">
            Enforced across single rewrites, bulk optimization, and Change Ledger server checks.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {TONE_PRESETS.map((preset) => {
              const selected = settings.tonePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => setSettings((s) => ({ ...s, tonePreset: preset.id }))}
                  className={`rounded-xl border p-4 text-left transition-colors disabled:opacity-75 ${
                    selected
                      ? "border-emerald-600 bg-emerald-50/70"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{preset.id}</span>
                    {selected && (
                      <Badge className="bg-emerald-600 text-white text-[10px]">Active</Badge>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{preset.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="banned">Banned Buzzwords (comma-separated, actively enforced)</Label>
            <Input
              id="banned"
              disabled={!isAdmin}
              value={settings.bannedBuzzwords}
              onChange={(e) => setSettings((s) => ({ ...s, bannedBuzzwords: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Guardrail Notes for Operators</Label>
            <Textarea
              id="notes"
              disabled={!isAdmin}
              className="min-h-20 text-sm"
              value={settings.brandNotes}
              onChange={(e) => setSettings((s) => ({ ...s, brandNotes: e.target.value }))}
            />
          </div>
        </CardContent>
      </Card>

      {/* Marketplace Caps */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Marketplace Length Rules</CardTitle>
          <CardDescription className="text-xs">
            Character and word caps checked live on every SKU across Shopify, Amazon A9, and Google
            Merchant Center.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Shopify Title Max (chars)</Label>
              <Input
                type="number"
                disabled={!isAdmin}
                value={settings.rules.shopifyTitleMax}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    rules: { ...s.rules, shopifyTitleMax: Number(e.target.value) || 70 },
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Shopify Meta Max (chars)</Label>
              <Input
                type="number"
                disabled={!isAdmin}
                value={settings.rules.shopifyMetaMax}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    rules: { ...s.rules, shopifyMetaMax: Number(e.target.value) || 155 },
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Amazon A9 Title Max (chars)</Label>
              <Input
                type="number"
                disabled={!isAdmin}
                value={settings.rules.amazonTitleMax}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    rules: { ...s.rules, amazonTitleMax: Number(e.target.value) || 140 },
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>GMC Title Max (chars)</Label>
              <Input
                type="number"
                disabled={!isAdmin}
                value={settings.rules.gmcTitleMax}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    rules: { ...s.rules, gmcTitleMax: Number(e.target.value) || 150 },
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Target Description Words</Label>
              <Input
                type="number"
                disabled={!isAdmin}
                value={settings.rules.targetDescriptionWords}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    rules: {
                      ...s.rules,
                      targetDescriptionWords: Number(e.target.value) || 50,
                    },
                  }))
                }
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Shopify & AI Integration */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Store className="h-4 w-4 text-emerald-600" />
            Integrations &amp; Sync Safety
          </CardTitle>
          <CardDescription className="text-xs">
            Configure Shopify store domain and safe dry-run mode. Secrets are always read from
            environment variables — never stored in browser or database.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Shopify Store Domain</Label>
              <Input
                disabled={!isAdmin}
                placeholder="your-store.myshopify.com"
                value={settings.shopifyDomain ?? ""}
                onChange={(e) => setSettings((s) => ({ ...s, shopifyDomain: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Environment Token Status</Label>
              <div className="flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs">
                <Badge
                  className={
                    integrations.shopifyTokenConfigured
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }
                >
                  {integrations.shopifyTokenConfigured
                    ? "SHOPIFY_ACCESS_TOKEN set"
                    : "Not connected (CSV mode)"}
                </Badge>
                <Badge
                  className={
                    integrations.aiConfigured
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                  }
                >
                  {integrations.aiConfigured ? "Claude AI live" : "Deterministic mode"}
                </Badge>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={settings.shopifyDryRun !== false}
              onChange={(e) => setSettings((s) => ({ ...s, shopifyDryRun: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            Enforce <strong>dry-run mode</strong> (require explicit Change Ledger approval before
            any external storefront write)
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              onClick={() => void handleSave()}
              disabled={!isAdmin || saving}
              className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Rules"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Account & Data */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Account &amp; Workspace Data</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {user && (
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-slate-500">Operator</p>
                <p className="font-semibold text-slate-900">{user.name}</p>
              </div>
              <div>
                <p className="text-slate-500">Email</p>
                <p className="font-semibold text-slate-900">{user.email}</p>
              </div>
              <div>
                <p className="text-slate-500">Role</p>
                <p className="font-semibold capitalize text-slate-900">{user.role}</p>
              </div>
              <div>
                <p className="text-slate-500">Session Security</p>
                <p className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  HMAC-signed HttpOnly cookie
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleResetDemoData()}
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Starter Catalog &amp; Ledger
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleSignOut()}
              className="gap-1.5 text-red-700 border-red-200 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
