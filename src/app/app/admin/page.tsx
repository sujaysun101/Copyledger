import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Lock,
  KeyRound,
  Users,
  GitBranch,
  ArrowLeft,
} from "lucide-react";
import { getAdminConfigStatus, getServerSession, listStoredUsers } from "@/lib/auth";
import { dbListAuditEvents, dbWorkspaceIdForUser } from "@/lib/db-adapter";
import { RBAC_ROLE_MATRIX, maskEmail, requireRole } from "@/lib/rbac";
import { Badge } from "@/components/ui/badge";
import { AdminTeamPanel } from "@/components/admin-team-panel";

export const dynamic = "force-dynamic";

function PermissionCell({ allowed }: { allowed: boolean }) {
  return allowed ? (
    <span className="inline-flex items-center justify-center rounded-full bg-emerald-50 p-1 text-emerald-700">
      <CheckCircle2 className="h-4 w-4" aria-label="Allowed" />
    </span>
  ) : (
    <span className="inline-flex items-center justify-center rounded-full bg-slate-100 p-1 text-slate-400">
      <XCircle className="h-4 w-4" aria-label="Denied" />
    </span>
  );
}

function ConfigBadge({ ok, trueLabel, falseLabel }: { ok: boolean; trueLabel: string; falseLabel: string }) {
  return ok ? (
    <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 font-medium">
      {trueLabel}
    </Badge>
  ) : (
    <Badge className="bg-amber-50 text-amber-800 border-amber-200 font-medium">
      {falseLabel}
    </Badge>
  );
}

