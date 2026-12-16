# `grantpilot`: Architecture, Engineering and Vercel Deployment Master Plan

> EU, regional, and ODA startup grant eligibility pre-screener, 3-year De Minimis rolling cap auditor, and budget co-financing planner.
> Target positioning: Applied AI Engineer, Public-Funding Automation Architect, Full-Stack Product Engineer.
> Ecosystem synergy: Automates quantitative grant eligibility, SME headcount and turnover thresholds, EU De Minimis rolling ceilings, and budget co-financing compliance with zero functional overlap against agency scoping, contract, payroll, or expense tools.

## 1. Executive Summary and Strategic Positioning

### 1.1 Real-World Business Problem
SMEs, startups, and advisory firms across the EU, Romania, and Moldova spend weeks drafting grant applications (ODA programs, Digital Europe, Horizon SME calls, regional innovation vouchers) only to be disqualified on hard administrative and financial rules:
1. **De Minimis 3-year rolling ceiling breaches:** Under EU Commission Regulation 2023/2831, cumulative `de minimis` aid received across a rolling 3-year window cannot exceed **EUR 300,000** per single undertaking (linked enterprise ownership rules included).
2. **Ineligible cost items and VAT traps:** Applicants mistakenly include recoverable VAT, second-hand equipment, or >15% indirect overhead inside grant budgets, breaking co-financing ratios.
3. **NACE/CAEM sector exclusions and SME status failures:** Exceeding SME headcount/turnover caps (including linked and partner entities) or applying under an excluded NACE/CAEM activity invalidates a proposal before technical scoring begins.

### 1.2 Ecosystem Audit Across `B:\workgit` (0% Overlap)
An audit of the existing repositories in `B:\workgit` confirms zero functional overlap across commercial scoping, contract review, payroll, expenses, and governance tools:
- `brief2scope`: Commercial agency scoping cockpit turning client briefs into role-based WBS hours, 35% gross margin guards, studio capacity checks, and SOWs.
- `contracthub` and `redlinepilot`: Commercial contract lifecycle management and clause-level contract diffing.
- `payrollguard`: Monthly payroll pre-close variance auditor, IBAN collision detector, and disbursement gate.
- `expensepilot`: Employee travel, per-diem allowance, and corporate receipt compliance with multi-currency FX conversion.
- `reconcileai`: Three-way accounts payable document matching (PO, receipt, invoice) for enterprise AP teams.
- `offerbench`: Compensation band governance, pay compression detection, and gross-to-net salary offer simulation.
- `auditforge`: Append-only cryptographic audit log engine (Blake3 Merkle DAG, RFC 8785, Ed25519).
- `grantpilot` (this project): Automates **public grant eligibility triage and compliant budget engineering**. It ingests Grant Call Guidelines (`PDF/DOCX/TXT`), extracts mandatory eligibility rules with exact verbatim clause citations, evaluates SME status under EU Recommendation 2003/361/EC + 3-year rolling `De Minimis` EUR 300,000 headroom under EU Regulation 2023/2831 + excluded NACE/CAEM codes deterministically, quarantines recoverable VAT and capped overhead/payroll lines, solves minimum private co-financing and total cash outlay, and outputs a submission-ready Compliance Dossier for Founder/CFO sign-off.

### 1.3 Portfolio and GitHub Positioning
- GitHub metadata coupling (12 topics across 4 dimensions):
  - Primary Domain: `grant-eligibility`, `sme-funding`, `compliance-engine`, `finops`
  - Protocols / Formats: `pdf-parsing`, `json-schema`, `csv-export`
  - Engineering Patterns: `evidence-grounded-ai`, `deterministic-rule-engine`, `human-in-the-loop`
  - Stack / Category: `nextjs`, `typescript`, `supabase`
- Core user flow: Upload a Grant Call PDF/DOCX/TXT alongside a company's financial profile and prior subsidies (`De Minimis` ledger). `grantpilot` cites verbatim exclusion clauses from the call text, computes exact remaining `De Minimis` capacity under the `EUR 300,000` 3-year rolling cap, quarantines ineligible VAT and capped budget lines, rebalances minimum private co-financing, and produces a CFO-signed Application Readiness Pack.

## 2. System Architecture

