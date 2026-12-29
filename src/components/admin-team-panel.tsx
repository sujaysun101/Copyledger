"use client";

import { useState } from "react";
import { UserPlus, CheckCircle2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { UserRole } from "@/lib/rbac";

interface TeamUser {
  id: string;
  name: string;
  emailMasked: string;
  storeName: string;
  role: UserRole;
  isDemo: boolean;
  createdAt: string;
}

function roleBadgeClass(role: UserRole) {
  if (role === "admin") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (role === "editor") return "bg-blue-50 text-blue-800 border-blue-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export function AdminTeamPanel({
  initialUsers,
  currentAdminId,
}: {
  initialUsers: TeamUser[];
  currentAdminId: string;
}) {
  const [users, setUsers] = useState<TeamUser[]>(initialUsers);
  const [showInvite, setShowInvite] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "editor" as UserRole,
    password: "",
  });
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleRoleChange(userId: string, nextRole: UserRole) {
    setBusyId(userId);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "err", text: data.error || "Could not update role." });
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
      setNotice({ kind: "ok", text: `Updated role for ${data.user.name} to ${nextRole}.` });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ kind: "err", text: data.error || "Could not create user." });
      return;
    }
    setUsers((prev) => [data.user, ...prev]);
    setForm({ name: "", email: "", role: "editor", password: "" });
    setShowInvite(false);
    setNotice({ kind: "ok", text: `Created account for ${data.user.name} (${data.user.role}).` });
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Account Audit &amp; Team Management
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Emails are masked and password hashes are never exposed. Role changes are enforced
            immediately server-side and logged.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowInvite((v) => !v)}
          className="gap-1.5 text-xs"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {showInvite ? "Close" : "Add Team Member"}
        </Button>
      </div>

      {notice && (
        <div
          className={`mx-6 mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.kind === "ok" ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          {notice.text}
        </div>
      )}

      {showInvite && (
        <form
          onSubmit={(e) => void handleCreateUser(e)}
          className="mx-6 mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div className="space-y-1">
            <Label className="text-xs">Name</Label>
            <Input
              required
              placeholder="Jane Doe"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input
              required
              type="email"
              placeholder="jane@store.com"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Temp Password (8+)</Label>
            <Input
              required
              type="password"
              minLength={8}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Role</Label>
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as UserRole }))}
              className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
            >
              <option value="viewer">viewer</option>
              <option value="editor">editor</option>
              <option value="admin">admin</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" size="sm" className="w-full bg-emerald-600 text-white hover:bg-emerald-700">
              Create User
            </Button>
          </div>
        </form>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-6 py-3">User</th>
              <th className="px-6 py-3">Email (masked)</th>
              <th className="px-6 py-3">Store</th>
              <th className="px-6 py-3">Role</th>
              <th className="px-6 py-3">Account Type</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {users.map((u) => {
              const isSelf = u.id === currentAdminId;
              return (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3 font-medium text-slate-900">
                    {u.name} {isSelf && <span className="text-[11px] text-slate-400">(you)</span>}
                  </td>
                  <td className="px-6 py-3 font-mono text-xs text-slate-600">{u.emailMasked}</td>
                  <td className="px-6 py-3 text-slate-600">{u.storeName}</td>
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-2">
                      <Badge className={`${roleBadgeClass(u.role)} font-medium`}>{u.role}</Badge>
                      {!isSelf && (
                        <select
                          aria-label={`Change role for ${u.name}`}
                          disabled={busyId === u.id}
                          value={u.role}
                          onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                        >
                          <option value="viewer">viewer</option>
                          <option value="editor">editor</option>
                          <option value="admin">admin</option>
                        </select>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-3 text-xs text-slate-500">
                    {u.isDemo
                      ? "Demo sandbox"
                      : u.id === "usr_admin_env"
                        ? "Env-seeded admin"
                        : "Registered"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
