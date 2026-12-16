# grantpilot

EU, regional, and ODA startup grant eligibility pre-screener, 3-year De Minimis rolling cap auditor, and budget co-financing planner.

`grantpilot` ingests grant call guidelines (`PDF`, `DOCX`, or `TXT`), verifies extracted rules against verbatim clauses in the source document, evaluates SME status under EU Recommendation 2003/361/EC with linked and partner enterprise ownership aggregation, audits cumulative aid against the EUR 300,000 rolling 3-year De Minimis ceiling under EU Regulation 2023/2831, quarantines recoverable VAT and capped overhead or payroll lines, and computes required private co-financing and total cash outlay for CFO sign-off.

## Ecosystem positioning (0% overlap)

An audit of existing tools in `B:\workgit` confirms zero functional overlap:

| Project | Domain Focus | Overlap with `grantpilot` |
|---|---|---|
| `brief2scope` | Commercial agency brief to WBS hours, 35% margin guard, and studio SOWs | 0% |
| `contracthub` / `redlinepilot` | Commercial contract lifecycle and clause-level contract diffing | 0% |
| `payrollguard` | Monthly payroll pre-close variance auditing and IBAN collision checks | 0% |
| `expensepilot` | Employee travel, per-diem allowance, and corporate receipt reconciliation | 0% |
| `reconcileai` | Three-way accounts payable document matching (PO, receipt, invoice) | 0% |
| `offerbench` | Compensation band governance and gross-to-net salary offer simulation | 0% |
| `auditforge` | Append-only cryptographic audit log engine with Merkle DAG sealing | 0% |
| `grantpilot` | Public grant call eligibility screening, 3-year De Minimis auditing, and co-financing budget engineering | Target domain |

## Core capabilities

1. **Grant Eligibility Command Center (`/`)**: Displays the 3-Year Rolling De Minimis Headroom Gauge (EUR 300,000 ceiling) alongside the Budget Co-Financing Waterfall Diagram separating proposed spend, quarantined VAT, capped overhead/payroll, eligible base, public grant coverage, and required private cash outlay.
2. **Call Guidelines Screener (`/screener`)**: Parses uploaded `PDF` (`unpdf`), `DOCX` (`mammoth`), or `TXT` call guidelines (capped at 4 MB and 25,000 extracted characters), checks verbatim clause citations against the source text, evaluates NACE/CAEM primary and secondary exclusions, and aggregates linked (`>50%`) and partner (`25% to 50%`) enterprise metrics.
3. **Budget Quarantine & Co-Financing Rebalancer (`/budget`)**: Edits line items (`equipment`, `cloud_rnd`, `payroll`, `consultancy`, `overhead`, `vat`, `second_hand`), quarantines recoverable VAT and over-cap cost categories using integer-cent arithmetic, enforces program min/max grant bounds and De Minimis headroom, records CFO budget sign-off, and exports an A4 printable Grant Readiness Dossier (`.txt`, `.md`, print) and RFC-4180 `.csv` schedule.
4. **Program Catalog & De Minimis Ledger (`/programs`)**: Tracks multi-year subsidies across the applicant and linked single-undertaking entities, switches rolling window modes (`trailing_3x365` vs. `three_fiscal_years`), and exports compliance ledgers.

## Architecture and documentation

- [Architecture overview](docs/ARCHITECTURE.md)
- [Eligibility and co-financing math specification](docs/ELIGIBILITY_MATH.md)
- [Isolated Supabase schema and RLS policy](docs/supabase_schema.sql)
- [Master plan](MASTER_PLAN.md)

## Quick start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure optional server keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_API_KEY`, `GRANTPILOT_SERVER_DB_SECRET`). Without external keys, the deterministic grant-guideline parser and local storage fallback operate out of the box.
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Verify tests, types, lint, and production build:
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```

## License

MIT License. See [LICENSE](LICENSE).
