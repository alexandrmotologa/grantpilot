import { formatEurFromCents } from "./formatters";
import type {
  BudgetSolution,
  CompanyProfile,
  DeMinimisEvaluation,
  EligibilityCheckItem,
  EligibilityEvaluation,
  GrantCall,
  RelationType,
  SmeAggregationRow,
  SmeEvaluationResult,
  SmeTier,
} from "./types";

export function deriveRelationTypeFromOwnership(
  ownershipPct: number
): RelationType {
  const pct = Math.min(100, Math.max(0, ownershipPct));
  if (pct > 50) return "linked";
  if (pct >= 25) return "partner";
  return "autonomous";
}

const MICRO_TURNOVER_CAP = 200_000_000; // EUR 2,000,000
const SMALL_TURNOVER_CAP = 1_000_000_000; // EUR 10,000,000
const MEDIUM_TURNOVER_CAP = 5_000_000_000; // EUR 50,000,000
const MEDIUM_BALANCE_CAP = 4_300_000_000; // EUR 43,000,000

export function normalizeNaceCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function matchesExcludedNace(
  code: string,
  excludedPrefixes: string[]
): string | null {
  const normalized = normalizeNaceCode(code);
  if (!normalized) return null;
  const digitsOnly = normalized.replace(/[^0-9A-Z]/g, "");

  for (const rawPrefix of excludedPrefixes) {
    const prefix = normalizeNaceCode(rawPrefix);
    if (!prefix) continue;
    const prefixDigits = prefix.replace(/[^0-9A-Z]/g, "");
    if (
      normalized === prefix ||
      normalized.startsWith(`${prefix}.`) ||
      digitsOnly.startsWith(prefixDigits)
    ) {
      return prefix;
    }
  }
  return null;
}

export function evaluateSmeStatus(company: CompanyProfile): SmeEvaluationResult {
  const standaloneHeadcountAwu = Math.max(0, company.headcountAwu);
  const standaloneTurnoverCents = Math.max(0, company.annualTurnoverCents);
  const standaloneBalanceSheetCents = Math.max(0, company.balanceSheetCents);

  let aggregatedHeadcountAwu = standaloneHeadcountAwu;
  let aggregatedTurnoverCents = standaloneTurnoverCents;
  let aggregatedBalanceSheetCents = standaloneBalanceSheetCents;

  const aggregations: SmeAggregationRow[] = company.relatedEnterprises.map(
    (rel) => {
      const pct = Math.min(100, Math.max(0, rel.ownershipPct));
      const effectiveRelation = deriveRelationTypeFromOwnership(pct);
      let weight = 0;
      if (effectiveRelation === "linked") {
        weight = 1;
      } else if (effectiveRelation === "partner") {
        weight = pct / 100;
      }

      const addedHeadcountAwu =
        Math.round(Math.max(0, rel.headcountAwu) * weight * 100) / 100;
      const addedTurnoverCents = Math.round(
        Math.max(0, rel.annualTurnoverCents) * weight
      );
      const addedBalanceSheetCents = Math.round(
        Math.max(0, rel.balanceSheetCents) * weight
      );

      aggregatedHeadcountAwu += addedHeadcountAwu;
      aggregatedTurnoverCents += addedTurnoverCents;
      aggregatedBalanceSheetCents += addedBalanceSheetCents;

      return {
        id: rel.id,
        name: rel.name,
        relationType: effectiveRelation,
        ownershipPct: pct,
        weight,
        addedHeadcountAwu,
        addedTurnoverCents,
        addedBalanceSheetCents,
      };
    }
  );

  aggregatedHeadcountAwu = Math.round(aggregatedHeadcountAwu * 100) / 100;

  let tier: SmeTier = "non_sme";
  if (
    aggregatedHeadcountAwu < 10 &&
    (aggregatedTurnoverCents <= MICRO_TURNOVER_CAP ||
      aggregatedBalanceSheetCents <= MICRO_TURNOVER_CAP)
  ) {
    tier = "micro";
  } else if (
    aggregatedHeadcountAwu < 50 &&
    (aggregatedTurnoverCents <= SMALL_TURNOVER_CAP ||
      aggregatedBalanceSheetCents <= SMALL_TURNOVER_CAP)
  ) {
    tier = "small";
  } else if (
    aggregatedHeadcountAwu < 250 &&
    (aggregatedTurnoverCents <= MEDIUM_TURNOVER_CAP ||
      aggregatedBalanceSheetCents <= MEDIUM_BALANCE_CAP)
  ) {
    tier = "medium";
  }

  return {
    tier,
    isSme: tier !== "non_sme",
    standaloneHeadcountAwu,
    standaloneTurnoverCents,
    standaloneBalanceSheetCents,
    aggregatedHeadcountAwu,
    aggregatedTurnoverCents,
    aggregatedBalanceSheetCents,
    aggregations,
  };
}

