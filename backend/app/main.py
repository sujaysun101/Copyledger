import uuid

import structlog
from fastapi import Depends, FastAPI, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .db import engine, get_db
from .errors import ApiError, api_error_handler
from .models import Base, DiffStatus, ListingDiff, OptimisationRun, Shop
from .shopify import get_shopify_client
from .tasks import optimise_run

structlog.configure(processors=[structlog.processors.JSONRenderer()])
log = structlog.get_logger("copyledger.api")

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Copyledger API", version="0.1.0")
app.add_exception_handler(ApiError, api_error_handler)


@app.middleware("http")
async def correlation_id(request: Request, call_next):
    request.state.request_id = request.headers.get("x-request-id") or uuid.uuid4().hex
    response = await call_next(request)
    response.headers["x-request-id"] = request.state.request_id
    return response


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


class RunCreate(BaseModel):
    shop_domain: str = Field(min_length=3, max_length=255)
    dry_run: bool = True


def run_out(run: OptimisationRun) -> dict:
    return {
        "id": run.id,
        "shop_domain": run.shop.domain,
        "dry_run": run.dry_run,
        "status": run.status,
        "products_seen": run.products_seen,
        "diffs_proposed": run.diffs_proposed,
        "error": run.error,
    }


def diff_out(diff: ListingDiff) -> dict:
    return {
        "id": diff.id,
        "run_id": diff.run_id,
        "product_id": diff.product_id,
        "field": diff.field,
        "before": diff.before,
        "after": diff.after,
        "rules": diff.rules.split(",") if diff.rules else [],
        "status": diff.status,
    }


@app.post("/api/v1/runs", status_code=201)
def create_run(body: RunCreate, db: Session = Depends(get_db)):
    shop = db.query(Shop).filter_by(domain=body.shop_domain).one_or_none()
    if shop is None:
        shop = Shop(domain=body.shop_domain)
        db.add(shop)
        db.commit()
        db.refresh(shop)
    run = OptimisationRun(shop_id=shop.id, dry_run=body.dry_run)
    db.add(run)
    db.commit()
    db.refresh(run)
    optimise_run.delay(run.id)
    db.refresh(run)
    log.info("run_created", run_id=run.id, shop=body.shop_domain, dry_run=body.dry_run)
    return run_out(run)


@app.get("/api/v1/runs/{run_id}")
def get_run(run_id: int, db: Session = Depends(get_db)):
    run = db.get(OptimisationRun, run_id)
    if run is None:
        raise ApiError(404, "run_not_found", f"Run {run_id} does not exist.")
    return run_out(run)


@app.get("/api/v1/runs/{run_id}/diffs")
def list_diffs(run_id: int, db: Session = Depends(get_db)):
    run = db.get(OptimisationRun, run_id)
    if run is None:
        raise ApiError(404, "run_not_found", f"Run {run_id} does not exist.")
    diffs = db.query(ListingDiff).filter_by(run_id=run_id).order_by(ListingDiff.id).all()
    return {"items": [diff_out(d) for d in diffs], "count": len(diffs)}


@app.post("/api/v1/diffs/{diff_id}/approve")
def approve_diff(diff_id: int, db: Session = Depends(get_db)):
    diff = db.get(ListingDiff, diff_id)
    if diff is None:
        raise ApiError(404, "diff_not_found", f"Diff {diff_id} does not exist.")
    if diff.status != DiffStatus.proposed.value:
        raise ApiError(409, "diff_not_proposed", f"Diff {diff_id} is {diff.status}, not proposed.")
    run = db.get(OptimisationRun, diff.run_id)
    if run.dry_run:
        diff.status = DiffStatus.approved_dry_run.value
        db.commit()
        return diff_out(diff)
    client = get_shopify_client()
    client.update_product_title(run.shop.domain, diff.product_id, diff.after)
    diff.status = DiffStatus.applied.value
    db.commit()
    log.info("diff_applied", diff_id=diff.id, run_id=run.id, product_id=diff.product_id)
    return diff_out(diff)


@app.post("/api/v1/diffs/{diff_id}/reject")
def reject_diff(diff_id: int, db: Session = Depends(get_db)):
    diff = db.get(ListingDiff, diff_id)
    if diff is None:
        raise ApiError(404, "diff_not_found", f"Diff {diff_id} does not exist.")
    if diff.status != DiffStatus.proposed.value:
        raise ApiError(409, "diff_not_proposed", f"Diff {diff_id} is {diff.status}, not proposed.")
    diff.status = DiffStatus.rejected.value
    db.commit()
    return diff_out(diff)
