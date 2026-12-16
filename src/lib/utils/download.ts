import { formatEurFromCents } from "@/lib/domain/formatters";
import type {
  BudgetSolution,
  CFOSignOff,
  CompanyProfile,
  DeMinimisEvaluation,
  EligibilityEvaluation,
  GrantCall,
} from "@/lib/domain/types";
import { sanitizeCsvCell } from "./csv";

export function triggerBrowserDownload(
  filename: string,
  content: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function buildBudgetScheduleCsv(solution: BudgetSolution): string {
  const headers = [
    "Line ID",
    "Cost Item",
    "Category",
    "Proposed EUR",
    "Eligible EUR",
    "Quarantined EUR",
    "Status / Rule",
    "Notes",
  ];
  const rows = solution.lines.map((line) => [
    sanitizeCsvCell(line.id),
    sanitizeCsvCell(line.label),
    sanitizeCsvCell(line.category),
    sanitizeCsvCell((line.amountCents / 100).toFixed(2)),
    sanitizeCsvCell((line.eligibleAmountCents / 100).toFixed(2)),
    sanitizeCsvCell((line.quarantinedAmountCents / 100).toFixed(2)),
    sanitizeCsvCell(line.quarantineLabel),
    sanitizeCsvCell(line.notes),
  ]);

  const summaryRows = [
    [
      sanitizeCsvCell("SUMMARY"),
      sanitizeCsvCell("Proposed Project Grand Total"),
      sanitizeCsvCell("-"),
      sanitizeCsvCell((solution.proposedGrandTotalCents / 100).toFixed(2)),
      sanitizeCsvCell((solution.eligibleTotalCents / 100).toFixed(2)),
      sanitizeCsvCell((solution.quarantinedTotalCents / 100).toFixed(2)),
      sanitizeCsvCell(`Max Grant: ${formatEurFromCents(solution.maxGrantCents)}`),
      sanitizeCsvCell(
        `Required Private Cash Outlay: ${formatEurFromCents(solution.totalPrivateCashOutlayCents)}`
      ),
    ],
  ];

  return [headers.map(sanitizeCsvCell).join(","), ...rows.map((r) => r.join(",")), ...summaryRows.map((r) => r.join(","))].join("\r\n");
}

export function buildDeMinimisLedgerCsv(deMinimis: DeMinimisEvaluation): string {
  const headers = [
    "Entry ID",
    "Program Name",
    "Managing Authority",
    "Beneficiary Entity",
    "Entity Scope",
    "Award Date",
    "Amount EUR",
    "Status",
    "Counted in 3-Yr Cap",
    "Audit Note",
    "Reference",
  ];

  const rows = deMinimis.evaluatedEntries.map((entry) => [
    sanitizeCsvCell(entry.id),
    sanitizeCsvCell(entry.programName),
    sanitizeCsvCell(entry.authority),
    sanitizeCsvCell(entry.entityName),
    sanitizeCsvCell(entry.entityScope),
    sanitizeCsvCell(entry.awardDate),
    sanitizeCsvCell((entry.amountCents / 100).toFixed(2)),
    sanitizeCsvCell(entry.status),
    sanitizeCsvCell(entry.includedInCap ? "YES" : "NO"),
    sanitizeCsvCell(entry.reason),
    sanitizeCsvCell(entry.referenceNumber),
  ]);

  return [headers.map(sanitizeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
}

export function buildReadinessDossierMarkdown(params: {
  company: CompanyProfile;
  call: GrantCall;
  deMinimis: DeMinimisEvaluation;
  budget: BudgetSolution;
  eligibility: EligibilityEvaluation;
  signOff: CFOSignOff | null;
}): string {
  const { company, call, deMinimis, budget, eligibility, signOff } = params;

  const lines: string[] = [
    `# Grant Application Readiness Dossier: ${call.programCode}`,
    ``,
    `- Program: ${call.title} (${call.authority})`,
    `- Applicant: ${company.legalName} (${company.registrationId})`,
    `- Primary NACE / CAEM: ${company.primaryNace} (Secondary: ${company.secondaryNaces.join(", ") || "None"})`,
    `- Aggregated SME Classification: ${eligibility.sme.tier.toUpperCase()} (${eligibility.sme.aggregatedHeadcountAwu} AWU, ${formatEurFromCents(eligibility.sme.aggregatedTurnoverCents)} turnover)`,
    `- Overall Eligibility Verdict: ${eligibility.overallStatus}`,
    ``,
    `## 1. Rolling 3-Year De Minimis Audit (EU Reg 2023/2831)`,
    `- Window Mode: ${deMinimis.windowMode} (${deMinimis.windowStartDate} to ${deMinimis.referenceDate})`,
    `- Regulatory Cap: ${formatEurFromCents(deMinimis.capCents)}`,
    `- Utilized Aid (${deMinimis.activeCount} active awards): ${formatEurFromCents(deMinimis.usedCents)} (${deMinimis.utilizationPct}%)`,
    `- Remaining Headroom: ${formatEurFromCents(deMinimis.remainingHeadroomCents)}`,
    ``,
    `## 2. Budget Quarantine & Co-Financing Split`,
    `- Proposed Project Grand Total: ${formatEurFromCents(budget.proposedGrandTotalCents)}`,
    `- Quarantined Recoverable VAT: ${formatEurFromCents(budget.quarantinedVatCents)}`,
    `- Quarantined Capped/Excluded Costs: ${formatEurFromCents(budget.quarantinedIneligibleOtherCents)}`,
    `- Eligible Cost Baseline: ${formatEurFromCents(budget.eligibleTotalCents)}`,
    `- Achievable Public Grant (${budget.bindingConstraint}): ${formatEurFromCents(budget.maxGrantCents)}`,
    `- Required Private Co-Financing on Eligible Base: ${formatEurFromCents(budget.requiredPrivateCofinanceOnEligibleCents)}`,
    `- Total Private Cash Outlay (Co-Finance + Quarantined VAT/Caps): ${formatEurFromCents(budget.totalPrivateCashOutlayCents)}`,
    ``,
    `## 3. Hard Eligibility Gate Results`,
    ...eligibility.checks.map(
      (c) => `- [${c.status.toUpperCase()}] ${c.label}: ${c.observed} (Threshold: ${c.threshold}) - ${c.detail}`
    ),
    ``,
    `## 4. Verbatim Call Evidence Clauses`,
    ...call.clauses.map(
      (cl) =>
        `- [${cl.verifiedInSource ? "VERIFIED" : "UNVERIFIED"}] (${cl.pageHint}) ${cl.summary}: "${cl.verbatimQuote}"`
    ),
    ``,
    `## 5. CFO / Founder Sign-Off`,
    signOff
      ? `- Signed by ${signOff.signedBy} (${signOff.role}) on ${signOff.signedAt} | Snapshot Hash: ${signOff.snapshotHash}`
      : `- Pending Founder / CFO sign-off.`,
  ];

  return lines.join("\n");
}