function roleBadgeClass(role: "admin" | "editor" | "viewer") {
  if (role === "admin") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (role === "editor") return "bg-blue-50 text-blue-800 border-blue-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export default async function AdminPage() {
  const session = await getServerSession();
  const access = requireRole(session, "admin");

  if (!access.ok && access.status === 401) {
    redirect("/sign-in?next=/app/admin");
  }

  // Strictly fail closed server-side: do not load user store or config metadata for non-admins.
  if (!access.ok || !session) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <div className="rounded-xl border border-red-200 bg-white p-8 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-red-600">
            HTTP 403 &middot; Access Denied
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Administrator role required
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Your current session ({session?.email ?? "unknown"}) is signed in with the{" "}
            <span className="font-semibold text-slate-900">
              {session?.role ?? "unknown"}
            </span>{" "}
            role. Only accounts with the{" "}
            <span className="font-semibold text-slate-900">admin</span> role can view
            RBAC audit metadata, rollback approval guard settings, or environment
            configuration status.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/app"
              className="inline-flex h-9 items-center gap-2 rounded-md bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Catalog Overview
            </Link>
            <Link
              href="/app/optimizer"
              className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Open Rewrite Optimizer
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const users = await listStoredUsers();
  const wsId = await dbWorkspaceIdForUser(access.session);
  const auditEvents = await dbListAuditEvents(wsId, 20);
  const adminConfig = getAdminConfigStatus();
  const roleCounts = {
    admin: users.filter((u) => u.role === "admin").length,
    editor: users.filter((u) => u.role === "editor").length,
    viewer: users.filter((u) => u.role === "viewer").length,
  };
  const teamUsers = users.map((u) => ({
    id: u.id,
    name: u.name,
    emailMasked: maskEmail(u.email),
    storeName: u.storeName,
    role: u.role,
    isDemo: u.isDemo,
    createdAt: u.createdAt,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                RBAC Admin Console
              </h2>
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold">
                role: {access.session.role}
              </Badge>
            </div>
            <p className="mt-0.5 text-sm text-slate-600">
              Server-side enforced governance view for role permissions, rollback approval
              guards, and env-driven admin configuration.
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500">
          API endpoint: <code className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-700 border border-slate-200">GET /api/admin/overview</code>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Users className="h-4 w-4 text-slate-400" />
            Registered Accounts
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{users.length}</p>
          <p className="mt-1 text-xs text-slate-500">
            {roleCounts.admin} admin &middot; {roleCounts.editor} editor &middot;{" "}
            {roleCounts.viewer} viewer
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <GitBranch className="h-4 w-4 text-emerald-600" />
            Rollback Approval Guard
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">Enforced</p>
          <p className="mt-1 text-xs text-slate-500">
            Requires <code className="font-mono">admin</code> role
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <KeyRound className="h-4 w-4 text-slate-400" />
            Env Admin Seeding
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {adminConfig.adminSeeded ? "Active" : "Partial"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {adminConfig.adminEmailMasked ?? "Set ADMIN_EMAIL & ADMIN_PASSWORD"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Lock className="h-4 w-4 text-slate-400" />
            Session Signing Key
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {adminConfig.authSecretConfigured ? "Env Secret" : "Dev Fallback"}
          </p>
          <p className="mt-1 text-xs text-slate-500">HMAC-SHA256 + HttpOnly cookie</p>
        </div>
      </div>

      {/* RBAC Role Matrix */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900">RBAC Role Matrix</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Hierarchy: <code className="font-mono">admin (3) &gt; editor (2) &gt; viewer (1)</code>.
            Verified server-side with <code className="font-mono">requireRole()</code>.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3">Role</th>
                <th className="px-3 py-3 text-center">Catalog</th>
                <th className="px-3 py-3 text-center">Optimizer</th>
                <th className="px-3 py-3 text-center">Save Draft</th>
                <th className="px-3 py-3 text-center">CSV Export</th>
                <th className="px-3 py-3 text-center">Rollback Approve</th>
                <th className="px-3 py-3 text-center">Admin Console</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {RBAC_ROLE_MATRIX.map((entry) => (
                <tr key={entry.role} className="hover:bg-slate-50/70">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <Badge className={`${roleBadgeClass(entry.role)} font-semibold`}>
                        {entry.role}
                      </Badge>
                      <span className="font-medium text-slate-900">{entry.label}</span>
                    </div>
                    <p className="mt-1 max-w-md text-xs text-slate-500">{entry.summary}</p>
                  </td>
                  <td className="px-3 py-4 text-center">
                    <PermissionCell allowed={entry.permissions.viewCatalog} />
                  </td>
                  <td className="px-3 py-4 text-center">
                    <PermissionCell allowed={entry.permissions.runOptimizer} />
                  </td>
                  <td className="px-3 py-4 text-center">
                    <PermissionCell allowed={entry.permissions.saveRevisions} />
                  </td>
                  <td className="px-3 py-4 text-center">
                    <PermissionCell allowed={entry.permissions.exportCsv} />
                  </td>
                  <td className="px-3 py-4 text-center">
                    <PermissionCell allowed={entry.permissions.approveRollback} />
                  </td>
                  <td className="px-3 py-4 text-center">
                    <PermissionCell allowed={entry.permissions.accessAdminConsole} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Rollback Guard Status */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900">
            Rollback Approval Guard Status
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Protects versioned Change Ledger rollbacks and prevents unauthorized privilege escalation.
          </p>
          <dl className="mt-4 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-600">Minimum role for rollback approval</dt>
              <dd>
                <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 font-mono">
                  admin
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-600">Self-registration default role</dt>
              <dd>
                <Badge className="bg-blue-50 text-blue-800 border-blue-200 font-mono">
                  editor
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-600">Client role override on signup</dt>
              <dd>
                <Badge className="bg-slate-100 text-slate-700 border-slate-200">
                  Blocked server-side
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-600">Deterministic factual-diff guard</dt>
              <dd>
                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
                  Active
                </Badge>
              </dd>
            </div>
          </dl>
        </section>

        {/* Env Config Status (No secrets printed!) */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900">
            Environment Admin Config Check
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Verifies presence of required variables without exposing secret values.
          </p>
          <dl className="mt-4 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-mono text-xs text-slate-700">ADMIN_EMAIL</dt>
              <dd>
                <ConfigBadge
                  ok={adminConfig.emailConfigured}
                  trueLabel={adminConfig.adminEmailMasked ?? "Configured"}
                  falseLabel="Not set"
                />
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-mono text-xs text-slate-700">ADMIN_PASSWORD</dt>
              <dd>
                <ConfigBadge
                  ok={adminConfig.passwordConfigured}
                  trueLabel="Set (hidden)"
                  falseLabel="Not set"
                />
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-mono text-xs text-slate-700">ADMIN_NAME</dt>
              <dd>
                <ConfigBadge
                  ok={adminConfig.nameConfigured}
                  trueLabel={adminConfig.adminName}
                  falseLabel="Defaulted"
                />
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-mono text-xs text-slate-700">AUTH_SECRET</dt>
              <dd>
                <ConfigBadge
                  ok={adminConfig.authSecretConfigured}
                  trueLabel="Configured (hidden)"
                  falseLabel="Dev fallback"
                />
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <AdminTeamPanel initialUsers={teamUsers} currentAdminId={access.session.id} />

      {/* Recent Audit Events */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Recent Audit Log</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Immutable SQLite event trail for auth, CSV imports, bulk commits, rollbacks, and role
            changes.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-2.5">Timestamp</th>
                <th className="px-6 py-2.5">Actor</th>
                <th className="px-6 py-2.5">Action</th>
                <th className="px-6 py-2.5">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditEvents.map((evt) => (
                <tr key={evt.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-2.5 font-mono text-slate-500">
                    {new Date(evt.createdAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-6 py-2.5 text-slate-700">{maskEmail(evt.actorEmail)}</td>
                  <td className="px-6 py-2.5 font-mono font-semibold text-slate-900">
                    {evt.action}
                  </td>
                  <td className="px-6 py-2.5 text-slate-600">{evt.target}</td>
                </tr>
              ))}
              {auditEvents.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-6 text-center text-slate-500">
                    No audit events recorded yet. Actions will appear here automatically.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
