import pytest

from apps.analytics.models import Customer, Order
from conftest import upload

pytestmark = pytest.mark.django_db

GOOD = (
    "A1,2026-01-10,Layla Hassan,LAYLA@example.com,UAE,online,Earbuds,Audio,2,49.90\n"
    "A2,2026-01-11,Omar Farouk,omar@example.com,Qatar,Store,Lamp,Home,1,39\n"
    "A3,2026-01-12,Layla Hassan,layla@example.com,UAE,amazon,Earbuds,Audio,1,$49.90\n"
)


def test_import_creates_orders_and_dedupes_customers(api, user):
    res = upload(api, GOOD)
    assert res.status_code == 201, res.data
    assert res.data["rows_imported"] == 3 and res.data["errors"] == []
    assert Customer.objects.filter(owner=user).count() == 2  # email matching is case-insensitive
    a1 = Order.objects.get(external_id="A1")
    assert str(a1.revenue) == "99.80"
    assert Order.objects.get(external_id="A2").channel == "retail"  # "Store" alias
    assert Order.objects.get(external_id="A3").channel == "marketplace"


def test_reimport_is_idempotent(api):
    upload(api, GOOD)
    res = upload(api, GOOD)
    assert res.data["rows_imported"] == 0 and res.data["rows_skipped"] == 3
    assert Order.objects.count() == 3


def test_row_level_errors_are_reported(api):
    bad = (
        "B1,not-a-date,X,x@example.com,UAE,online,P,C,1,10\n"
        "B2,2026-01-01,Y,not-an-email,UAE,online,P,C,1,10\n"
        "B3,2026-01-01,Z,z@example.com,UAE,carrier-pigeon,P,C,1,10\n"
        "B4,2026-01-01,W,w@example.com,UAE,online,P,C,-3,10\n"
        "B5,2026-01-01,V,v@example.com,UAE,online,,C,1,10\n"
        "B6,2026-01-01,OK,ok@example.com,UAE,online,P,C,1,10\n"
    )
    res = upload(api, bad)
    assert res.data["rows_imported"] == 1
    fields = {(e["row"], e["field"]) for e in res.data["errors"]}
    assert fields == {
        (2, "date"),
        (3, "customer_email"),
        (4, "channel"),
        (5, "quantity"),
        (6, "product"),
    }


def test_header_aliases_and_missing_columns(api):
    res = upload(
        api,
        "C1,2026-02-01,A,a@example.com,online,P,C,1,5\n",
        header="Order,Order Date,Customer,Email,Sales Channel,Product,Category,Qty,Price\n",
    )
    assert res.status_code == 201 and res.data["rows_imported"] == 1
    missing = upload(api, "x\n", header="order_id,date\n")
    assert missing.status_code == 400
    assert "Missing required column" in str(missing.data["file"])


def test_rejects_non_csv_and_binary(api):
    from django.core.files.uploadedfile import SimpleUploadedFile

    exe = SimpleUploadedFile("evil.exe", b"MZ\x00\x00", content_type="application/octet-stream")
    assert api.post("/api/imports/", {"file": exe}, format="multipart").status_code == 400
    junk = SimpleUploadedFile("junk.csv", b"\xff\xfe\x00\x81\x00", content_type="text/csv")
    assert api.post("/api/imports/", {"file": junk}, format="multipart").status_code == 400


def test_imports_are_private(api, other):
    from rest_framework.test import APIClient

    upload(api, GOOD)
    c = APIClient()
    c.force_authenticate(other)
    assert c.get("/api/overview/").data["kpis"]["orders"]["value"] == 0
    assert c.get("/api/customers/").data["count"] == 0
    first = Customer.objects.first()
    assert c.get(f"/api/customers/{first.id}/").status_code == 404
