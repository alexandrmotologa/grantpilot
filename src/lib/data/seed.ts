import { verifyClausesAgainstSource } from "@/lib/domain/quote-verifier";
import type {
  BudgetLineInput,
  CompanyProfile,
  DeMinimisEntry,
  GrantCall,
  WorkspaceState,
} from "@/lib/domain/types";

const CALL_1_TEXT = `EUROPEAN DIGITAL INNOVATION SME VOUCHER (EDISV-2026)
Managing Authority: European Digital Transformation Directorate
Program Code: EDISV-2026

Article 3. Eligible Beneficiaries and SME Criteria
3.1 Applicants must qualify as a Micro, Small, or Medium-sized Enterprise (SME) under EU Recommendation 2003/361/EC, including full aggregation of linked enterprises (>50% ownership) and proportionate aggregation of partner enterprises (25% to 50% ownership).
3.2 The applicant must have at least 1 full operating fiscal year at the date of application.

Article 4. Excluded Sectors (NACE Rev. 2)
4.1 Grants under this call shall not support primary agricultural production (NACE 01), forestry and logging (NACE 02), gambling and betting activities (NACE 92), or financial and insurance intermediation (NACE 64, 65, 66).

Article 5. De Minimis Ceiling and Grant Intensity
5.1 Aid is granted under Commission Regulation (EU) 2023/2831 on de minimis aid. Total de minimis aid granted to a single undertaking over any rolling three-year period shall not exceed EUR 300,000.
5.2 Maximum grant per project is EUR 150,000 and minimum eligible grant request is EUR 15,000.
5.3 Beneficiaries must provide at least 30% private co-financing of total eligible project costs (maximum grant intensity 70%).

Article 6. Eligible and Ineligible Costs
6.1 Eligible direct costs include new industrial or IT equipment, cloud R&D compute, project engineering payroll (capped at 45% of eligible baseline), and external technical consultancy (capped at 20% of eligible baseline).
6.2 Recoverable Value Added Tax (VAT) is strictly ineligible and must be borne exclusively by the beneficiary.
6.3 Second-hand or refurbished equipment is ineligible under this call.
6.4 Indirect administrative overhead is capped at 15% of the eligible project baseline.`;

const CALL_2_TEXT = `ODA TECH UPGRADE & EXPORT MODERNIZATION GRANT (ODA-TUG-2026)
Managing Authority: Organization for Entrepreneurship Development (ODA)
Program Code: ODA-TUG-2026

Section 2. Target Applicants
2.1 Open exclusively to Micro and Small Enterprises with fewer than 50 employees and turnover under EUR 10,000,000, operating for at least 2 years.
2.2 Excluded CAEM/NACE divisions: retail trade not in stores (47.91), tobacco manufacture (12), real estate brokerage (68.3), and gambling (92).

Section 4. Financial Envelope & Co-Financing
4.1 Maximum non-repayable grant is EUR 100,000, with a minimum grant threshold of EUR 10,000.
4.2 Minimum private co-financing contribution is 25% of eligible costs (75% grant intensity).
4.3 Cumulative de minimis aid per single undertaking may not exceed EUR 300,000 over 3 years.

Section 5. Cost Eligibility Rules
5.1 VAT is ineligible when recoverable and must be funded from private working capital.
5.2 Second-hand equipment is excluded. Indirect overhead is capped at 10%, payroll at 35%, and external consultancy at 25%.`;

const CALL_3_TEXT = `GREEN INNOVATION & DECARBONIZATION R&D CALL (GREEN-RD-2026)
Managing Authority: Regional CleanTech Innovation Fund
Program Code: GREEN-RD-2026

Clause 1. Scope & GBER Exemption
1.1 Supports industrial decarbonization, telemetry hardware, and low-carbon software R&D by Micro, Small, and Medium Enterprises (SMEs) with minimum 1 year of operations.
1.2 This scheme operates under GBER R&D state aid notification and is exempt from the EUR 300,000 De Minimis cap.

Clause 2. Financial Terms
2.1 Grant award ceiling is EUR 250,000 (minimum EUR 25,000) at 60% maximum public funding intensity (40% minimum private co-financing).
2.2 Excluded NACE sectors: coal and lignite mining (05), crude petroleum extraction (06), and fossil power generation (35.11).

Clause 3. Budget Restrictions
3.1 Recoverable VAT is ineligible. Second-hand laboratory equipment is permitted only if certified under 3 years old.
3.2 Project engineering payroll is capped at 55%, external consultancy at 25%, and indirect overhead at 15%.`;

