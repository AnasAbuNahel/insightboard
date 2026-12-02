export interface User {
  id: number;
  email: string;
  full_name: string;
}

export interface Kpi<T = string | number> {
  value: T;
  delta: number | null;
}

export interface Breakdown {
  key: string;
  revenue: string;
  orders: number;
}

export interface Overview {
  range: { start: string; end: string; days: number; granularity: "day" | "week" | "month" };
  kpis: {
    revenue: Kpi<string>;
    orders: Kpi<number>;
    customers: Kpi<number>;
    units: Kpi<number>;
    aov: Kpi<string>;
    repeat_rate: Kpi<number>;
  };
  series: { date: string; revenue: string; orders: number }[];
  by_channel: Breakdown[];
  by_category: Breakdown[];
  by_country: Breakdown[];
  top_products: { product: string; category: string; revenue: string; units: number }[];
}

export interface Filters {
  channels: { value: string; label: string }[];
  countries: string[];
  categories: string[];
  has_data: boolean;
}

export type Segment = "vip" | "loyal" | "new" | "at_risk" | "regular";

export interface Customer {
  id: number;
  name: string;
  email: string;
  country: string;
  orders_count: number;
  lifetime_value: string | null;
  first_order: string | null;
  last_order: string | null;
  segment: Segment;
}

export interface ImportResult {
  rows_total: number;
  rows_imported: number;
  rows_skipped: number;
  errors: { row: number; field: string; message: string }[];
}