```
+-----------------------------------------------------------------------+
|       Grant Intake (Call Guidelines PDF/DOCX/TXT + Company Profile)   |
|   CAEM/NACE, Headcount, Turnover, Linked Entities, Prior Aid Log      |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|     Dual AI Call Extractor & Deterministic Grant Compliance Engine    |
|                                                                       |
|  +-----------------------------+     +-----------------------------+  |
|  | Call Guidelines Parser      |---->| Hard Eligibility Gates      |  |
|  | - unpdf / mammoth (<=25k ch)|     | - SME definition + linked % |  |
|  | - Gemini/OpenAI/Anthropic   |     | - Excluded NACE/CAEM check  |  |
|  |   + deterministic matcher   |     | - 3-Yr De Minimis <= 300k   |  |
|  | - Verbatim clause verifier  |     +-----------------------------+  |
|  +-----------------------------+                   |                  |
|                                                    v                  |
|  +-----------------------------------------------------------------+  |
|  |         Budget Rebalancer & Co-Financing Split Solver           |  |
|  |  - Separates Eligible CapEx vs Ineligible VAT / Overhead        |  |
|  |  - Enforces Grant Max EUR, De Minimis Cap & Co-Financing %      |  |
|  +-----------------------------------------------------------------+  |
+-------------------------------------|---------------------------------+
                                      |
             +------------------------+------------------------+
             v                                                 v
+-------------------------------+         +-----------------------------+
|  Supabase Postgres + Outbox   |         |  Founder / CFO Sign-Off     |
|  - testeazycode org (isolated |         |  - Accept Rebalanced Budget |
|    grantpilot_* tables + RLS) |         |  - A4 Readiness Dossier     |
|  - Rate Limits & Audit Log    |         |  - Budget Schedule CSV      |
+-------------------------------+         +-----------------------------+
```

## 3. Mathematical, Algorithmic and Domain Rules

### 3.1 SME Status & Linked-Enterprise Aggregation
Follows EU Recommendation 2003/361/EC:
- Autonomous company headcount `< 250` AND (`annualTurnover <= 50M EUR` OR `balanceSheetTotal <= 43M EUR`) qualifies as SME (`Micro < 10 / 2M`, `Small < 50 / 10M`, `Medium < 250 / 50M turnover or 43M balance sheet`).
- If `linkedOwnershipPct > 50%`, aggregates `100%` of the linked parent or subsidiary headcount, turnover, and balance sheet.
- If `25% <= partnerOwnershipPct <= 50%`, aggregates proportionate (`ownershipPct / 100`) headcount, turnover, and balance sheet.
- Holdings under `25%` are autonomous and add `0%` aggregation.
- Calls can restrict eligible SME tiers (e.g., Micro and Small only).

### 3.2 Rolling 3-Year De Minimis Cap (EUR 300,000)
Using integer cents (`EUR * 100`), sums all awarded or committed `de_minimis` grants whose approval date falls within the rolling 3-year window across the applicant and its linked (`> 50%`) single-undertaking entities:
$$\text{RemainingHeadroom} = \max\left(0,\; 300{,}000\text{ EUR} - \sum_{\text{aid} \in \text{Rolling3Yr}} \text{AmountEUR}\right)$$
- Supports two regulatory window modes:
  1. `trailing_3x365`: exact 3-calendar-year trailing window (`[referenceDate - 3 years, referenceDate]`, leap-year safe).
  2. `three_fiscal_years`: current reference fiscal year and the 2 preceding fiscal years (`[refYear - 2, refYear]`).
- Per EU Regulation 2023/2831 Art. 2(2), linked entities (`> 50%` control) form a single undertaking and share the `EUR 300,000` cap, whereas partner entities (`25% to 50%`) aggregate for SME sizing only and do not merge into the `de minimis` single-undertaking pool.
- If `requestedGrantEur > RemainingHeadroom`, the evaluator flags **`DE_MINIMIS_CAP_EXCEEDED`** and passes `RemainingHeadroom` as the binding ceiling (`maxCapAllowedEur`) into the budget solver.