export function createSeedCalls(): GrantCall[] {
  const now = "2026-12-16T09:00:00.000Z";
  return [
    {
      id: "call_edisv_2026",
      title: "EU Digital Innovation SME Voucher",
      authority: "European Digital Transformation Directorate",
      programCode: "EDISV-2026",
      rawCallText: CALL_1_TEXT,
      rules: {
        programMaxGrantCents: 15_000_000, // EUR 150,000
        programMinGrantCents: 1_500_000, // EUR 15,000
        minPrivateCofinancePct: 30,
        vatEligible: false,
        secondHandEligible: false,
        maxOverheadPct: 15,
        maxPayrollPct: 45,
        maxConsultancyPct: 20,
        minOperatingYears: 1,
        allowedSmeTiers: ["micro", "small", "medium"],
        excludedNacePrefixes: ["01", "02", "64", "65", "66", "92"],
        deMinimisApplicable: true,
      },
      clauses: verifyClausesAgainstSource(
        [
          {
            id: "cl_edisv_1",
            topic: "de_minimis",
            summary: "Rolling 3-year EUR 300,000 De Minimis cap per single undertaking (EU 2023/2831)",
            verbatimQuote:
              "Total de minimis aid granted to a single undertaking over any rolling three-year period shall not exceed EUR 300,000.",
            pageHint: "Art. 5.1",
            verifiedInSource: true,
            severity: "warning",
          },
          {
            id: "cl_edisv_2",
            topic: "cofinancing",
            summary: "Minimum 30% private co-financing on eligible project costs",
            verbatimQuote:
              "Beneficiaries must provide at least 30% private co-financing of total eligible project costs (maximum grant intensity 70%).",
            pageHint: "Art. 5.3",
            verifiedInSource: true,
            severity: "info",
          },
          {
            id: "cl_edisv_3",
            topic: "vat_rule",
            summary: "Recoverable VAT is ineligible and quarantined from grant reimbursement",
            verbatimQuote:
              "Recoverable Value Added Tax (VAT) is strictly ineligible and must be borne exclusively by the beneficiary.",
            pageHint: "Art. 6.2",
            verifiedInSource: true,
            severity: "warning",
          },
          {
            id: "cl_edisv_4",
            topic: "nace_exclusion",
            summary: "Excludes primary agriculture, forestry, gambling, and financial intermediation",
            verbatimQuote:
              "Grants under this call shall not support primary agricultural production (NACE 01), forestry and logging (NACE 02), gambling and betting activities (NACE 92), or financial and insurance intermediation (NACE 64, 65, 66).",
            pageHint: "Art. 4.1",
            verifiedInSource: true,
            severity: "blocker",
          },
          {
            id: "cl_edisv_5",
            topic: "overhead_cap",
            summary: "Indirect overhead capped at 15% and project payroll at 45%",
            verbatimQuote:
              "Indirect administrative overhead is capped at 15% of the eligible project baseline.",
            pageHint: "Art. 6.4",
            verifiedInSource: true,
            severity: "info",
          },
        ],
        CALL_1_TEXT
      ),
      analysisSource: "deterministic",
      analysisProvider: "deterministic",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "call_oda_tug_2026",
      title: "ODA Tech Upgrade & Export Grant",
      authority: "Organization for Entrepreneurship Development (ODA)",
      programCode: "ODA-TUG-2026",
      rawCallText: CALL_2_TEXT,
      rules: {
        programMaxGrantCents: 10_000_000, // EUR 100,000
        programMinGrantCents: 1_000_000, // EUR 10,000
        minPrivateCofinancePct: 25,
        vatEligible: false,
        secondHandEligible: false,
        maxOverheadPct: 10,
        maxPayrollPct: 35,
        maxConsultancyPct: 25,
        minOperatingYears: 2,
        allowedSmeTiers: ["micro", "small"],
        excludedNacePrefixes: ["47.91", "12", "68.3", "92"],
        deMinimisApplicable: true,
      },
      clauses: verifyClausesAgainstSource(
        [
          {
            id: "cl_oda_1",
            topic: "sme_status",
            summary: "Restricted to Micro and Small enterprises (<50 headcount, >=2 operating years)",
            verbatimQuote:
              "Open exclusively to Micro and Small Enterprises with fewer than 50 employees and turnover under EUR 10,000,000, operating for at least 2 years.",
            pageHint: "Sec. 2.1",
            verifiedInSource: true,
            severity: "blocker",
          },
          {
            id: "cl_oda_2",
            topic: "cofinancing",
            summary: "25% private co-financing minimum (EUR 100,000 max grant)",
            verbatimQuote:
              "Minimum private co-financing contribution is 25% of eligible costs (75% grant intensity).",
            pageHint: "Sec. 4.2",
            verifiedInSource: true,
            severity: "info",
          },
          {
            id: "cl_oda_3",
            topic: "vat_rule",
            summary: "Recoverable VAT must be paid from private working capital",
            verbatimQuote:
              "VAT is ineligible when recoverable and must be funded from private working capital.",
            pageHint: "Sec. 5.1",
            verifiedInSource: true,
            severity: "warning",
          },
        ],
        CALL_2_TEXT
      ),
      analysisSource: "deterministic",
      analysisProvider: "deterministic",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "call_green_rd_2026",
      title: "Green Innovation & Decarbonization R&D Call",
      authority: "Regional CleanTech Innovation Fund",
      programCode: "GREEN-RD-2026",
      rawCallText: CALL_3_TEXT,
      rules: {
        programMaxGrantCents: 25_000_000, // EUR 250,000
        programMinGrantCents: 2_500_000, // EUR 25,000
        minPrivateCofinancePct: 40,
        vatEligible: false,
        secondHandEligible: true,
        maxOverheadPct: 15,
        maxPayrollPct: 55,
        maxConsultancyPct: 25,
        minOperatingYears: 1,
        allowedSmeTiers: ["micro", "small", "medium"],
        excludedNacePrefixes: ["05", "06", "35.11"],
        deMinimisApplicable: false,
      },
      clauses: verifyClausesAgainstSource(
        [
          {
            id: "cl_green_1",
            topic: "de_minimis",
            summary: "GBER R&D exemption: does not consume EUR 300,000 De Minimis cap",
            verbatimQuote:
              "This scheme operates under GBER R&D state aid notification and is exempt from the EUR 300,000 De Minimis cap.",
            pageHint: "Clause 1.2",
            verifiedInSource: true,
            severity: "info",
          },
          {
            id: "cl_green_2",
            topic: "cofinancing",
            summary: "60% grant intensity cap (40% minimum private co-financing)",
            verbatimQuote:
              "Grant award ceiling is EUR 250,000 (minimum EUR 25,000) at 60% maximum public funding intensity (40% minimum private co-financing).",
            pageHint: "Clause 2.1",
            verifiedInSource: true,
            severity: "info",
          },
        ],
        CALL_3_TEXT
      ),
      analysisSource: "deterministic",
      analysisProvider: "deterministic",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeedCompany(): CompanyProfile {
  return {
    legalName: "Carpathia Cloud Systems S.R.L.",
    registrationId: "RO-J40/8412/2021",
    countryCode: "RO",
    primaryNace: "62.01",
    secondaryNaces: ["63.11", "72.19"],
    headcountAwu: 24,
    annualTurnoverCents: 285_000_000, // EUR 2,850,000
    balanceSheetCents: 190_000_000, // EUR 1,900,000
    vatRegistered: true,
    vatRecoverable: true,
    operatingYears: 5,
    relatedEnterprises: [
      {
        id: "rel_sub_1",
        name: "Carpathia Data Ops S.R.L.",
        relationType: "linked",
        ownershipPct: 100,
        headcountAwu: 9,
        annualTurnoverCents: 64_000_000, // EUR 640,000
        balanceSheetCents: 45_000_000, // EUR 450,000
      },
      {
        id: "rel_partner_1",
        name: "Nordic Sensors AB",
        relationType: "partner",
        ownershipPct: 30,
        headcountAwu: 20,
        annualTurnoverCents: 300_000_000, // EUR 3,000,000 (30% = EUR 900k)
        balanceSheetCents: 200_000_000, // EUR 2,000,000 (30% = EUR 600k)
      },
    ],
  };
}

export function createSeedAidLedger(): DeMinimisEntry[] {
  return [
    {
      id: "aid_2024_oda",
      programName: "ODA SME Digitalization Grant",
      authority: "ODA Moldova / Regional Desk",
      entityName: "Carpathia Cloud Systems S.R.L.",
      entityScope: "applicant",
      awardDate: "2024-06-18",
      amountCents: 9_500_000, // EUR 95,000
      status: "AWARDED",
      referenceNumber: "DM-2024-0419",
    },
    {
      id: "aid_2025_eu_voucher",
      programName: "EU Cloud Security Voucher",
      authority: "DG CNECT / EDIH",
      entityName: "Carpathia Cloud Systems S.R.L.",
      entityScope: "applicant",
      awardDate: "2025-03-11",
      amountCents: 6_800_000, // EUR 68,000
      status: "AWARDED",
      referenceNumber: "EDIH-2025-118",
    },
    {
      id: "aid_2025_linked",
      programName: "Regional Export Modernization Aid",
      authority: "Ministry of Economy",
      entityName: "Carpathia Data Ops S.R.L.",
      entityScope: "linked_subsidiary",
      awardDate: "2025-11-04",
      amountCents: 7_500_000, // EUR 75,000
      status: "COMMITTED",
      referenceNumber: "MIN-2025-882",
    },
    {
      id: "aid_2025_partner",
      programName: "Partner Hardware Co-Grant",
      authority: "Vinnova Nordic Desk",
      entityName: "Nordic Sensors AB",
      entityScope: "partner",
      awardDate: "2025-08-22",
      amountCents: 5_000_000, // EUR 50,000 (excluded from single undertaking)
      status: "AWARDED",
      referenceNumber: "VIN-2025-309",
    },
    {
      id: "aid_2022_expired",
      programName: "Pandemic Resilience Microloan Subsidy",
      authority: "National SME Guarantee Fund",
      entityName: "Carpathia Cloud Systems S.R.L.",
      entityScope: "applicant",
      awardDate: "2022-04-10",
      amountCents: 4_200_000, // EUR 42,000 (outside 3-year window)
      status: "AWARDED",
      referenceNumber: "FNGC-2022-077",
    },
  ];
}

export function createSeedBudgetLines(): BudgetLineInput[] {
  return [
    {
      id: "line_gpu_cluster",
      label: "Edge Inference Server Cluster & Rack Hardware",
      category: "equipment",
      amountCents: 4_500_000, // EUR 45,000
      notes: "New hardware with vendor warranty and CE compliance",
    },
    {
      id: "line_cloud_rnd",
      label: "Sovereign Cloud R&D Sandbox & Telemetry Pipeline",
      category: "cloud_rnd",
      amountCents: 2_400_000, // EUR 24,000
      notes: "Dedicated R&D compute nodes for 12-month pilot",
    },
    {
      id: "line_payroll",
      label: "Senior Applied ML & Compliance Engineers (12 mo)",
      category: "payroll",
      amountCents: 3_600_000, // EUR 36,000
      notes: "Timesheet-tracked engineering staff dedicated to project",
    },
    {
      id: "line_consultancy",
      label: "ISO 27001 & External Grant Audit Advisory",
      category: "consultancy",
      amountCents: 1_100_000, // EUR 11,000
      notes: "Independent external audit and certification",
    },
    {
      id: "line_overhead",
      label: "Indirect Administrative & Facility Overhead",
      category: "overhead",
      amountCents: 2_400_000, // EUR 24,000 (exceeds 15% cap -> partial quarantine!)
      notes: "Shared utilities, office lease, and back-office support",
    },
    {
      id: "line_vat",
      label: "Recoverable Input VAT (19% on CapEx & Advisory)",
      category: "vat",
      amountCents: 2_660_000, // EUR 26,600 (quarantined when VAT recoverable!)
      notes: "Must be financed from corporate working capital",
    },
    {
      id: "line_second_hand",
      label: "Refurbished Lab Oscilloscope Kit",
      category: "second_hand",
      amountCents: 400_000, // EUR 4,000 (quarantined on EDISV/ODA calls)
      notes: "Used diagnostic unit from secondary vendor",
    },
  ];
}

export function createDefaultWorkspaceState(
  workspaceId = "default-workspace"
): WorkspaceState {
  const calls = createSeedCalls();
  return {
    workspaceId,
    version: 1,
    activeCallId: calls[0].id,
    windowMode: "trailing_3x365",
    referenceDate: "2026-12-16",
    includePendingAid: false,
    company: createSeedCompany(),
    calls,
    aidLedger: createSeedAidLedger(),
    budgetLines: createSeedBudgetLines(),
    cfoSignOff: null,
    auditLog: [
      {
        id: "audit_seed_1",
        actor: "Compliance Engine",
        action: "WORKSPACE_INITIALIZED",
        targetId: calls[0].id,
        summary:
          "Initialized Carpathia Cloud Systems S.R.L. against EDISV-2026 with EUR 62,000 remaining 3-year De Minimis headroom.",
        createdAt: "2026-12-16T09:00:00.000Z",
      },
    ],
    outbox: [],
  };
}
