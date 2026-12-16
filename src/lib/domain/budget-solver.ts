import { formatEurFromCents } from "./formatters";
import type {
  BudgetCategory,
  BudgetLineInput,
  BudgetSolution,
  GrantCallRules,
  QuarantineReason,
  SolvedBudgetLine,
} from "./types";

const QUARANTINE_LABELS: Record<QuarantineReason, string> = {
  NONE: "Eligible",
  VAT_INELIGIBLE_RECOVERABLE: "Quarantined: Recoverable VAT",
  VAT_EXCLUDED_BY_CALL: "Quarantined: VAT Ineligible in Call",
  SECOND_HAND_EXCLUDED: "Quarantined: Used Equipment Excluded",
  MANUALLY_EXCLUDED: "Quarantined: Excluded by Auditor",
  OVERHEAD_CAP_EXCEEDED: "Capped: Overhead Ceiling Exceeded",
  PAYROLL_CAP_EXCEEDED: "Capped: Payroll Ceiling Exceeded",
  CONSULTANCY_CAP_EXCEEDED: "Capped: Consultancy Ceiling Exceeded",
};

function applyCategoryCap(params: {
  lines: SolvedBudgetLine[];
  category: BudgetCategory;
  maxPct: number;
  referenceBaseCents: number;
  reason: QuarantineReason;
}) {
  if (params.maxPct >= 100) return;
  const maxAllowedCents = Math.max(
    0,
    Math.floor((params.referenceBaseCents * Math.max(0, params.maxPct)) / 100)
  );
  let remainingCapCents = maxAllowedCents;

  for (const line of params.lines) {
    if (line.category !== params.category || line.eligibleAmountCents <= 0) {
      continue;
    }
    if (line.eligibleAmountCents <= remainingCapCents) {
      remainingCapCents -= line.eligibleAmountCents;
      line.capDetail = `Within ${params.maxPct}% cap (${formatEurFromCents(maxAllowedCents)} max of ${formatEurFromCents(params.referenceBaseCents)})`;
      continue;
    }
    const allowed = Math.max(0, remainingCapCents);
    const excess = line.eligibleAmountCents - allowed;
    const otherPreCapCents = Math.max(0, params.referenceBaseCents - line.amountCents);
    const convergedMaxCents =
      params.maxPct < 100
        ? Math.floor((otherPreCapCents * Math.max(0, params.maxPct)) / (100 - Math.max(0, params.maxPct)))
        : line.amountCents;
    line.eligibleAmountCents = allowed;
    line.quarantinedAmountCents += excess;
    line.quarantineReason = params.reason;
    line.quarantineLabel = QUARANTINE_LABELS[params.reason];
    line.capDetail = `Max ${params.maxPct}% of ${formatEurFromCents(params.referenceBaseCents)} = ${formatEurFromCents(maxAllowedCents)}`;
    line.trimTargetCents =
      Math.floor(Math.max(0, Math.min(allowed, convergedMaxCents)) / 100) * 100;
    remainingCapCents = 0;
  }
}

