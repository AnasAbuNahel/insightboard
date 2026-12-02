"""Aggregations for the dashboard. Everything runs in the database (GROUP BY), never in Python."""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count, Max, Min, QuerySet, Sum
from django.db.models.functions import TruncDay, TruncMonth, TruncWeek

from .models import Customer, Order

ZERO = Decimal("0")


def filtered(owner, params) -> tuple[QuerySet, date, date]:
    qs = Order.objects.filter(owner=owner)
    bounds = qs.aggregate(first=Min("date"), last=Max("date"))
    end = _parse(params.get("end")) or bounds["last"] or date.today()
    start = _parse(params.get("start")) or end - timedelta(days=89)
    if start > end:
        start, end = end, start
    if channel := params.get("channel"):
        qs = qs.filter(channel=channel)
    if country := params.get("country"):
        qs = qs.filter(country=country)
    if category := params.get("category"):
        qs = qs.filter(category=category)
    return qs, start, end


def _parse(value):
    try:
        return date.fromisoformat(value) if value else None
    except ValueError:
        return None


def _kpis(qs: QuerySet) -> dict:
    agg = qs.aggregate(
        revenue=Sum("revenue"),
        orders=Count("id"),
        customers=Count("customer", distinct=True),
        units=Sum("quantity"),
    )
    revenue = agg["revenue"] or ZERO
    orders = agg["orders"] or 0
    repeat = qs.values("customer").annotate(n=Count("id")).filter(n__gt=1).count() if orders else 0
    return {
        "revenue": revenue,
        "orders": orders,
        "customers": agg["customers"] or 0,
        "units": agg["units"] or 0,
        "aov": (revenue / orders) if orders else ZERO,
        "repeat_rate": round(100 * repeat / agg["customers"], 1) if agg["customers"] else 0.0,
    }


def _delta(cur, prev) -> float | None:
    cur, prev = float(cur), float(prev)
    return None if prev == 0 else round(100 * (cur - prev) / prev, 1)


def overview(owner, params) -> dict:
    qs, start, end = filtered(owner, params)
    span = (end - start).days + 1
    current = qs.filter(date__range=(start, end))
    previous = qs.filter(date__range=(start - timedelta(days=span), start - timedelta(days=1)))
    cur, prev = _kpis(current), _kpis(previous)

    trunc = TruncDay if span <= 92 else TruncWeek if span <= 370 else TruncMonth
    series = (
        current.annotate(bucket=trunc("date"))
        .values("bucket")
        .annotate(revenue=Sum("revenue"), orders=Count("id"))
        .order_by("bucket")
    )

    def breakdown(field, limit=None):
        rows = (
            current.values(field)
            .annotate(revenue=Sum("revenue"), orders=Count("id"))
            .order_by("-revenue")
        )
        return [
            {"key": r[field] or "Unknown", "revenue": f"{r['revenue']:.2f}", "orders": r["orders"]}
            for r in (rows[:limit] if limit else rows)
        ]

    top_products = (
        current.values("product", "category")
        .annotate(revenue=Sum("revenue"), units=Sum("quantity"))
        .order_by("-revenue")[:8]
    )
    return {
        "range": {
            "start": start.isoformat(),
            "end": end.isoformat(),
            "days": span,
            "granularity": trunc.__name__.replace("Trunc", "").lower(),
        },
        "kpis": {
            k: {"value": f"{v:.2f}" if isinstance(v, Decimal) else v, "delta": _delta(v, prev[k])}
            for k, v in cur.items()
        },
        "series": [
            {
                "date": r["bucket"].isoformat()[:10],
                "revenue": f"{r['revenue']:.2f}",
                "orders": r["orders"],
            }
            for r in series
        ],
        "by_channel": breakdown("channel"),
        "by_category": breakdown("category"),
        "by_country": breakdown("country", 8),
        "top_products": [
            {
                "product": r["product"],
                "category": r["category"],
                "revenue": f"{r['revenue']:.2f}",
                "units": r["units"],
            }
            for r in top_products
        ],
    }


SEGMENTS = {
    "vip": "Top spenders who bought recently",
    "loyal": "Ordered 3+ times",
    "new": "First order in the last 30 days",
    "at_risk": "No order in the last 120 days",
    "regular": "Everyone else",
}


def customers_with_stats(owner) -> QuerySet:
    return Customer.objects.filter(owner=owner).annotate(
        orders_count=Count("orders"),
        lifetime_value=Sum("orders__revenue"),
        first_order=Min("orders__date"),
        last_order=Max("orders__date"),
    )


def segment_of(c, today: date, vip_threshold: Decimal) -> str:
    if not c.last_order:
        return "regular"
    days_since = (today - c.last_order).days
    if days_since > 120:
        return "at_risk"
    if c.lifetime_value and c.lifetime_value >= vip_threshold and days_since <= 60:
        return "vip"
    if (today - c.first_order).days <= 30:
        return "new"
    if c.orders_count >= 3:
        return "loyal"
    return "regular"


def vip_threshold(owner) -> Decimal:
    """Top 10% of customers by lifetime value."""
    values = list(
        customers_with_stats(owner)
        .exclude(lifetime_value=None)
        .order_by("-lifetime_value")
        .values_list("lifetime_value", flat=True)
    )
    if not values:
        return Decimal("Infinity")
    return values[max(0, len(values) // 10 - 1)]


def reference_today(owner) -> date:
    last = Order.objects.filter(owner=owner).aggregate(d=Max("date"))["d"]
    return last or date.today()
