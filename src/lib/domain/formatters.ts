export function formatEurFromCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const euros = safe / 100;
  const hasFraction = safe % 100 !== 0;
  return `EUR ${euros.toLocaleString("en-US", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  })}`;
}

export function formatCompactEurFromCents(cents: number): string {
  const euros = (Number.isFinite(cents) ? cents : 0) / 100;
  if (Math.abs(euros) >= 1_000_000) {
    return `EUR ${(euros / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(euros) >= 1_000) {
    return `EUR ${(euros / 1_000).toFixed(1)}k`;
  }
  return `EUR ${euros.toFixed(0)}`;
}

export function parseEurToCents(input: string | number): number {
  if (typeof input === "number") {
    return Number.isFinite(input) ? Math.max(0, Math.round(input * 100)) : 0;
  }
  const normalized = input.replace(/[^0-9.,-]/g, "").replace(/,/g, "");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.round(parsed * 100));
}
