import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from conftest import upload

pytestmark = pytest.mark.django_db

ROWS = (
    # previous period (Jan 1-10)
    "P1,2026-01-02,Ali,ali@example.com,UAE,online,Earbuds,Audio,1,100\n"
    # current period (Jan 11-20)
    "C1,2026-01-12,Ali,ali@example.com,UAE,online,Earbuds,Audio,1,100\n"
    "C2,2026-01-13,Ali,ali@example.com,UAE,retail,Lamp,Home,2,50\n"
    "C3,2026-01-15,Noor,noor@example.com,Qatar,online,Watch,Wearables,1,100\n"
)


def get(api, **params):
    return api.get("/api/overview/", {"start": "2026-01-11", "end": "2026-01-20", **params}).data


def test_kpis_and_period_comparison(api):
    upload(api, ROWS)
    data = get(api)
    k = data["kpis"]
    assert k["revenue"]["value"] == "300.00"
    assert k["orders"]["value"] == 3
    assert k["customers"]["value"] == 2
    assert k["aov"]["value"] == "100.00"
    assert k["repeat_rate"]["value"] == 50.0  # Ali ordered twice in the period
    assert k["revenue"]["delta"] == 200.0  # vs 100 in the previous 10 days
    assert data["range"]["granularity"] == "day"


def test_breakdowns_and_filters(api):
    upload(api, ROWS)
    data = get(api)
    assert data["by_channel"][0] == {"key": "online", "revenue": "200.00", "orders": 2}
    assert data["top_products"][0]["product"] in {"Earbuds", "Lamp", "Watch"}
    assert {c["key"] for c in data["by_country"]} == {"UAE", "Qatar"}
    only_qatar = get(api, country="Qatar")
    assert only_qatar["kpis"]["revenue"]["value"] == "100.00"
    only_retail = get(api, channel="retail")
    assert only_retail["kpis"]["orders"]["value"] == 1


def test_overview_is_cached_and_invalidated_by_import(api):
    upload(api, ROWS)
    get(api)
    with CaptureQueriesContext(connection) as ctx:
        get(api)
    assert len(ctx.captured_queries) <= 2  # auth + cache hit, no aggregation queries
    upload(api, "C9,2026-01-16,New,new@example.com,UAE,social,Lamp,Home,1,40\n")
    assert get(api)["kpis"]["orders"]["value"] == 4


def test_customers_segments_and_detail(api):
    upload(api, ROWS)
    res = api.get("/api/customers/", {"ordering": "-lifetime_value"})
    assert res.data["results"][0]["email"] == "ali@example.com"
    assert res.data["results"][0]["orders_count"] == 3
    assert res.data["results"][0]["lifetime_value"] == "300.00"
    segs = {s["key"]: s["count"] for s in api.get("/api/customers/segments/").data}
    assert sum(segs.values()) == 2
    search = api.get("/api/customers/", {"search": "noor"}).data
    assert search["count"] == 1
    detail = api.get(f"/api/customers/{search['results'][0]['id']}/").data
    assert detail["orders"][0]["product"] == "Watch"
    assert api.get("/api/customers/", {"segment": "nope"}).status_code == 400


def test_export_streams_csv_and_escapes_formulas(api):
    upload(api, 'X1,2026-01-12,=HYPERLINK("http://evil"),x@example.com,UAE,online,P,C,1,10\n')
    res = api.get("/api/export.csv", {"start": "2026-01-01", "end": "2026-01-31"})
    body = b"".join(res.streaming_content).decode()
    assert body.splitlines()[0].startswith("order_id,date")
    assert "'=HYPERLINK" in body  # neutralised for Excel


def test_demo_data_and_reset(api):
    res = api.post("/api/demo-data/")
    assert res.status_code == 201 and res.data["orders"] > 3000
    assert api.post("/api/demo-data/").status_code == 400  # only into an empty account
    assert api.get("/api/filters/").data["has_data"] is True
    assert api.delete("/api/demo-data/").status_code == 204
    assert api.get("/api/filters/").data["has_data"] is False


def test_requires_auth():
    from rest_framework.test import APIClient

    assert APIClient().get("/api/overview/").status_code == 401