### 3.3 Budget Eligibility & Co-Financing Solver
All calculations run in integer cents to prevent floating-point rounding drift. For proposed project line items $L = \{l_1, \dots, l_m\}$:
- Quarantines `VAT` lines automatically when `vatRecoverable === true` or the call marks VAT ineligible (`VAT_INELIGIBLE_RECOVERABLE` / `VAT_EXCLUDED_BY_CALL`).
- Quarantines `second_hand` lines when `secondHandEligible === false`.
- Caps `overhead`, `payroll`, and `consultancy` categories at call ceiling percentages relative to total proposed/eligible direct baseline, splitting compliant amounts into `eligibleAmountCents` and excess amounts into `quarantinedAmountCents`.
- Computes:
  $$\text{EligibleTotal} = \sum_{l \in L} l_{\text{eligible}}, \quad \text{MaxGrantByIntensity} = \left\lfloor \text{EligibleTotal} \cdot (1 - r_{\text{cofinanceMin}}) \right\rfloor$$
  $$\text{MaxGrant} = \min\left(\text{ProgramMaxEUR},\; \text{RemainingHeadroom},\; \text{MaxGrantByIntensity}\right)$$
  $$\text{RequiredPrivateCoFinanceOnEligible} = \text{EligibleTotal} - \text{MaxGrant}$$
  $$\text{TotalPrivateCashOutlay} = \text{ProjectGrandTotal} - \text{MaxGrant}$$
  Ensures Founder/CFO sees both the contractual eligible co-financing share and the true total cash outlay including quarantined VAT and capped items.

### 3.4 Security and Validation Guardrails
- Grant Call PDF/DOCX/TXT uploads capped at `4 MB` (`4,194,304` bytes) and `25,000` extracted characters, with magic-byte validation (`%PDF-`, `PK` ZIP signature for DOCX, valid UTF-8 for TXT/MD).
- Verbatim clause substring verification (`quote-verifier.ts`): normalizes whitespace and punctuation to verify every extracted eligibility rule quote actually exists inside the source call text.
- Per-IP rate limiting via Supabase (`grantpilot_rate_limits` with in-memory fallback when DB is unconfigured): 5 AI call extractions per 2 minutes, 25/day per hashed IP, 120/day global cap, falling back cleanly to the deterministic call parser instead of blocking the user.
- Anti-SSRF guard on outbound webhook notifications (`#grant-submissions`): strict `https://` scheme check, DNS resolution validation, and private/loopback/link-local/CGNAT IP rejection.

### 3.5 Domain Edge Cases Handled
1. **NACE/CAEM Hierarchical Prefix Matching:** Excluding `01` blocks `01.11` and `01.21`; excluding `64.1` blocks `64.19`. If the primary NACE code matches an excluded prefix, a hard `EXCLUDED_NACE_PRIMARY` blocker fires. If only a secondary NACE code matches an excluded prefix, a `RING_FENCE_SECONDARY_NACE` conditional gate warns that project accounting must ring-fence the excluded activity.
2. **Minimum Program Grant Floor:** When De Minimis headroom or eligible costs reduce `MaxGrant` below `programMinGrantEur`, the solver raises `BELOW_PROGRAM_MIN_GRANT` so applicants do not submit a sub-minimum request.
3. **Zero Eligible Costs / 100% Quarantined Budget:** Gracefully returns `0 EUR` max grant, `0%` grant share, and prevents division-by-zero across all ratios and charts.
4. **Pending vs. Awarded Subsidies:** Ledger entries marked `EXPIRED` or outside the 3-year window are excluded from active cumulative aid while staying visible in the historical ledger for auditability; `PENDING` entries can be optionally simulated via a stress-test toggle.
5. **Leap-Year Rolling Window Boundaries:** Date subtraction from `2028-02-29` back 3 years clamps cleanly to `2025-02-28` without invalid `Date` overflow.

## 4. Core Workflows, Human Gates and UI Routes

1. `/` (**Grant Eligibility Command Center**):
   - Centerpiece **3-Year Rolling De Minimis Headroom Gauge (`EUR 300,000` Cap)** paired side-by-side with the **Budget Co-Financing Waterfall Diagram** (Proposed Project Total -> Quarantined VAT -> Quarantined Capped/Ineligible Items -> Eligible Base -> Public Grant Covered vs. Required Private Cash Outlay).
   - Live KPI cards, Autopilot vs. Human Matrix, and Audit Trail & Outbox.
2. `/screener` (**Call Guidelines Parser & Company Eligibility Gate**):
   - Upload Grant Call PDF/DOCX/TXT, paste call text, or select realistic preset calls (`EU Digital SME Voucher`, `ODA Tech Upgrade Grant`, `Green Innovation R&D Call`).
   - Edit company profile (primary/secondary NACE, headcount, turnover, balance sheet, VAT recoverability), toggle/add linked and partner enterprises (`>50%` vs `25% to 50%`), inspect verbatim cited clauses verified against the call text, and resolve compliance blockers.
