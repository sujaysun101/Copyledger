"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LogOut, RotateCcw, Save, ShieldCheck, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_SETTINGS, type WorkspaceSettings } from "@/lib/catalog-data";
import { loadSettings, resetWorkspaceData, saveSettings } from "@/lib/storage";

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
    isDemo: boolean;
  } | null>(null);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const u = data?.user || null;
        setUser(u);
        setSettings(loadSettings(u?.id || "demo"));
      });
    return () => {
      active = false;
    };
  }, []);

  function handleSave() {
    saveSettings(user?.id || "demo", settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  function handleResetDemoData() {
    resetWorkspaceData(user?.id || "demo");
    setSettings(DEFAULT_SETTINGS);
    setResetDone(true);
    setTimeout(() => setResetDone(false), 3000);
  }

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Brand Voice */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Category Brand Voice</CardTitle>
          <CardDescription className="text-xs">
            Select the default tone preset applied by the Rewrite Optimizer across your catalog.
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
                  onClick={() => setSettings((s) => ({ ...s, tonePreset: preset.id }))}
                  className={`rounded-xl border p-4 text-left transition-colors ${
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
            <Label htmlFor="banned">Banned Buzzwords (comma-separated)</Label>
            <Input
              id="banned"
              value={settings.bannedBuzzwords}
              onChange={(e) => setSettings((s) => ({ ...s, bannedBuzzwords: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Guardrail Notes for Operators</Label>
            <Textarea
              id="notes"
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
            Character and word caps used to validate drafts against Shopify, Amazon A9, and Google
            Merchant Center guidelines.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Shopify Title Max (chars)</Label>
              <Input
                type="number"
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

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button onClick={handleSave} className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700">
              <Save className="h-4 w-4" />
              Save Rules
            </Button>
            {saved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Saved to workspace settings.
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Account & Data */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Store className="h-4 w-4 text-emerald-600" />
            Account &amp; Workspace Data
          </CardTitle>
          <CardDescription className="text-xs">
            Catalog, Change Ledger, and settings are stored locally in your browser per account.
          </CardDescription>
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
                <p className="text-slate-500">Store</p>
                <p className="font-semibold text-slate-900">{user.storeName}</p>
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
            <Button variant="outline" size="sm" onClick={handleResetDemoData} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Starter Catalog &amp; Ledger
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              className="gap-1.5 text-red-700 border-red-200 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
            {resetDone && (
              <span className="text-xs font-medium text-emerald-700">
                Starter catalog &amp; ledger restored.
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