const SME_TIER_LABELS: Record<SmeTier, string> = {
  micro: "Micro Enterprise",
  small: "Small Enterprise",
  medium: "Medium Enterprise",
  non_sme: "Large / Non-SME",
};

export function evaluateCompanyEligibility(params: {
  company: CompanyProfile;
  call: GrantCall;
  deMinimis: DeMinimisEvaluation;
  budget: BudgetSolution;
}): EligibilityEvaluation {
  const { company, call, deMinimis, budget } = params;
  const sme = evaluateSmeStatus(company);
  const checks: EligibilityCheckItem[] = [];
  const blockers: string[] = [];
  const warnings: string[] = [];

  // 1. SME tier check (EU 2003/361/EC)
  const smeAllowed =
    sme.tier !== "non_sme" && call.rules.allowedSmeTiers.includes(sme.tier);
  if (!smeAllowed) {
    const msg =
      sme.tier === "non_sme"
        ? `Aggregated headcount (${sme.aggregatedHeadcountAwu} AWU) or financials exceed EU SME limits.`
        : `${SME_TIER_LABELS[sme.tier]} is excluded by ${call.programCode} (allows ${call.rules.allowedSmeTiers.join(", ")}).`;
    blockers.push(msg);
    checks.push({
      id: "sme_tier",
      label: "SME Status (EU 2003/361/EC)",
      status: "fail",
      observed: `${SME_TIER_LABELS[sme.tier]} (${sme.aggregatedHeadcountAwu} AWU)`,
      threshold: call.rules.allowedSmeTiers.map((t) => SME_TIER_LABELS[t]).join(" / "),
      detail: msg,
    });
  } else {
    checks.push({
      id: "sme_tier",
      label: "SME Status (EU 2003/361/EC)",
      status: "pass",
      observed: `${SME_TIER_LABELS[sme.tier]} (${sme.aggregatedHeadcountAwu} AWU, ${formatEurFromCents(sme.aggregatedTurnoverCents)} turnover)`,
      threshold: "< 250 AWU and <= EUR 50M turnover or EUR 43M balance sheet",
      detail:
        sme.aggregations.length > 0
          ? `Includes ${sme.aggregations.length} partner/linked entity aggregation(s).`
          : "Autonomous applicant within SME limits.",
    });
  }

  // 2. Primary & Secondary NACE/CAEM Exclusions
  const primaryExcluded = matchesExcludedNace(
    company.primaryNace,
    call.rules.excludedNacePrefixes
  );
  const secondaryMatches = company.secondaryNaces
    .map((code) => ({
      code,
      matched: matchesExcludedNace(code, call.rules.excludedNacePrefixes),
    }))
    .filter((item) => item.matched !== null);

  if (primaryExcluded) {
    const msg = `Primary NACE/CAEM ${normalizeNaceCode(company.primaryNace)} matches excluded sector prefix ${primaryExcluded}.`;
    blockers.push(msg);
    checks.push({
      id: "nace_sector",
      label: "NACE / CAEM Sector Eligibility",
      status: "fail",
      observed: normalizeNaceCode(company.primaryNace),
      threshold: `Excluded: ${call.rules.excludedNacePrefixes.join(", ") || "None"}`,
      detail: msg,
    });
  } else if (secondaryMatches.length > 0) {
    const matchedCodes = secondaryMatches.map((m) => m.code).join(", ");
    const msg = `Secondary NACE (${matchedCodes}) falls under an excluded sector. Separate ring-fenced project accounting is required.`;
    warnings.push(msg);
    checks.push({
      id: "nace_sector",
      label: "NACE / CAEM Sector Eligibility",
      status: "warn",
      observed: `Primary ${normalizeNaceCode(company.primaryNace)} (Secondary: ${matchedCodes})`,
      threshold: `Excluded: ${call.rules.excludedNacePrefixes.join(", ")}`,
      detail: msg,
    });
  } else {
    checks.push({
      id: "nace_sector",
      label: "NACE / CAEM Sector Eligibility",
      status: "pass",
      observed: normalizeNaceCode(company.primaryNace),
      threshold: `Excluded: ${call.rules.excludedNacePrefixes.join(", ") || "None"}`,
      detail: "Primary and secondary NACE/CAEM activities are permitted under this call.",
    });
  }

  // 3. Operating history
  if (company.operatingYears < call.rules.minOperatingYears) {
    const msg = `Company operating history (${company.operatingYears} yr) is below call minimum (${call.rules.minOperatingYears} yr).`;
    blockers.push(msg);
    checks.push({
      id: "operating_years",
      label: "Operating History",
      status: "fail",
      observed: `${company.operatingYears} years`,
      threshold: `>= ${call.rules.minOperatingYears} years`,
      detail: msg,
    });
  } else {
    checks.push({
      id: "operating_years",
      label: "Operating History",
      status: "pass",
      observed: `${company.operatingYears} years`,
      threshold: `>= ${call.rules.minOperatingYears} years`,
      detail: "Meets minimum incorporation track record.",
    });
  }

  // 4. Rolling 3-Year De Minimis Headroom
  if (call.rules.deMinimisApplicable) {
    if (deMinimis.remainingHeadroomCents <= 0) {
      const msg = "De Minimis 3-year rolling EUR 300,000 ceiling is fully exhausted.";
      blockers.push(msg);
      checks.push({
        id: "de_minimis",
        label: "3-Year De Minimis Headroom (EU 2023/2831)",
        status: "fail",
        observed: `${formatEurFromCents(deMinimis.remainingHeadroomCents)} remaining`,
        threshold: "EUR 300,000 rolling 3-year cap",
        detail: msg,
      });
    } else if (budget.bindingConstraint === "DE_MINIMIS_CAP") {
      const msg = `De Minimis remaining headroom (${formatEurFromCents(deMinimis.remainingHeadroomCents)}) caps the grant below the program maximum (${formatEurFromCents(call.rules.programMaxGrantCents)}).`;
      warnings.push(msg);
      checks.push({
        id: "de_minimis",
        label: "3-Year De Minimis Headroom (EU 2023/2831)",
        status: "warn",
        observed: `${formatEurFromCents(deMinimis.remainingHeadroomCents)} remaining (${deMinimis.utilizationPct}% used)`,
        threshold: "EUR 300,000 rolling 3-year cap",
        detail: msg,
      });
    } else {
      checks.push({
        id: "de_minimis",
        label: "3-Year De Minimis Headroom (EU 2023/2831)",
        status: "pass",
        observed: `${formatEurFromCents(deMinimis.remainingHeadroomCents)} remaining`,
        threshold: "EUR 300,000 rolling 3-year cap",
        detail: `${formatEurFromCents(deMinimis.usedCents)} counted across ${deMinimis.activeCount} active award(s).`,
      });
    }
  } else {
    checks.push({
      id: "de_minimis",
      label: "3-Year De Minimis Headroom",
      status: "pass",
      observed: "Not applicable (GBER / R&D Exemption)",
      threshold: "Exempted under call scheme",
      detail: "Call does not consume the EUR 300,000 De Minimis single-undertaking ceiling.",
    });
  }

  // 5. Budget floor & eligible costs
  if (budget.eligibleTotalCents <= 0) {
    const msg = "No eligible project costs remain after VAT and category quarantine.";
    blockers.push(msg);
    checks.push({
      id: "budget_floor",
      label: "Eligible Budget & Minimum Grant",
      status: "fail",
      observed: "EUR 0 eligible",
      threshold: `>= ${formatEurFromCents(call.rules.programMinGrantCents)} grant`,
      detail: msg,
    });
  } else if (budget.belowProgramMinGrant) {
    const msg = `Maximum achievable grant (${formatEurFromCents(budget.maxGrantCents)}) is below program minimum (${formatEurFromCents(call.rules.programMinGrantCents)}).`;
    blockers.push(msg);
    checks.push({
      id: "budget_floor",
      label: "Eligible Budget & Minimum Grant",
      status: "fail",
      observed: `${formatEurFromCents(budget.maxGrantCents)} grant`,
      threshold: `>= ${formatEurFromCents(call.rules.programMinGrantCents)} minimum`,
      detail: msg,
    });
  } else if (budget.quarantinedTotalCents > 0) {
    const msg = `${formatEurFromCents(budget.quarantinedTotalCents)} in VAT or capped categories was quarantined into private cash outlay.`;
    warnings.push(msg);
    checks.push({
      id: "budget_floor",
      label: "Eligible Budget & Co-Financing Split",
      status: "warn",
      observed: `${formatEurFromCents(budget.maxGrantCents)} grant (${budget.grantIntensityEffectivePct}% of eligible)`,
      threshold: `Min ${call.rules.minPrivateCofinancePct}% private co-financing`,
      detail: msg,
    });
  } else {
    checks.push({
      id: "budget_floor",
      label: "Eligible Budget & Co-Financing Split",
      status: "pass",
      observed: `${formatEurFromCents(budget.maxGrantCents)} grant`,
      threshold: `Min ${call.rules.minPrivateCofinancePct}% private co-financing`,
      detail: "All budget lines qualify without quarantine.",
    });
  }

  // 6. Verbatim clause evidence warning
  const unverifiedCount = call.clauses.filter((c) => !c.verifiedInSource).length;
  if (unverifiedCount > 0) {
    warnings.push(
      `${unverifiedCount} extracted call clause(s) could not be matched verbatim against source text and require manual check.`
    );
  }

  const overallStatus =
    blockers.length > 0
      ? "DISQUALIFIED"
      : warnings.length > 0
        ? "CONDITIONAL"
        : "ELIGIBLE";

  return {
    overallStatus,
    sme,
    checks,
    blockers,
    warnings,
  };
}
