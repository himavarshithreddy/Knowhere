import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { IntelligencePanel } from "./IntelligencePanel";

describe("IntelligencePanel", () => {
  it("renders summary, key metrics, trends, anomalies, forecasts, and advice", () => {
    render(
      <IntelligencePanel
        data={{
          summary: "Your activation rate improved 15% this week.",
          keyMetrics: [
            { label: "Activation", value: "68%", trend: "+15%", trendDirection: "up", color: "green" },
            { label: "Forgotten", value: "3", trend: "-2", trendDirection: "down", color: "red" },
            { label: "Missions", value: "4", trend: "0", trendDirection: "flat", color: "blue" },
            { label: "Ideas", value: "7", trend: "+1", trendDirection: "up", color: "yellow" },
          ],
          trends: [{ title: "Caching Focus", description: "Consistent Redis saves", iconName: "Activity" }],
          anomalies: [{ description: "High unread ratio", severity: "high" }],
          forecasts: [{ prediction: "Likely to complete 2 missions", timeframe: "Next 7 days" }],
          actionableAdvice: [{ action: "Review DDIA notes", reason: "Saved 90d ago" }],
        }}
      />
    );

    expect(screen.getByText("System Intelligence")).toBeInTheDocument();
    expect(screen.getByText("Your activation rate improved 15% this week.")).toBeInTheDocument();
    expect(screen.getByText("68%")).toBeInTheDocument();
    expect(screen.getByText("Caching Focus")).toBeInTheDocument();
    expect(screen.getByText("High unread ratio")).toBeInTheDocument();
    expect(screen.getByText("Likely to complete 2 missions")).toBeInTheDocument();
    expect(screen.getByText("Review DDIA notes")).toBeInTheDocument();
  });
});
