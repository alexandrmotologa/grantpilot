<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="grantpilot Royal Stag Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">grantpilot</h1>

<p align="center">
  EU, regional, and ODA startup grant eligibility pre-screener, 3-year De Minimis rolling cap auditor, and budget co-financing planner.
</p>

<p align="center">
  <a href="https://grantpilot-beige.vercel.app">Live Demo</a> &bull;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &bull;
  <a href="docs/ELIGIBILITY_MATH.md">Eligibility Math</a> &bull;
  <a href="docs/supabase_schema.sql">Supabase Schema</a> &bull;
  <a href="LICENSE">MIT License</a>
</p>

---

## Live Workflow Preview

<p align="center">
  <img src="docs/images/grantpilot_demo.gif?raw=true" alt="grantpilot end-to-end live workflow demo" width="900" />
</p>

## Why grantpilot

SMEs, startups, and advisory teams across the EU, Romania, and Moldova spend weeks preparing grant applications only to be disqualified on hard administrative and financial thresholds: cumulative aid exceeding the EUR 300,000 three-year rolling De Minimis cap, recoverable VAT included in eligible CapEx, or linked-enterprise ownership pushing headcount above SME limits.

`grantpilot` automates quantitative grant pre-screening and compliant budget engineering in integer euro cents:

1. **Grant Eligibility Command Center (`/`)**: Pairs the 3-Year Rolling De Minimis Headroom Gauge (EUR 300,000 ceiling under EU Regulation 2023/2831) with the Eligible Budget vs. Quarantined VAT Waterfall Diagram, separating recoverable VAT, capped overhead/payroll lines, eligible baseline, covered grant, and required private cash outlay.
2. **Call Guidelines Parser & SME Gate (`/screener`)**: Ingests `.pdf` (`unpdf`), `.docx` (`mammoth`), or `.txt`/`.md` guidelines up to 4 MB and 25,000 characters, verifies extracted clauses verbatim against the source text, checks primary and secondary NACE/CAEM exclusions, and aggregates linked (`>50%`, 100% weight) and partner (`25% to 50%`, proportionate weight) enterprises under EU Recommendation 2003/361/EC.
3. **Budget Quarantine & Co-Financing Rebalancer (`/budget`)**: Evaluates line items (`equipment`, `cloud_rnd`, `payroll`, `consultancy`, `overhead`, `vat`, `second_hand`), quarantines recoverable VAT and over-cap categories with one-click `Trim to Cap` / `Auto-Trim Excess` convergence, records CFO sign-off with a SHA-256 snapshot hash, and exports an A4 printable Grant Readiness Dossier (`.md` / print) and RFC-4180 `.csv` schedule.
4. **Programs & Aid Ledger (`/programs`)**: Tracks multi-year single-undertaking De Minimis awards across `trailing_3x365` and `three_fiscal_years` windows, exposes full rule editing for grant calls, and exports compliance ledgers to CSV.

## Screenshots

| Command Center (`/`): De Minimis Gauge & Budget Waterfall | Call Screener (`/screener`): Verbatim Clauses & SME Pool |
| :---: | :---: |
| <img src="docs/images/command_center.png?raw=true" alt="grantpilot Command Center" width="460" /> | <img src="docs/images/call_screener.png?raw=true" alt="grantpilot Call Screener" width="460" /> |

| Budget Solver (`/budget`): VAT Quarantine & CFO Sign-Off | Programs & Aid (`/programs`): 3-Year De Minimis Ledger | Mobile Responsive (`375px`) |
| :---: | :---: | :---: |
| <img src="docs/images/budget_rebalancer.png?raw=true" alt="grantpilot Budget Rebalancer" width="320" /> | <img src="docs/images/programs_ledger.png?raw=true" alt="grantpilot Programs and Aid Ledger" width="320" /> | <img src="docs/images/mobile_responsive.png?raw=true" alt="grantpilot Mobile Responsive View" width="180" /> |

## Ecosystem Positioning (`0%` Overlap)

Clear functional boundaries with companion tools:

| Project | Domain Focus | Overlap with `grantpilot` |
|---|---|---|
| [`brief2scope`](https://github.com/alexandrmotologa/brief2scope) | Commercial agency brief to role WBS hours, 35% margin guard, and studio SOWs | 0% |
| [`contracthub`](https://github.com/alexandrmotologa/contracthub) | Commercial contract lifecycle management | 0% |
| [`payrollguard`](https://github.com/alexandrmotologa/payrollguard) | Monthly payroll pre-close variance auditing and IBAN collision checks | 0% |
| [`expensepilot`](https://github.com/alexandrmotologa/expensepilot) | Employee travel, per-diem allowance, and corporate receipt reconciliation | 0% |
| [`reconcileai`](https://github.com/alexandrmotologa/reconcileai) | Three-way accounts payable document matching (PO, receipt, invoice) | 0% |
| [`offerbench`](https://github.com/alexandrmotologa/offerbench) | Compensation band governance and gross-to-net salary offer simulation | 0% |
| [`auditforge`](https://github.com/alexandrmotologa/auditforge) | Append-only cryptographic audit log engine with Blake3 Merkle DAG sealing | 0% |
| **`grantpilot`** | **Public grant call screening, 3-year De Minimis auditing, VAT quarantine, and co-financing planning** | **Target domain** |

## Stack and Security

- **Framework**: Next.js 16 (App Router), React 19, TypeScript 5.8
- **Styling & Icons**: Tailwind CSS v4, Phosphor Icons, Plus Jakarta Sans, Inter, and IBM Plex Mono (`tabular-nums`) via `next/font`
- **Parsing & Validation**: `unpdf` (PDF), `mammoth` (DOCX), `zod` runtime schemas across AI payloads and `/api/workspace`, plus deterministic parser fallback
- **Security**: Magic-byte file validation (4 MB / 25,000 char caps), sliding-window and daily IP rate limiting, spreadsheet CSV formula neutralization, and DNS-verified HTTPS anti-SSRF protection on `/api/webhooks/dispatch`
- **Persistence**: Isolated Supabase Postgres (`grantpilot_*` tables with composite `(workspace_id, id)` primary keys and header-verified RLS) with automatic `localStorage` fallback
- **Testing**: Vitest unit suite (`tests/domain.test.ts`, `tests/security-and-parser.test.ts`)

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure optional server keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_API_KEY`, `GRANTPILOT_SERVER_DB_SECRET`). Without external keys, the deterministic grant-guideline parser and local storage fallback operate out of the box.
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Run tests, typecheck, lint, and production build:
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```

## License

MIT License. See [LICENSE](LICENSE).
