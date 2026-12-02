"""Generates a realistic, seasonal sales history so the dashboard can be explored instantly."""

from __future__ import annotations

import math
import random
from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction

from .models import Customer, Order

CATALOG = {
    "Audio": [("Wireless Earbuds", 49.9), ("Studio Headphones", 189.0), ("Smart Speaker", 89.0)],
    "Wearables": [("Fitness Band", 59.0), ("Smartwatch Pro", 249.0)],
    "Home": [("Air Purifier", 159.0), ("Smart Lamp", 39.0), ("Coffee Grinder", 69.0)],
    "Accessories": [("USB-C Charger", 24.0), ("Laptop Sleeve", 29.0), ("Phone Case", 19.0)],
}
COUNTRIES = [
    ("UAE", 30),
    ("Saudi Arabia", 25),
    ("Qatar", 10),
    ("Kuwait", 8),
    ("Jordan", 9),
    ("Egypt", 10),
    ("Palestine", 8),
]
CHANNELS = [("online", 50), ("marketplace", 22), ("retail", 18), ("social", 10)]
FIRST = [
    "Layla",
    "Omar",
    "Noor",
    "Yousef",
    "Hana",
    "Ali",
    "Sara",
    "Khalid",
    "Maya",
    "Adam",
    "Lina",
    "Zaid",
    "Rami",
    "Dana",
    "Fatima",
    "Hassan",
    "Reem",
    "Tariq",
    "Salma",
    "Kareem",
]
LAST = [
    "Hassan",
    "Farouk",
    "Khalil",
    "Amin",
    "Saeed",
    "Rahman",
    "Nasser",
    "Odeh",
    "Haddad",
    "Saleh",
]


def _pick(rng, weighted):
    return rng.choices([w[0] for w in weighted], weights=[w[1] for w in weighted])[0]


@transaction.atomic
def generate(owner, days: int = 540, seed: int = 11) -> int:
    rng = random.Random(seed)  # noqa: S311 - demo data only
    customers = []
    for i in range(420):
        first, last = rng.choice(FIRST), rng.choice(LAST)
        customers.append(
            Customer(
                owner=owner,
                name=f"{first} {last}",
                country=_pick(rng, COUNTRIES),
                email=f"{first.lower()}.{last.lower()}{i}@example.com",
            )
        )
    Customer.objects.bulk_create(customers)
    customers = list(Customer.objects.filter(owner=owner))

    # Each customer joins at some point (some very recently), some churn, and a few buy a lot.
    def join_day() -> int:  # in "days ago"
        r = rng.random()
        return days if r < 0.3 else rng.randint(0, 25) if r < 0.36 else rng.randint(0, days)

    joined = {c.id: join_day() for c in customers}
    churned = {c.id: rng.randint(0, 200) if rng.random() < 0.2 else -1 for c in customers}
    weight = {c.id: min(rng.paretovariate(2.5), 8) for c in customers}

    orders, today, n = [], date.today(), 0
    for d in range(days, -1, -1):
        day = today - timedelta(days=d)
        active = [c for c in customers if joined[c.id] >= d > churned[c.id]]
        if not active:
            continue
        growth = 1 + (days - d) / days * 0.8
        # Retail seasonality: peak around late November (Black Friday / holiday season)
        season = 1 + 0.35 * math.sin((day.timetuple().tm_yday / 365) * 2 * math.pi - 4.1)
        weekend = 1.25 if day.weekday() in (4, 5) else 1.0
        active_weights = [weight[c.id] for c in active]
        for _ in range(max(0, int(rng.gauss(9 * growth * season * weekend, 2.5)))):
            n += 1
            customer = rng.choices(active, weights=active_weights)[0]
            category = rng.choice(list(CATALOG))
            product, price = rng.choice(CATALOG[category])
            qty = rng.choices([1, 2, 3, 4], weights=[70, 20, 7, 3])[0]
            unit = Decimal(str(price)).quantize(Decimal("0.01"))
            orders.append(
                Order(
                    owner=owner,
                    customer=customer,
                    external_id=f"DEMO-{n:06d}",
                    date=day,
                    channel=_pick(rng, CHANNELS),
                    product=product,
                    category=category,
                    quantity=qty,
                    unit_price=unit,
                    revenue=unit * qty,
                    country=customer.country,
                )
            )
    Order.objects.bulk_create(orders, batch_size=2000)
    return len(orders)
