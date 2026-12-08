export type ExitRiskLevel = "low" | "medium" | "high" | "extreme" | "unknown";
type RatedRiskLevel = Exclude<ExitRiskLevel, "unknown">;

type RiskSignal = {
  level: RatedRiskLevel;
  source: "price-impact" | "reserve-share";
  summary: string;
};

export type ExitRiskAssessment = {
  level: ExitRiskLevel;
  summary: string;
};

const RISK_RANK: Record<RatedRiskLevel, number> = {
  low: 0,
  medium: 1,
  high: 2,
  extreme: 3,
};

function classifyRisk(
  value: number,
  medium: number,
  high: number,
  extreme: number,
): RatedRiskLevel {
  if (value >= extreme) {
    return "extreme";
  }
  if (value >= high) {
    return "high";
  }
  if (value >= medium) {
    return "medium";
  }
  return "low";
}

function formatRiskPercent(value: number): string {
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

export function assessExitRisk(
  priceImpactPct: number | null,
  reserveSharePct: number | null,
): ExitRiskAssessment {
  const signals: RiskSignal[] = [];

  if (priceImpactPct !== null && Number.isFinite(priceImpactPct)) {
    const magnitude = Math.abs(priceImpactPct);
    signals.push({
      level: classifyRisk(magnitude, 1, 5, 15),
      source: "price-impact",
      summary: `Jupiter estimates ${formatRiskPercent(magnitude)} price impact`,
    });
  }

  if (
    reserveSharePct !== null &&
    Number.isFinite(reserveSharePct) &&
    reserveSharePct >= 0
  ) {
    signals.push({
      level: classifyRisk(reserveSharePct, 2, 8, 25),
      source: "reserve-share",
      summary: `your amount represents ${formatRiskPercent(reserveSharePct)} of reported token-side reserves`,
    });
  }

  if (signals.length === 0) {
    return {
      level: "unknown",
      summary:
        "Jupiter price impact and token-side reserve share are unavailable, so exit risk cannot be rated.",
    };
  }

  const level = signals.reduce<RatedRiskLevel>(
    (mostSevere, signal) =>
      RISK_RANK[signal.level] > RISK_RANK[mostSevere]
        ? signal.level
        : mostSevere,
    "low",
  );
  const drivers = signals
    .filter((signal) => signal.level === level)
    .map((signal) => signal.summary);
  const explanation =
    drivers.length === 1
      ? drivers[0]
      : `${drivers[0]} and ${drivers[1]}`;
  const summary = `${explanation[0].toUpperCase()}${explanation.slice(1)}`;
  const includesBothSignals = signals.some(
    (signal) => signal.level === level && signal.source === "price-impact",
  ) && signals.some(
    (signal) => signal.level === level && signal.source === "reserve-share",
  );
  const disclaimer = includesBothSignals
    ? "the higher signal determines this level, and neither guarantees execution."
    : drivers[0].startsWith("your amount")
      ? "this is liquidity context, not a swap quote."
      : "quote conditions can change, and execution is not guaranteed.";

  return {
    level,
    summary: `${summary}; ${disclaimer}`,
  };
}
