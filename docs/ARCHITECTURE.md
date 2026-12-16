# grantpilot Architecture

## Runtime layers

1. **Client Workspace & State (`src/lib/storage/store.tsx`)**:
   - Holds the active company financial profile, linked/partner enterprise table, De Minimis subsidy ledger, saved grant calls, active line-item budget, audit log, and outbound webhook outbox.
   - Synchronizes state to `/api/workspace` when Supabase is configured and mirrors changes to `localStorage` (`grantpilot.workspace.v1`) for offline resilience.

2. **Deterministic Compliance Engine (`src/lib/domain/`)**:
   - `eligibility.ts`: Evaluates EU Recommendation 2003/361/EC SME sizing (`micro`, `small`, `medium`, `non_sme`) with proportionate partner (`25% to 50%`) and full linked (`>50%`) aggregation, plus hierarchical NACE/CAEM exclusion matching.
   - `deminimis.ts`: Computes rolling 3-year De Minimis utilization in integer cents under EU Regulation 2023/2831 across single-undertaking (`applicant` and `linked_*`) entries in either `trailing_3x365` or `three_fiscal_years` mode.
   - `budget-solver.ts`: Quarantines ineligible VAT, second-hand hardware, and excess overhead/payroll/consultancy percentages, then solves `maxGrantCents`, `requiredPrivateCofinanceOnEligibleCents`, and `totalPrivateCashOutlayCents`.
   - `quote-verifier.ts`: Verifies extracted call rules against normalized substrings in the uploaded or pasted call document.

3. **AI Extraction & Resilience (`src/lib/ai/`, `src/app/api/ai/parse-call/route.ts`)**:
   - Accepts multipart file uploads (`PDF` via `unpdf`, `DOCX` via `mammoth`, `TXT`/`MD`) up to 4 MB and 25,000 extracted characters, or raw JSON call text.
   - Validates server or BYOK provider keys (`gemini`, `openai`, `anthropic`) via `request-config.ts`, enforces sliding-window and daily rate limits in `rate-limit.ts`, validates LLM output with strict `zod` schemas, verifies verbatim quotes, and falls back transparently to `fallback.ts` if any key is missing, rate-limited, or returns invalid output.

4. **Security & Persistence (`src/lib/utils/security.ts`, `src/lib/storage/supabase-server.ts`)**:
   - Server-only secrets (`GRANTPILOT_SERVER_DB_SECRET`) gate all `grantpilot_*` tables via a `SECURITY DEFINER` SHA-256 header check inside Supabase RLS policies.
   - Outbound webhook notifications (`/api/webhooks/dispatch`) enforce `https://` URLs and reject loopback, private, link-local, and CGNAT IP ranges to prevent SSRF.
