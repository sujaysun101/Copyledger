from app.shopify import fake_client


def test_full_flow_dry_run_zero_writes(client):
    r = client.post("/api/v1/runs", json={"shop_domain": "demo-shop.myshopify.com", "dry_run": True})
    assert r.status_code == 201
    run = r.json()
    assert run["status"] == "completed"
    assert run["products_seen"] == 2
    assert run["diffs_proposed"] == 1

    diffs = client.get(f"/api/v1/runs/{run['id']}/diffs").json()
    assert diffs["count"] == 1
    diff = diffs["items"][0]
    assert diff["before"] == "Organic  Cotton   T-Shirt T-Shirt - Blue"
    assert diff["after"] == "Organic Cotton T-Shirt - Blue"
    assert diff["status"] == "proposed"

    approved = client.post(f"/api/v1/diffs/{diff['id']}/approve")
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved_dry_run"
    # The dry-run guarantee: approving a dry-run diff performs zero Shopify writes.
    assert fake_client.writes == []


def test_live_run_approve_writes_once(client):
    r = client.post("/api/v1/runs", json={"shop_domain": "demo-shop.myshopify.com", "dry_run": False})
    run = r.json()
    diffs = client.get(f"/api/v1/runs/{run['id']}/diffs").json()
    assert diffs["count"] == 1
    diff = diffs["items"][0]
    approved = client.post(f"/api/v1/diffs/{diff['id']}/approve")
    assert approved.json()["status"] == "applied"
    assert fake_client.writes == [("demo-shop.myshopify.com", "p1", "Organic Cotton T-Shirt - Blue")]


def test_double_approve_conflicts(client):
    r = client.post("/api/v1/runs", json={"shop_domain": "demo-shop.myshopify.com", "dry_run": True})
    run = r.json()
    diff = client.get(f"/api/v1/runs/{run['id']}/diffs").json()["items"][0]
    assert client.post(f"/api/v1/diffs/{diff['id']}/approve").status_code == 200
    again = client.post(f"/api/v1/diffs/{diff['id']}/approve")
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "diff_not_proposed"


def test_error_format_for_missing_run(client):
    r = client.get("/api/v1/runs/99999")
    assert r.status_code == 404
    body = r.json()
    assert body["error"]["code"] == "run_not_found"
    assert body["request_id"]


def test_healthz(client):
    assert client.get("/healthz").json() == {"status": "ok"}
