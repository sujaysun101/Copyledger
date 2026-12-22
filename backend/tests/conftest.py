import os

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["CELERY_TASK_ALWAYS_EAGER"] = "true"

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.shopify import Product, fake_client


@pytest.fixture()
def client():
    # Reset the fake Shopify catalogue per test: approving a live diff
    # mutates product titles, and tests must not leak that into each other.
    fake_client.writes.clear()
    fake_client.catalogue = {
        "demo-shop.myshopify.com": [
            Product(id="p1", title="Organic  Cotton   T-Shirt T-Shirt - Blue"),
            Product(id="p2", title="Plain Mug"),
        ]
    }
    return TestClient(app)
