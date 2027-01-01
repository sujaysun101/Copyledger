# Vellum *(formerly `Copyledger`)*

Human-in-the-loop **bulk e-commerce catalog merchandising & brand-voice desk**: import supplier CSVs, apply brand voice guardrails with a deterministic factual-diff check, review copy diffs, pass the Shopify pre-export checklist, and roll back revisions with one click.

> **Auth note:** `AUTH_SECRET` (min 16 chars) is now **required** in production (fail-closed, zero fallback secret).

**Live URL:** [https://shopify-listing-optimiser.vercel.app](https://shopify-listing-optimiser.vercel.app)

## Why Vellum

Ecommerce teams managing 500 to 5,000+ legacy SKUs face recurring issues with generic AI copywriters:
- **Blank-page mismatch:** Most tools optimize single new posts instead of rewriting existing structured SKUs.
- **Hallucinated specs:** Invented numbers, materials, or promises (`waterproof`, `organic`, `lifetime warranty`) trigger returns and support costs.
- **CSV ping-pong:** Native bulk editors lack guided rewriting and force error-prone spreadsheet round trips.
- **Brand voice drift:** Inconsistent tone across categories and team members.
- **Marketplace compliance:** Missing title/meta length checks for Shopify, Amazon A9, and Google Merchant Center.
- **Credit anxiety:** Token meters discourage iterative catalog tuning.

Copyledger pairs a modern Next.js 16 (App Router) workspace with deterministic Python & TypeScript guardrails so every rewrite is audited before publish and reversible afterward.

## Architecture & Routes

| Route | Description |
| --- | --- |
| `/` | Marketing landing page (hero, pain points, 4-step workflow, comparison table, CTAs) |
| `/sign-in` | Email/password sign-in + **Continue with Demo Store** button |
| `/sign-up` | Account registration (hashes passwords with Node `crypto.scryptSync` + random salt) |
| `/app` | **Catalog Overview** — KPIs, filterable SKU audit table, SEO score bars, drift warnings, CSV export |
| `/app/optimizer` | **Rewrite Pipeline & Factual-Diff Guard** — pick or paste a SKU, run deterministic SEO & spec-drift checks, rewrite via `/api/optimize-listing`, save revision to Change Ledger, export CSV |
| `/app/ledger` | **Versioned Change Ledger** — before/after diff timeline with author/timestamp and **1-click Rollback** |
| `/app/settings` | **Brand Voice & Marketplace Rules** — category tone preset, banned buzzwords, Shopify/Amazon/GMC length caps, account info, sign out |
| `/app/admin` | **RBAC Admin Console** — server-side guarded (`admin` only; non-admins get HTTP 403 Access Denied), showing role matrix, rollback guard status, env config check (no secrets), and masked account audit directory |

### API Routes
- `POST /api/auth/register` — Creates user account (always assigned least-privileged `editor` role), hashes password with `scryptSync` + random salt, issues signed `HttpOnly; SameSite=Lax` cookie
- `POST /api/auth/login` — Email/password login (`timingSafeEqual`) or `{ demo: true }` demo store session (`editor` role)
- `POST /api/auth/logout` — Clears session cookie
- `GET /api/auth/me` — Returns current authenticated session user including `role` (`"admin" | "editor" | "viewer"`)
- `GET /api/admin/overview` — Protected RBAC audit endpoint (`401` logged out, `403` for `editor`/`viewer`, catalog/role audit metadata for `admin`)
- `POST /api/optimize-listing` — Protected endpoint that rewrites listings using Claude (`ANTHROPIC_API_KEY` optional) and gracefully falls back to a deterministic factual rewrite when no API key is configured, returning both `factualDiff` and `seoScore`

Route protection for `/app/:path*` is enforced by `src/middleware.ts` (Edge-compatible HMAC-SHA256 verification via Web Crypto API) and re-verified inside the Server Component `src/app/app/layout.tsx`. Role-based authorization (`admin > editor > viewer`) is enforced server-side via `hasRole()` / `requireRole()` in `src/lib/rbac.ts`.

## Tech Stack

- **Web App:** Next.js 16.2.6 (App Router), React 19, TypeScript 5, Tailwind CSS v4, `lucide-react`
- **Deterministic Guard Tools:** Python (`tools/`) mirrored in TypeScript (`src/lib/listing-guard.ts`)
- **Batch Service (separate):** FastAPI backend under `backend/`

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Open demo catalog** (or **Continue with Demo Store** on `/sign-in`) to explore immediately.

### Environment Variables

See `.env.example` for a template. Never commit `.env.local` or plaintext secrets.

| Variable | Required | Description |
| --- | --- | --- |
| `AUTH_SECRET` | Recommended in production | Secret used for HMAC-SHA256 session cookie signing. Uses a safe development fallback locally when unset. |
| `ANTHROPIC_API_KEY` | Optional | Enables Claude AI rewrites in `/api/optimize-listing`. When unset or unavailable, the app automatically falls back to deterministic spec-preserving rewrites. |
| `ADMIN_EMAIL` | Optional | Email address for the idempotently seeded default `admin` account. |
| `ADMIN_PASSWORD` | Optional | Password for the seeded `admin` account (required alongside `ADMIN_EMAIL` to activate seeding; hashed with `scryptSync` in memory, never logged or exposed). |
| `ADMIN_NAME` | Optional | Display name for the seeded `admin` account (defaults to `Workspace Administrator`). |

### RBAC Roles

| Role | Rank | Capabilities |
| --- | --- | --- |
| `admin` | 3 | Full workspace access, rollback approval guard override, `/app/admin`, and `GET /api/admin/overview` |
| `editor` | 2 | Catalog overview, rewrite optimizer, factual-diff checks, draft revisions, CSV export (default for signup & demo) |
| `viewer` | 1 | Read-only catalog overview, SEO scores, change ledger history, and CSV export |

## Persistence Note (Demo vs. Production)

- **Web workspace demo:** Catalog SKUs, Change Ledger revisions, and Workspace Settings are persisted per user in browser `localStorage`. Auth user registration uses an in-memory `globalThis` store for demo evaluation, while signed `HttpOnly` cookies keep active sessions valid across requests and serverless instances.
- **Production backend:** The repository also includes a separate FastAPI service in `backend/` with batch job scaffolding and tests. Connecting the Next.js workspace to PostgreSQL or the FastAPI `backend/` service is the intended path for durable multi-tenant production storage.

## Verification

```bash
npx tsc --noEmit
npm run lint
npm run build
node --test tests/test_rbac_smoke.mjs
python -m unittest discover -s tests -v
```
