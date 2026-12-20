"""Shopify access behind one client interface (stack spec 4.25).

The real client will carry per-shop OAuth tokens, leaky-bucket throttling
and 429 backoff. Until credentials are wired, the app runs against
FakeShopifyClient, which serves recorded-style fixtures and counts every
write so tests can prove dry-run mode performs zero writes. There is no
silent fallback: if the configured client fails, the run is marked failed
with the error recorded.
"""
from dataclasses import dataclass, field
from typing import Protocol


@dataclass
class Product:
    id: str
    title: str


class ShopifyClient(Protocol):
    def list_products(self, shop_domain: str) -> list[Product]: ...

    def update_product_title(self, shop_domain: str, product_id: str, title: str) -> None: ...


@dataclass
class FakeShopifyClient:
    catalogue: dict[str, list[Product]] = field(default_factory=dict)
    writes: list[tuple[str, str, str]] = field(default_factory=list)

    def list_products(self, shop_domain: str) -> list[Product]:
        return list(self.catalogue.get(shop_domain, []))

    def update_product_title(self, shop_domain: str, product_id: str, title: str) -> None:
        self.writes.append((shop_domain, product_id, title))
        for product in self.catalogue.get(shop_domain, []):
            if product.id == product_id:
                product.title = title


# One process-wide fake until real per-shop clients are constructed from
# stored OAuth tokens. Tests import this to assert on writes.
fake_client = FakeShopifyClient(
    catalogue={
        "demo-shop.myshopify.com": [
            Product(id="p1", title="Organic  Cotton   T-Shirt T-Shirt - Blue"),
            Product(id="p2", title="Plain Mug"),
        ]
    }
)


def get_shopify_client() -> ShopifyClient:
    return fake_client
