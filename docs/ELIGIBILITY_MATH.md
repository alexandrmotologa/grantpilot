# Eligibility, De Minimis, and Co-Financing Mathematics

All monetary values inside `grantpilot` are computed in integer euro cents (`1 EUR = 100 cents`) to eliminate IEEE-754 floating-point drift.

## 1. SME Linked & Partner Enterprise Aggregation (EU 2003/361/EC)

Given applicant metrics `(H_0, T_0, B_0)` for headcount (AWU), annual turnover (EUR cents), and balance sheet total (EUR cents), and related enterprises `E_i` with ownership percentage `p_i`:

- Autonomous (`p_i < 25%`): weight `w_i = 0`
- Partner (`25% <= p_i <= 50%`): weight `w_i = p_i / 100`
- Linked (`p_i > 50%`): weight `w_i = 1`

Aggregated metrics:
- `H_agg = H_0 + sum(w_i * H_i)`
- `T_agg = T_0 + sum(w_i * T_i)`
- `B_agg = B_0 + sum(w_i * B_i)`

Classification tiers:
- `micro`: `H_agg < 10` and (`T_agg <= 2,000,000 EUR` or `B_agg <= 2,000,000 EUR`)
- `small`: `H_agg < 50` and (`T_agg <= 10,000,000 EUR` or `B_agg <= 10,000,000 EUR`)
- `medium`: `H_agg < 250` and (`T_agg <= 50,000,000 EUR` or `B_agg <= 43,000,000 EUR`)
- `non_sme`: otherwise

## 2. Rolling 3-Year De Minimis Cap (EU Regulation 2023/2831)

Single undertaking ceiling: `CAP_CENTS = 30,000,000` (`EUR 300,000.00`).

An entry `a` counts toward utilization if:
1. `a.status` is `AWARDED` or `COMMITTED` (plus `PENDING` only if `includePending` simulation is enabled).
2. `a.entityScope` belongs to the single undertaking (`applicant`, `linked_parent`, or `linked_subsidiary`). Partner enterprises (`25% to 50%`) do not merge into the De Minimis single undertaking.
3. `a.awardDate` falls within the selected window relative to `referenceDate`:
   - `trailing_3x365`: `referenceDate - 3 calendar years <= awardDate <= referenceDate`
   - `three_fiscal_years`: `year(awardDate) in [year(referenceDate) - 2, year(referenceDate)]`

`remainingHeadroomCents = max(0, CAP_CENTS - usedCents)`

## 3. Budget Quarantine and Co-Financing Split

For each proposed line item `l` with `amountCents >= 0` and category `c`:
1. If `c === "vat"` and (`!call.vatEligible || company.vatRecoverable`), the entire line is quarantined (`VAT_INELIGIBLE`).
2. If `c === "second_hand"` and `!call.secondHandEligible`, the entire line is quarantined (`SECOND_HAND_EXCLUDED`).
3. If the user marks `l.forceIneligible === true`, the line is quarantined (`MANUALLY_EXCLUDED`).
4. For category percentage caps (`overhead` <= `maxOverheadPct`, `payroll` <= `maxPayrollPct`, `consultancy` <= `maxConsultancyPct`) evaluated against the uncapped eligible direct baseline `B_base`:
   - `capCents = floor(B_base * capPct / 100)`
   - Lines in that category keep proportional or sequential eligibility up to `capCents`; any excess `amountCents - allowedCents` is quarantined (`CATEGORY_CAP_EXCEEDED`).
   - One-click trim targets (`trimTargetCents`) solve the fixed-point equilibrium `floor(otherBase * capPct / (100 - capPct))` rounded down to whole euro cents so trimming removes 100% of excess in a single action.

With `eligibleTotalCents = sum(l.eligibleAmountCents)`:
- `theoreticalGrantMaxCents = floor(eligibleTotalCents * (100 - call.minPrivateCofinancePct) / 100)`
- `maxGrantCents = min(call.programMaxGrantCents, remainingHeadroomCents, theoreticalGrantMaxCents)`
- `requiredPrivateCofinanceOnEligibleCents = eligibleTotalCents - maxGrantCents`
- `totalPrivateCashOutlayCents = proposedGrandTotalCents - maxGrantCents`
