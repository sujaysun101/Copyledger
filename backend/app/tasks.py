import structlog
from celery import Celery

from .config import settings
from .db import SessionLocal
from .models import DiffStatus, ListingDiff, OptimisationRun, RunStatus
from .optimiser import optimise_title
from .shopify import get_shopify_client

log = structlog.get_logger("copyledger.tasks")

celery_app = Celery("copyledger", broker=settings.celery_broker_url)
celery_app.conf.task_always_eager = settings.celery_task_always_eager
celery_app.conf.task_store_eager_result = True


@celery_app.task(name="copyledger.optimise_run", bind=True, max_retries=0)
def optimise_run(self, run_id: int) -> dict:
    """Compute proposed listing diffs for one run. Never writes to Shopify:
    writes happen only when an operator approves a diff on a non-dry run."""
    db = SessionLocal()
    try:
        run = db.get(OptimisationRun, run_id)
        if run is None:
            raise ValueError(f"run {run_id} does not exist")
        run.status = RunStatus.running.value
        db.commit()
        client = get_shopify_client()
        products = client.list_products(run.shop.domain)
        proposed = 0
        for product in products:
            new_title, rules = optimise_title(product.title)
            if new_title != product.title:
                db.add(
                    ListingDiff(
                        run_id=run.id,
                        product_id=product.id,
                        field="title",
                        before=product.title,
                        after=new_title,
                        rules=",".join(rules),
                        status=DiffStatus.proposed.value,
                    )
                )
                proposed += 1
        from .models import utcnow

        run.products_seen = len(products)
        run.diffs_proposed = proposed
        run.status = RunStatus.completed.value
        run.finished_at = utcnow()
        db.commit()
        log.info("optimise_run_completed", run_id=run.id, products=len(products), diffs=proposed)
        return {"run_id": run.id, "products": len(products), "diffs": proposed}
    except Exception as exc:  # recorded on the run, never swallowed
        db.rollback()
        run = db.get(OptimisationRun, run_id)
        if run is not None:
            from .models import utcnow

            run.status = RunStatus.failed.value
            run.error = f"{type(exc).__name__}: {exc}"
            run.finished_at = utcnow()
            db.commit()
        log.error("optimise_run_failed", run_id=run_id, error=str(exc))
        raise
    finally:
        db.close()
