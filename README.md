<div align="center">

# 📊 InsightBoard

**Sales analytics and customer insights for small businesses. Upload a CSV export and get a live dashboard: KPIs, trends, channels, products, markets and automatic customer segments.**

Django REST Framework + pandas + PostgreSQL, React + TypeScript + Recharts

![CI](https://github.com/AnasAbuNahel/insightboard/actions/workflows/ci.yml/badge.svg)
![Django](https://img.shields.io/badge/Django-5.1-092E20?logo=django&logoColor=white)
![pandas](https://img.shields.io/badge/pandas-2.2-150458?logo=pandas&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

<img src="docs/screenshots/dashboard.png" alt="InsightBoard sales dashboard" width="900">

</div>

---

## ✨ Features

- **CSV import** from Shopify, WooCommerce, POS or spreadsheets. Common column names are recognised automatically (`Qty`, `Order Date`, `Email`…), channel names are normalised (`Store` → retail, `Amazon` → marketplace), and every row is validated.
- **Row-level error report**: bad dates, emails, channels, quantities and missing values are listed with the row number and column. Valid rows are still imported.
- **Idempotent imports**: re-uploading the same file never creates duplicates (orders are keyed by their source ID).
- **Dashboard**: revenue, orders, average order value, customers, repeat rate and units, each **compared with the previous period**; plus a revenue trend (daily, weekly or monthly depending on the range), channel mix, category bars, top products and top markets.
- **Filters**: 30D / 90D / 6M / 12M, channel, country, category. **CSV export** of exactly what you're looking at.
- **Customers (CRM-lite)**: search, sorting, lifetime value and **automatic RFM segments** (VIP, Loyal, New, At risk, Regular), with a detail drawer showing each customer's order history.
- **Instant demo**: one click loads 18 months of realistic sample data (seasonality, growth, weekend peaks, customers joining and churning) so the dashboard can be explored right away.

## 🏗️ Architecture & performance

```
 CSV ─► pandas (parse, normalise headers, trim)  ─► row validation ─► bulk upsert (1 query per 1,000 rows)
                                                                            │
 React + Recharts ◄── JSON ◄── DRF ◄── cache (per-user version key) ◄── SQL GROUP BY aggregations
```

- **All analytics run in the database**: `SUM`/`COUNT`/`GROUP BY` with `TruncDay/Week/Month`. No rows are pulled into Python to be summed.
- **Composite indexes** on `(owner, date)`, `(owner, channel, date)` and `(owner, category)` match the dashboard filters.
- **Per-user cache with version keys**: any import or reset bumps the user's version, so stale data is never served. A test confirms that a cached dashboard costs **no aggregation queries**.
- **Bulk inserts** with deduplication done in memory, and **streaming CSV export** (`StreamingHttpResponse` + `iterator()`), so large exports don't load into RAM.
- Front end: route-level code splitting (charts in their own chunk), React Query caching, previous data kept on screen while filters change.

## 🔐 Security

| Concern | How it's handled |
|---|---|
| Multi-tenant data | Every query is scoped to the signed-in owner; another user's customer returns **404** (tested). |
| Auth | JWT in **httpOnly cookies** + **CSRF** on writes; throttled auth and import endpoints. |
| Uploads | `.csv` only, 5 MB limit, row limit, UTF-8 validation; values are length-capped before storage. |
| **CSV/Excel formula injection** | Exported cells that start with `=`, `+`, `-` or `@` are escaped, so a malicious customer name can't run formulas in Excel (tested). |
| Destructive actions | "Load sample data" only works on an empty account, and deleting data requires confirmation. |
| Headers | HSTS, `nosniff`, `DENY` framing and a strict Content-Security-Policy. |

## 🧪 Tests

```bash
cd backend && pytest       # 13 tests, run on SQLite locally and PostgreSQL in CI
cd frontend && npm test    # formatting helpers & KPI card
```

The tests cover import parsing, header aliases, channel normalisation, row-level errors, idempotent re-import, rejected binary or non-CSV files, data isolation between users, KPI maths with period comparison, filters, cache hits and invalidation, customer stats and segments, CSV export with formula escaping, and demo data load and reset.

Try the importer with [`docs/sample-with-errors.csv`](docs/sample-with-errors.csv). It mixes valid rows, invalid rows and a duplicate.

## 🖼️ Screenshots

| Import with error report | Customer segments |
|---|---|
| ![Import](docs/screenshots/import.png) | ![Customers](docs/screenshots/customers.png) |

| Customer detail | 12-month view, online only | Mobile |
|---|---|---|
| ![Customer](docs/screenshots/customer.png) | ![12M](docs/screenshots/dashboard-12m.png) | ![Mobile](docs/screenshots/mobile.png) |

## 🚀 Getting started

### Docker

```bash
docker compose up --build
docker compose exec backend python manage.py seed_demo
```

Open **http://localhost:8084** and sign in as `demo@insightboard.dev` / `Demo12345!`.

### Local development

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
export DJANGO_DEBUG=True
python manage.py migrate && python manage.py seed_demo
python manage.py runserver
```

```bash
cd frontend && npm install && npm run dev    # http://localhost:5177
```

### CSV format

```csv
order_id,date,customer_name,customer_email,country,channel,product,category,quantity,unit_price
A-1001,2026-01-15,Layla Hassan,layla@example.com,UAE,online,Wireless Earbuds,Audio,2,49.90
```

`channel` must be one of `online`, `retail`, `marketplace` or `social`; common aliases are mapped automatically. A template can be downloaded from the Import page.

## 📡 API overview

| Endpoint | Description |
|---|---|
| `GET /api/overview/?start=&end=&channel=&country=&category=` | KPIs with deltas, time series, breakdowns, top products |
| `GET /api/filters/` | Available channels, countries, categories |
| `GET /api/customers/?search=&segment=&ordering=` · `GET /api/customers/:id/` | Customer list & detail |
| `GET /api/customers/segments/` | Segment counts and definitions |
| `POST /api/imports/` · `GET /api/imports/` · `GET /api/imports/template.csv` | Import CSV, history, template |
| `GET /api/export.csv?…` | Streaming export of filtered orders |
| `POST/DELETE /api/demo-data/` | Load sample data / delete all data |

---

<div align="center">

Built by **[Anas Abu Nahel](https://github.com/AnasAbuNahel)**, Full-Stack Developer (React · Django · Flask · Data).
Want a dashboard for your business data? Let's talk.

</div>
