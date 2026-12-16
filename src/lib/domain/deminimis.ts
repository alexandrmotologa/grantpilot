import type {
  DeMinimisEntry,
  DeMinimisEvaluatedEntry,
  DeMinimisEvaluation,
  DeMinimisWindowMode,
} from "./types";

export const DE_MINIMIS_CAP_CENTS = 30_000_000; // EUR 300,000.00 in integer cents

function parseIsoDateParts(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function subtractThreeYearsIso(referenceIso: string): string {
  const parts = parseIsoDateParts(referenceIso);
  if (!parts) {
    return "2023-01-01";
  }
  const targetYear = parts.year - 3;
  // Clamp Feb 29 on leap years safely to Feb 28 three years earlier
  const maxDayInFeb =
    targetYear % 4 === 0 && (targetYear % 100 !== 0 || targetYear % 400 === 0)
      ? 29
      : 28;
  const day =
    parts.month === 2 && parts.day > maxDayInFeb ? maxDayInFeb : parts.day;
  const mm = String(parts.month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${targetYear}-${mm}-${dd}`;
}

export function evaluateDeMinimis(params: {
  entries: DeMinimisEntry[];
  referenceDate: string;
  windowMode: DeMinimisWindowMode;
  includePending?: boolean;
}): DeMinimisEvaluation {
  const refParts = parseIsoDateParts(params.referenceDate);
  const safeRefDate = refParts ? params.referenceDate.trim() : "2026-12-16";
  const refYear = refParts ? refParts.year : 2026;

  const windowStartDate =
    params.windowMode === "three_fiscal_years"
      ? `${refYear - 2}-01-01`
      : subtractThreeYearsIso(safeRefDate);

  let usedCents = 0;
  let activeCount = 0;

  const evaluatedEntries: DeMinimisEvaluatedEntry[] = params.entries.map(
    (entry) => {
      const amount = Math.max(0, Math.round(entry.amountCents));
      const entryParts = parseIsoDateParts(entry.awardDate);

      if (amount === 0) {
        return {
          ...entry,
          amountCents: amount,
          includedInCap: false,
          reason: "Zero-value entry",
        };
      }

      if (entry.entityScope === "partner") {
        return {
          ...entry,
          amountCents: amount,
          includedInCap: false,
          reason:
            "Partner entity (25%-50%): excluded from single-undertaking De Minimis pool under EU Reg 2023/2831",
        };
      }

      if (entry.status === "EXPIRED") {
        return {
          ...entry,
          amountCents: amount,
          includedInCap: false,
          reason: "Marked expired outside active ceiling",
        };
      }

      if (entry.status === "PENDING" && !params.includePending) {
        return {
          ...entry,
          amountCents: amount,
          includedInCap: false,
          reason: "Pending application (toggle Pending Simulation to include)",
        };
      }

      if (!entryParts) {
        return {
          ...entry,
          amountCents: amount,
          includedInCap: false,
          reason: "Invalid award date format",
        };
      }

      const inWindow =
        params.windowMode === "three_fiscal_years"
          ? entryParts.year >= refYear - 2 && entryParts.year <= refYear
          : entry.awardDate >= windowStartDate && entry.awardDate <= safeRefDate;

      if (!inWindow) {
        return {
          ...entry,
          amountCents: amount,
          includedInCap: false,
          reason:
            entry.awardDate > safeRefDate
              ? "Future award date after reference date"
              : `Outside 3-year rolling window (before ${windowStartDate})`,
        };
      }

      usedCents += amount;
      activeCount += 1;
      return {
        ...entry,
        amountCents: amount,
        includedInCap: true,
        reason:
          entry.entityScope === "applicant"
            ? "Counted in 3-year single-undertaking rolling window"
            : "Linked entity (>50%): aggregated into single-undertaking De Minimis cap",
      };
    }
  );

  const remainingHeadroomCents = Math.max(0, DE_MINIMIS_CAP_CENTS - usedCents);
  const utilizationPct = Math.min(
    100,
    Math.round((usedCents / DE_MINIMIS_CAP_CENTS) * 1000) / 10
  );

  return {
    capCents: DE_MINIMIS_CAP_CENTS,
    usedCents,
    remainingHeadroomCents,
    utilizationPct,
    windowMode: params.windowMode,
    referenceDate: safeRefDate,
    windowStartDate,
    activeCount,
    evaluatedEntries,
  };
}
