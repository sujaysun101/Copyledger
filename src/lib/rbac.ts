export type UserRole = "admin" | "editor" | "viewer";

export const VALID_ROLES: readonly UserRole[] = ["viewer", "editor", "admin"];

export const ROLE_RANK: Record<UserRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
};

export interface RoleSessionLike {
  id: string;
  email: string;
  name?: string;
  storeName?: string;
  role: UserRole;
  isDemo?: boolean;
  exp?: number;
}

export type RoleAccessResult<T extends RoleSessionLike = RoleSessionLike> =
  | { ok: true; status: 200; session: T }
  | { ok: false; status: 401; error: string }
  | { ok: false; status: 403; error: string };

export interface RoleMatrixEntry {
  role: UserRole;
  label: string;
  summary: string;
  permissions: {
    viewCatalog: boolean;
    runOptimizer: boolean;
    saveRevisions: boolean;
    exportCsv: boolean;
    approveRollback: boolean;
    accessAdminConsole: boolean;
    manageUsersAndGuardrails: boolean;
  };
}

export const RBAC_ROLE_MATRIX: readonly RoleMatrixEntry[] = [
  {
    role: "admin",
    label: "Admin",
    summary: "Full governance access including RBAC audit, rollback approvals, and workspace config.",
    permissions: {
      viewCatalog: true,
      runOptimizer: true,
      saveRevisions: true,
      exportCsv: true,
      approveRollback: true,
      accessAdminConsole: true,
      manageUsersAndGuardrails: true,
    },
  },
  {
    role: "editor",
    label: "Editor",
    summary: "Catalog operator who can run rewrites, inspect factual diffs, save drafts, and export CSVs.",
    permissions: {
      viewCatalog: true,
      runOptimizer: true,
      saveRevisions: true,
      exportCsv: true,
      approveRollback: false,
      accessAdminConsole: false,
      manageUsersAndGuardrails: false,
    },
  },
  {
    role: "viewer",
    label: "Viewer",
    summary: "Read-only stakeholder access to catalog audits, SEO scores, and change ledger history.",
    permissions: {
      viewCatalog: true,
      runOptimizer: false,
      saveRevisions: false,
      exportCsv: true,
      approveRollback: false,
      accessAdminConsole: false,
      manageUsersAndGuardrails: false,
    },
  },
];

export function isValidRole(value: unknown): value is UserRole {
  return value === "admin" || value === "editor" || value === "viewer";
}

export function hasRole(
  userRole: UserRole | null | undefined,
  requiredRole: UserRole
): boolean {
  if (!userRole || !isValidRole(userRole) || !isValidRole(requiredRole)) {
    return false;
  }
  return ROLE_RANK[userRole] >= ROLE_RANK[requiredRole];
}

export function requireRole<T extends RoleSessionLike>(
  session: T | null | undefined,
  requiredRole: UserRole
): RoleAccessResult<T> {
  if (!session) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required.",
    };
  }

  if (!isValidRole(session.role) || !hasRole(session.role, requiredRole)) {
    return {
      ok: false,
      status: 403,
      error: `Forbidden: requires ${requiredRole} role.`,
    };
  }

  return {
    ok: true,
    status: 200,
    session,
  };
}

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0) return "***";
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0]}*@${domain}`;
  }
  return `${local[0]}${"*".repeat(Math.min(local.length - 2, 4))}${local[local.length - 1]}@${domain}`;
}
