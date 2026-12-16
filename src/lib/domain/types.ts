export type SmeTier = "micro" | "small" | "medium" | "non_sme";

export type RelationType = "autonomous" | "partner" | "linked";

export interface RelatedEnterprise {
  id: string;
  name: string;
  relationType: RelationType;
  ownershipPct: number;
  headcountAwu: number;
  annualTurnoverCents: number;
  balanceSheetCents: number;
}

export interface CompanyProfile {
  legalName: string;
  registrationId: string;
  countryCode: string;
  primaryNace: string;
  secondaryNaces: string[];
  headcountAwu: number;
  annualTurnoverCents: number;
  balanceSheetCents: number;
  vatRegistered: boolean;
  vatRecoverable: boolean;
  operatingYears: number;
  relatedEnterprises: RelatedEnterprise[];
}

export type AidEntityScope =
  | "applicant"
  | "linked_subsidiary"
  | "linked_parent"
  | "partner";

export type AidStatus = "AWARDED" | "COMMITTED" | "PENDING" | "EXPIRED";

export interface DeMinimisEntry {
  id: string;
  programName: string;
  authority: string;
  entityName: string;
  entityScope: AidEntityScope;
  awardDate: string; // YYYY-MM-DD
  amountCents: number;
  status: AidStatus;
  referenceNumber: string;
}

export type DeMinimisWindowMode = "trailing_3x365" | "three_fiscal_years";

export type BudgetCategory =
  | "equipment"
  | "cloud_rnd"
  | "payroll"
  | "consultancy"
  | "overhead"
  | "vat"
  | "second_hand";

export interface BudgetLineInput {
  id: string;
  label: string;
  category: BudgetCategory;
  amountCents: number;
  notes: string;
  forceIneligible?: boolean;
}

export interface GrantCallRules {
  programMaxGrantCents: number;
  programMinGrantCents: number;
  minPrivateCofinancePct: number;
  vatEligible: boolean;
  secondHandEligible: boolean;
  maxOverheadPct: number;
  maxPayrollPct: number;
  maxConsultancyPct: number;
  minOperatingYears: number;
  allowedSmeTiers: Array<Exclude<SmeTier, "non_sme">>;
  excludedNacePrefixes: string[];
  deMinimisApplicable: boolean;
}

export interface ExtractedClause {
  id: string;
  topic:
    | "de_minimis"
    | "sme_status"
    | "nace_exclusion"
    | "vat_rule"
    | "cofinancing"
    | "overhead_cap"
    | "other";
  summary: string;
  verbatimQuote: string;
  pageHint: string;
  verifiedInSource: boolean;
  severity: "info" | "warning" | "blocker";
}

export interface GrantCall {
  id: string;
  title: string;
  authority: string;
  programCode: string;
  rawCallText: string;
  rules: GrantCallRules;
  clauses: ExtractedClause[];
  analysisSource: "llm" | "deterministic";
  analysisProvider: string;
  createdAt: string;
  updatedAt: string;
}

export interface SmeAggregationRow {
  id: string;
  name: string;
  relationType: RelationType;
  ownershipPct: number;
  weight: number;
  addedHeadcountAwu: number;
  addedTurnoverCents: number;
  addedBalanceSheetCents: number;
}

export interface SmeEvaluationResult {
  tier: SmeTier;
  isSme: boolean;
  standaloneHeadcountAwu: number;
  standaloneTurnoverCents: number;
  standaloneBalanceSheetCents: number;
  aggregatedHeadcountAwu: number;
  aggregatedTurnoverCents: number;
  aggregatedBalanceSheetCents: number;
  aggregations: SmeAggregationRow[];
}

export interface DeMinimisEvaluatedEntry extends DeMinimisEntry {
  includedInCap: boolean;
  reason: string;
}

export interface DeMinimisEvaluation {
  capCents: number;
  usedCents: number;
  remainingHeadroomCents: number;
  utilizationPct: number;
  windowMode: DeMinimisWindowMode;
  referenceDate: string;
  windowStartDate: string;
  activeCount: number;
  evaluatedEntries: DeMinimisEvaluatedEntry[];
}

export type QuarantineReason =
  | "NONE"
  | "VAT_INELIGIBLE_RECOVERABLE"
  | "VAT_EXCLUDED_BY_CALL"
  | "SECOND_HAND_EXCLUDED"
  | "MANUALLY_EXCLUDED"
  | "OVERHEAD_CAP_EXCEEDED"
  | "PAYROLL_CAP_EXCEEDED"
  | "CONSULTANCY_CAP_EXCEEDED";

export interface SolvedBudgetLine extends BudgetLineInput {
  eligibleAmountCents: number;
  quarantinedAmountCents: number;
  quarantineReason: QuarantineReason;
  quarantineLabel: string;
  capDetail?: string;
  trimTargetCents?: number;
}

export interface BudgetSolution {
  lines: SolvedBudgetLine[];
  proposedGrandTotalCents: number;
  preCapEligibleBaseCents: number;
  eligibleTotalCents: number;
  quarantinedTotalCents: number;
  quarantinedVatCents: number;
  quarantinedIneligibleOtherCents: number;
  theoreticalMaxGrantByIntensityCents: number;
  deMinimisBindingCeilingCents: number | null;
  maxGrantCents: number;
  grantIntensityEffectivePct: number;
  requiredPrivateCofinanceOnEligibleCents: number;
  totalPrivateCashOutlayCents: number;
  bindingConstraint:
    | "INTENSITY_RATIO"
    | "PROGRAM_MAX"
    | "DE_MINIMIS_CAP"
    | "ZERO_ELIGIBLE";
  belowProgramMinGrant: boolean;
}

export interface EligibilityCheckItem {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  observed: string;
  threshold: string;
  detail: string;
}

export interface EligibilityEvaluation {
  overallStatus: "ELIGIBLE" | "CONDITIONAL" | "DISQUALIFIED";
  sme: SmeEvaluationResult;
  checks: EligibilityCheckItem[];
  blockers: string[];
  warnings: string[];
}

export interface CFOSignOff {
  signedBy: string;
  role: string;
  signedAt: string;
  callId: string;
  callTitle: string;
  maxGrantCents: number;
  eligibleTotalCents: number;
  quarantinedTotalCents: number;
  totalPrivateCashOutlayCents: number;
  remainingDeMinimisAfterCents: number;
  snapshotHash: string;
}

export interface AuditEvent {
  id: string;
  actor: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface OutboxItem {
  id: string;
  channel: "webhook" | "dossier_export" | "cfo_signoff";
  recipient: string;
  payload: Record<string, unknown>;
  status: "QUEUED" | "DELIVERED" | "FAILED";
  createdAt: string;
}

export interface WorkspaceState {
  workspaceId: string;
  version: number;
  activeCallId: string;
  windowMode: DeMinimisWindowMode;
  referenceDate: string;
  includePendingAid: boolean;
  company: CompanyProfile;
  calls: GrantCall[];
  aidLedger: DeMinimisEntry[];
  budgetLines: BudgetLineInput[];
  cfoSignOff: CFOSignOff | null;
  auditLog: AuditEvent[];
  outbox: OutboxItem[];
}
