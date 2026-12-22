# Copyledger backend (FastAPI + Celery)

First slice of the Copyledger rewrite to the stack assigned in the Dec 18, 2026 stack audit (section 4.25): a Python FastAPI API with Celery batch workers, replacing the TypeScript full-stack app for the listing optimisation core. The existing Next.js app stays in place until the new core covers the flow end to end.

## What this slice does

A shop operator creates an optimisation run. A Celery task reads the shop's products through one Shopify client module, runs deterministic title rules (whitespace collapse, duplicate word removal, a 140 character cap), and stores every proposed change as a diff. Nothing is written to Shopify until an operator approves a diff, and approving a diff on a dry run performs zero Shopify writes. That dry-run guarantee is covered by a test.

## Run it

```
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
DATABASE_URL=sqlite:///./copyledger.db .venv/bin/uvicorn app.main:app --app-dir .
```

Production uses Postgres through DATABASE_URL and a real Redis broker for Celery. Tests run the same SQLAlchemy models against SQLite and Celery in eager mode.

## Tests

```
.venv/bin/python -m pytest
```

9 tests: the title rules, the full run to diff to approve flow, the dry-run zero-write guarantee, the double-approve conflict, and the standard error format.

## Honest limits of this slice

- The Shopify client is a fixture-backed fake until per-shop OAuth credentials are wired. It counts every write so tests can prove the dry-run behaviour. A failing client marks the run failed with the error recorded; there is no silent fallback.
- The optimiser is rule-based. It does not use an AI model, and the diffs say which rules fired.
- Schema is created from the SQLAlchemy models for now. Alembic migrations, the operator HTMX pages, and the real Shopify client with rate-limit handling are the next slices.