export function solveBudgetCoFinancing(params: {
  lines: BudgetLineInput[];
  callRules: GrantCallRules;
  vatRecoverable: boolean;
  remainingDeMinimisHeadroomCents: number;
}): BudgetSolution {
  const { callRules, vatRecoverable } = params;

  const solvedLines: SolvedBudgetLine[] = params.lines.map((line) => {
    const amountCents = Math.max(0, Math.round(line.amountCents));

    if (line.forceIneligible) {
      return {
        ...line,
        amountCents,
        eligibleAmountCents: 0,
        quarantinedAmountCents: amountCents,
        quarantineReason: "MANUALLY_EXCLUDED",
        quarantineLabel: QUARANTINE_LABELS.MANUALLY_EXCLUDED,
      };
    }

    if (line.category === "vat" && (vatRecoverable || !callRules.vatEligible)) {
      const reason: QuarantineReason = vatRecoverable
        ? "VAT_INELIGIBLE_RECOVERABLE"
        : "VAT_EXCLUDED_BY_CALL";
      return {
        ...line,
        amountCents,
        eligibleAmountCents: 0,
        quarantinedAmountCents: amountCents,
        quarantineReason: reason,
        quarantineLabel: QUARANTINE_LABELS[reason],
      };
    }

    if (line.category === "second_hand" && !callRules.secondHandEligible) {
      return {
        ...line,
        amountCents,
        eligibleAmountCents: 0,
        quarantinedAmountCents: amountCents,
        quarantineReason: "SECOND_HAND_EXCLUDED",
        quarantineLabel: QUARANTINE_LABELS.SECOND_HAND_EXCLUDED,
      };
    }

    return {
      ...line,
      amountCents,
      eligibleAmountCents: amountCents,
      quarantinedAmountCents: 0,
      quarantineReason: "NONE",
      quarantineLabel: QUARANTINE_LABELS.NONE,
    };
  });

  // Pre-cap eligible pool acts as deterministic reference base for category caps
  const preCapEligibleBaseCents = solvedLines.reduce(
    (sum, line) => sum + line.eligibleAmountCents,
    0
  );

  applyCategoryCap({
    lines: solvedLines,
    category: "overhead",
    maxPct: callRules.maxOverheadPct,
    referenceBaseCents: preCapEligibleBaseCents,
    reason: "OVERHEAD_CAP_EXCEEDED",
  });

  applyCategoryCap({
    lines: solvedLines,
    category: "payroll",
    maxPct: callRules.maxPayrollPct,
    referenceBaseCents: preCapEligibleBaseCents,
    reason: "PAYROLL_CAP_EXCEEDED",
  });

  applyCategoryCap({
    lines: solvedLines,
    category: "consultancy",
    maxPct: callRules.maxConsultancyPct,
    referenceBaseCents: preCapEligibleBaseCents,
    reason: "CONSULTANCY_CAP_EXCEEDED",
  });

  const proposedGrandTotalCents = solvedLines.reduce(
    (sum, line) => sum + line.amountCents,
    0
  );
  const eligibleTotalCents = solvedLines.reduce(
    (sum, line) => sum + line.eligibleAmountCents,
    0
  );
  const quarantinedTotalCents = solvedLines.reduce(
    (sum, line) => sum + line.quarantinedAmountCents,
    0
  );
  const quarantinedVatCents = solvedLines
    .filter((line) => line.category === "vat")
    .reduce((sum, line) => sum + line.quarantinedAmountCents, 0);
  const quarantinedIneligibleOtherCents = Math.max(
    0,
    quarantinedTotalCents - quarantinedVatCents
  );

  const clampedCofinancePct = Math.min(
    100,
    Math.max(0, callRules.minPrivateCofinancePct)
  );
  const maxGrantIntensityPct = 100 - clampedCofinancePct;
  const theoreticalMaxGrantByIntensityCents = Math.floor(
    (eligibleTotalCents * maxGrantIntensityPct) / 100
  );

  const deMinimisBindingCeilingCents = callRules.deMinimisApplicable
    ? Math.max(0, Math.round(params.remainingDeMinimisHeadroomCents))
    : null;

  const candidateCeilings = [
    theoreticalMaxGrantByIntensityCents,
    Math.max(0, Math.round(callRules.programMaxGrantCents)),
  ];
  if (deMinimisBindingCeilingCents !== null) {
    candidateCeilings.push(deMinimisBindingCeilingCents);
  }

  const maxGrantCents = Math.max(0, Math.min(...candidateCeilings));

  let bindingConstraint: BudgetSolution["bindingConstraint"] = "INTENSITY_RATIO";
  if (eligibleTotalCents === 0) {
    bindingConstraint = "ZERO_ELIGIBLE";
  } else if (
    deMinimisBindingCeilingCents !== null &&
    maxGrantCents === deMinimisBindingCeilingCents &&
    deMinimisBindingCeilingCents < theoreticalMaxGrantByIntensityCents &&
    deMinimisBindingCeilingCents <= callRules.programMaxGrantCents
  ) {
    bindingConstraint = "DE_MINIMIS_CAP";
  } else if (
    maxGrantCents === callRules.programMaxGrantCents &&
    callRules.programMaxGrantCents < theoreticalMaxGrantByIntensityCents
  ) {
    bindingConstraint = "PROGRAM_MAX";
  }

  const grantIntensityEffectivePct =
    eligibleTotalCents > 0
      ? Math.round((maxGrantCents / eligibleTotalCents) * 1000) / 10
      : 0;

  const requiredPrivateCofinanceOnEligibleCents = Math.max(
    0,
    eligibleTotalCents - maxGrantCents
  );
  const totalPrivateCashOutlayCents = Math.max(
    0,
    proposedGrandTotalCents - maxGrantCents
  );

  const belowProgramMinGrant =
    callRules.programMinGrantCents > 0 &&
    maxGrantCents < callRules.programMinGrantCents;

  return {
    lines: solvedLines,
    proposedGrandTotalCents,
    preCapEligibleBaseCents,
    eligibleTotalCents,
    quarantinedTotalCents,
    quarantinedVatCents,
    quarantinedIneligibleOtherCents,
    theoreticalMaxGrantByIntensityCents,
    deMinimisBindingCeilingCents,
    maxGrantCents,
    grantIntensityEffectivePct,
    requiredPrivateCofinanceOnEligibleCents,
    totalPrivateCashOutlayCents,
    bindingConstraint,
    belowProgramMinGrant,
  };
}