3. `/budget` (**Cost Eligibility Quarantine & Co-Financing Rebalancer**):
   - Edit line items (`Machinery`, `Cloud R&D`, `Payroll`, `Recoverable VAT`, `Consultancy`, `Indirect Overhead`, `Second-Hand Equipment`), watch ineligible or excess lines quarantine in real time, inspect the stacked Grant vs. Private Co-Finance + VAT Cash Flow breakdown, and trigger **CFO Budget Sign-Off**.
   - Export A4 Printable Grant Readiness Dossier (`.txt` / `.md` / Print A4) and RFC-4180 line-item `.csv`.
4. `/programs` (**Program Catalog, De Minimis Ledger & Compliance Export**):
   - Manage saved calls, track multi-year company and single-undertaking subsidy ledger entries, switch 3-year rolling window modes (`Trailing 3x365 Days` vs. `3 Fiscal Years`), and export RFC-4180 compliance reports.

## 5. UX, Visual Design Identity, Accessibility and Persistence

### 5.1 Visual Identity & Layout Architecture
- **Design Genre & Palette:** Civic Institutional & Co-Financing Planner on clean Porcelain White (`#FFFFFF`) with European Royal Navy (`#1E3A8A`), Institutional Gold (`#D97706`), Clean Moss (`#166534`), Alert Crimson (`#B91C1C`), and `#E2E8F0` hairline dividers.
- **Typography Pairing:** `Plus Jakarta Sans` institutional headers paired with `Inter` form controls and `IBM Plex Mono` (`tabular-nums`) for `EUR 300,000` De Minimis ceilings, VAT splits, and SME ratios.
- **Distinct Home (`/`) Architecture:** Top centerpiece pairing the **3-Year Rolling De Minimis Headroom Gauge** and **Budget Co-Financing Waterfall Diagram** separating Eligible CapEx from Quarantined VAT/Overhead before the active compliance matrix and program catalog.

### 5.2 Accessibility, UI Standards & Persistence
- **Product UI:** English-only FinTech/Advisory UI (`EN`), `tabular-nums` across EUR ceilings, co-financing percentages, and headcount totals, `white-space: nowrap; flex-shrink: 0` on all buttons, tabs, pills, and eligibility badges.
- **Responsive & WCAG 2.1 AA:** Verified across `320px`, `375px`, `768px`, `1024px`, `1440px`, and `1920px` with zero horizontal overflow; Escape/backdrop close on modals; full keyboard focus indicators (`>= 3:1` control borders, `>= 4.5:1` text contrast).
- **Supabase Persistence:** Isolated `grantpilot_*` tables inside `testeazycode` (`testeazycode-apps` / `sudzuehzbxdtnhyhgrxn`) with RLS server-secret gate + per-session workspace scoping and `localStorage` fallback.
- **Portfolio Integration:** Register as `In Development` in `mtlg-site` and `mtlglabs-space` at inception; media assets (logo, screenshots, demo GIF) and `LIVE` portfolio update are handled in the final media stage.

## 6. Directory Structure

```text
B:\workgit\grantpilot\
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Grant Eligibility Command Center
│   │   ├── screener/page.tsx                # Call PDF Parser, SME & De Minimis Auditor
│   │   ├── budget/page.tsx                  # Cost Eligibility & Co-Financing Rebalancer
│   │   ├── programs/page.tsx                # Subsidy Ledger, Rules & CSV Exports
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── workspace/route.ts
│   │       ├── webhooks/dispatch/route.ts
│   │       └── ai/
│   │           └── parse-call/route.ts      # Grant PDF/DOCX/TXT eligibility extractor
│   ├── components/
│   │   ├── layout/                          # AppShell, SettingsModal
│   │   └── shared/                          # DeMinimisGauge, BudgetWaterfall, ActionLoader, AuditOutbox
│   └── lib/
│       ├── ai/                              # client.ts, fallback.ts, rate-limit.ts, request-config.ts
│       ├── domain/                          # eligibility.ts, deminimis.ts, budget-solver.ts, quote-verifier.ts, types.ts
│       ├── data/seed.ts                     # Realistic EU/ODA SME calls & multi-year aid history
│       ├── storage/                         # supabase-server.ts, local-store.ts, store.tsx
│       └── utils/                           # download.ts, security.ts, file-parser.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── ELIGIBILITY_MATH.md
│   ├── supabase_schema.sql
│   └── images/
├── tests/                                   # Vitest SME, 3-yr De Minimis, VAT & co-financing tests
├── .env.example
├── LICENSE
├── package.json
├── README.md
└── MASTER_PLAN.md
```
