"""CSV import with pandas: normalise, validate every row, report errors, upsert idempotently.

Re-importing the same file is safe: rows are keyed by (owner, order_id), so existing
orders are skipped instead of duplicated.
"""

from __future__ import annotations

import io
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

import pandas as pd
from django.conf import settings
from django.core.validators import validate_email
from django.db import transaction

from .models import Customer, ImportJob, Order

REQUIRED = [
    "order_id",
    "date",
    "customer_name",
    "customer_email",
    "channel",
    "product",
    "category",
    "quantity",
    "unit_price",
]
OPTIONAL = ["country"]
ALIASES = {
    "order": "order_id",
    "id": "order_id",
    "order_date": "date",
    "email": "customer_email",
    "customer": "customer_name",
    "name": "customer_name",
    "qty": "quantity",
    "price": "unit_price",
    "sales_channel": "channel",
}

CHANNEL_MAP = {
    "store": "retail",
    "shop": "retail",
    "web": "online",
    "website": "online",
    "amazon": "marketplace",
    "instagram": "social",
    "facebook": "social",
}
TEMPLATE = (
    "order_id,date,customer_name,customer_email,country,channel,product,category,quantity,unit_price\n"
    "A-1001,2026-01-15,Layla Hassan,layla@example.com,UAE,online,Wireless Earbuds,Audio,2,49.90\n"
)


class ImportFormatError(ValueError):
    pass


@dataclass
class Report:
    total: int = 0
    imported: int = 0
    skipped: int = 0
    errors: list[dict] = field(default_factory=list)


def _clean_columns(df: pd.DataFrame) -> pd.DataFrame:
    df.columns = [
        ALIASES.get(c, c) for c in (str(c).strip().lower().replace(" ", "_") for c in df.columns)
    ]
    missing = [c for c in REQUIRED if c not in df.columns]
    if missing:
        raise ImportFormatError(f"Missing required column(s): {', '.join(missing)}.")
    for col in OPTIONAL:
        if col not in df.columns:
            df[col] = ""
    return df[REQUIRED + OPTIONAL]


def read_csv(raw: bytes) -> pd.DataFrame:
    try:
        df = pd.read_csv(io.BytesIO(raw), dtype=str, keep_default_na=False, encoding="utf-8-sig")
    except (UnicodeDecodeError, pd.errors.ParserError, pd.errors.EmptyDataError) as exc:
        raise ImportFormatError("The file is not a readable UTF-8 CSV.") from exc
    if len(df) > settings.IMPORT_MAX_ROWS:
        raise ImportFormatError(f"Files are limited to {settings.IMPORT_MAX_ROWS:,} rows.")
    df = _clean_columns(df)
    return df.apply(lambda s: s.str.strip())


def _validate(row: dict, line: int, errors: list[dict]) -> dict | None:
    def err(fieldname, message):
        errors.append({"row": line, "field": fieldname, "message": message})

    ok = True
    for col in REQUIRED:
        if not row[col]:
            err(col, "is required")
            ok = False
    if not ok:
        return None
    date = pd.to_datetime(row["date"], errors="coerce", dayfirst=False)
    if pd.isna(date):
        err("date", f"'{row['date']}' is not a valid date")
        ok = False
    try:
        validate_email(row["customer_email"])
    except Exception:  # noqa: BLE001
        err("customer_email", f"'{row['customer_email']}' is not a valid email")
        ok = False
    channel = CHANNEL_MAP.get(row["channel"].lower(), row["channel"].lower())
    if channel not in {c.value for c in Order.Channel}:
        err("channel", f"'{row['channel']}' must be one of online, retail, marketplace, social")
        ok = False
    try:
        qty = int(float(row["quantity"]))
        if qty <= 0 or qty > 100000:
            raise ValueError
    except ValueError:
        err("quantity", "must be a positive whole number")
        ok = False
    try:
        price = Decimal(row["unit_price"].replace(",", "").replace("$", ""))
        if price < 0:
            raise InvalidOperation
    except InvalidOperation:
        err("unit_price", "must be a non-negative number")
        ok = False
    if not ok:
        return None
    return {
        "external_id": row["order_id"][:64],
        "date": date.date(),
        "channel": channel,
        "name": row["customer_name"][:150],
        "email": row["customer_email"].lower(),
        "country": row["country"][:60],
        "product": row["product"][:150],
        "category": row["category"][:80],
        "quantity": qty,
        "unit_price": price.quantize(Decimal("0.01")),
    }


@transaction.atomic
def import_orders(owner, raw: bytes, filename: str) -> ImportJob:
    df = read_csv(raw)
    report = Report(total=len(df))
    valid = []
    for i, row in enumerate(df.to_dict("records"), start=2):  # row 1 is the header
        cleaned = _validate(row, i, report.errors)
        if cleaned:
            valid.append(cleaned)

    existing = set(
        Order.objects.filter(
            owner=owner, external_id__in=[v["external_id"] for v in valid]
        ).values_list("external_id", flat=True)
    )
    seen: set[str] = set()
    fresh = []
    for v in valid:
        if v["external_id"] in existing or v["external_id"] in seen:
            report.skipped += 1
            continue
        seen.add(v["external_id"])
        fresh.append(v)

    customers = {
        c.email: c
        for c in Customer.objects.filter(owner=owner, email__in={v["email"] for v in fresh})
    }
    new_customers = {}
    for v in fresh:
        if v["email"] not in customers and v["email"] not in new_customers:
            new_customers[v["email"]] = Customer(
                owner=owner, email=v["email"], name=v["name"], country=v["country"]
            )
    Customer.objects.bulk_create(new_customers.values())
    customers.update(
        {c.email: c for c in Customer.objects.filter(owner=owner, email__in=new_customers.keys())}
    )

    Order.objects.bulk_create(
        [
            Order(
                owner=owner,
                customer=customers[v["email"]],
                external_id=v["external_id"],
                date=v["date"],
                channel=v["channel"],
                product=v["product"],
                category=v["category"],
                quantity=v["quantity"],
                unit_price=v["unit_price"],
                revenue=v["unit_price"] * v["quantity"],
                country=v["country"],
            )
            for v in fresh
        ],
        batch_size=1000,
    )
    report.imported = len(fresh)
    return ImportJob.objects.create(
        owner=owner,
        filename=filename[:255],
        rows_total=report.total,
        rows_imported=report.imported,
        rows_skipped=report.skipped,
        errors=report.errors[:500],
    )
