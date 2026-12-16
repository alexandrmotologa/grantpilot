import { z } from "zod";

export const WorkspaceIdSchema = z
  .string()
  .trim()
  .min(4)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

export const RelatedEnterpriseSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(160),
  relationType: z.enum(["autonomous", "partner", "linked"]),
  ownershipPct: z.number().min(0).max(100),
  headcountAwu: z.number().min(0).max(100_000),
  annualTurnoverCents: z.number().int().min(0).max(1_000_000_000_000),
  balanceSheetCents: z.number().int().min(0).max(1_000_000_000_000),
});

export const CompanyProfileSchema = z.object({
  legalName: z.string().trim().min(1).max(180),
  registrationId: z.string().trim().max(80),
  countryCode: z.string().trim().min(2).max(4),
  primaryNace: z.string().trim().max(16),
  secondaryNaces: z.array(z.string().trim().max(16)).max(25),
  headcountAwu: z.number().min(0).max(100_000),
  annualTurnoverCents: z.number().int().min(0).max(1_000_000_000_000),
  balanceSheetCents: z.number().int().min(0).max(1_000_000_000_000),
  vatRegistered: z.boolean(),
  vatRecoverable: z.boolean(),
  operatingYears: z.number().min(0).max(200),
  relatedEnterprises: z.array(RelatedEnterpriseSchema).max(50),
});

export const GrantCallRulesSchema = z.object({
  programMaxGrantCents: z.number().int().min(0).max(50_000_000_000),
  programMinGrantCents: z.number().int().min(0).max(50_000_000_000),
  minPrivateCofinancePct: z.number().min(0).max(100),
  vatEligible: z.boolean(),
  secondHandEligible: z.boolean(),
  maxOverheadPct: z.number().min(0).max(100),
  maxPayrollPct: z.number().min(0).max(100),
  maxConsultancyPct: z.number().min(0).max(100),
  minOperatingYears: z.number().min(0).max(100),
  allowedSmeTiers: z.array(z.enum(["micro", "small", "medium"])).min(1).max(3),
  excludedNacePrefixes: z.array(z.string().trim().max(16)).max(50),
  deMinimisApplicable: z.boolean(),
});

export const ExtractedClauseSchema = z.object({
  id: z.string().min(1).max(80),
  topic: z.enum([
    "de_minimis",
    "sme_status",
    "nace_exclusion",
    "vat_rule",
    "cofinancing",
    "overhead_cap",
    "other",
  ]),
  summary: z.string().max(400),
  verbatimQuote: z.string().max(1500),
  pageHint: z.string().max(60),
  verifiedInSource: z.boolean(),
  severity: z.enum(["info", "warning", "blocker"]),
});

export const GrantCallSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(180),
  authority: z.string().trim().min(1).max(180),
  programCode: z.string().trim().min(1).max(60),
  rawCallText: z.string().max(30_000),
  rules: GrantCallRulesSchema,
  clauses: z.array(ExtractedClauseSchema).max(30),
  analysisSource: z.enum(["llm", "deterministic"]),
  analysisProvider: z.string().max(60),
  createdAt: z.string().max(60),
  updatedAt: z.string().max(60),
});

export const DeMinimisEntrySchema = z.object({
  id: z.string().min(1).max(80),
  programName: z.string().trim().min(1).max(180),
  authority: z.string().trim().max(180),
  entityName: z.string().trim().min(1).max(180),
  entityScope: z.enum(["applicant", "linked_subsidiary", "linked_parent", "partner"]),
  awardDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amountCents: z.number().int().min(0).max(50_000_000_000),
  status: z.enum(["AWARDED", "COMMITTED", "PENDING", "EXPIRED"]),
  referenceNumber: z.string().max(80),
});

export const BudgetLineInputSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().trim().min(1).max(200),
  category: z.enum([
    "equipment",
    "cloud_rnd",
    "payroll",
    "consultancy",
    "overhead",
    "vat",
    "second_hand",
  ]),
  amountCents: z.number().int().min(0).max(50_000_000_000),
  notes: z.string().max(400),
  forceIneligible: z.boolean().optional(),
});

export const CFOSignOffSchema = z.object({
  signedBy: z.string().min(1).max(120),
  role: z.string().min(1).max(120),
  signedAt: z.string().max(60),
  callId: z.string().min(1).max(80),
  callTitle: z.string().max(180),
  maxGrantCents: z.number().int().min(0),
  eligibleTotalCents: z.number().int().min(0),
  quarantinedTotalCents: z.number().int().min(0),
  totalPrivateCashOutlayCents: z.number().int().min(0),
  remainingDeMinimisAfterCents: z.number().int().min(0),
  snapshotHash: z.string().min(4).max(128),
});

export const AuditEventSchema = z.object({
  id: z.string().min(1).max(80),
  actor: z.string().max(120),
  action: z.string().max(80),
  targetId: z.string().max(80),
  summary: z.string().max(500),
  createdAt: z.string().max(60),
});

export const OutboxItemSchema = z.object({
  id: z.string().min(1).max(80),
  channel: z.enum(["webhook", "dossier_export", "cfo_signoff"]),
  recipient: z.string().max(160),
  payload: z.record(z.unknown()),
  status: z.enum(["QUEUED", "DELIVERED", "FAILED"]),
  createdAt: z.string().max(60),
});

export const WorkspaceStateSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  version: z.number().int().min(1),
  activeCallId: z.string().min(1).max(80),
  windowMode: z.enum(["trailing_3x365", "three_fiscal_years"]),
  referenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  includePendingAid: z.boolean(),
  company: CompanyProfileSchema,
  calls: z.array(GrantCallSchema).min(1).max(30),
  aidLedger: z.array(DeMinimisEntrySchema).max(100),
  budgetLines: z.array(BudgetLineInputSchema).max(100),
  cfoSignOff: CFOSignOffSchema.nullable(),
  auditLog: z.array(AuditEventSchema).max(100),
  outbox: z.array(OutboxItemSchema).max(100),
});
