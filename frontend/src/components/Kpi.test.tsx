import { render, screen } from "@testing-library/react";
import { DollarSign } from "lucide-react";
import { describe, expect, it } from "vitest";
import { KpiCard } from "./Kpi";

describe("KpiCard", () => {
  it("shows a positive delta in green", () => {
    render(<KpiCard label="Revenue" value="$12K" delta={12.5} icon={DollarSign} />);
    const delta = screen.getByText("+12.5% vs previous period");
    expect(delta.className).toContain("text-emerald-600");
  });
  it("handles missing comparison data", () => {
    render(<KpiCard label="Orders" value="0" delta={null} icon={DollarSign} />);
    expect(screen.getByText("No prior data")).toBeInTheDocument();
  });
});
