import { describe, expect, it } from "vitest";
import {
  createSeedAidLedger,
  createSeedBudgetLines,
  createSeedCalls,
  createSeedCompany,
} from "@/lib/data/seed";
import { solveBudgetCoFinancing } from "@/lib/domain/budget-solver";
import {
  DE_MINIMIS_CAP_CENTS,
  evaluateDeMinimis,
  subtractThreeYearsIso,
} from "@/lib/domain/deminimis";
import {
  deriveRelationTypeFromOwnership,
  evaluateCompanyEligibility,
  evaluateSmeStatus,
  matchesExcludedNace,
} from "@/lib/domain/eligibility";
import { verifyVerbatimQuote } from "@/lib/domain/quote-verifier";

describe("SME linked and partner enterprise aggregation (EU 2003/361/EC)", () => {
  it("aggregates 100% of linked (>50%) and proportionate share of partner (25%-50%) enterprises", () => {
    const company = createSeedCompany();
    const sme = evaluateSmeStatus(company);

    // 24 standalone + 9 (100% linked) + 6 (30% of 20 partner) = 39 AWU -> Small (< 50 AWU, <= EUR 10M)
    expect(sme.standaloneHeadcountAwu).toBe(24);
    expect(sme.aggregatedHeadcountAwu).toBe(39);
    expect(sme.aggregatedTurnoverCents).toBe(
      285_000_000 + 64_000_000 + 90_000_000
    );
    expect(sme.tier).toBe("small");
    expect(sme.isSme).toBe(true);
  });

  it("derives EU 2003/361/EC relation weight strictly from ownershipPct", () => {
    expect(deriveRelationTypeFromOwnership(15)).toBe("autonomous");
    expect(deriveRelationTypeFromOwnership(30)).toBe("partner");
    expect(deriveRelationTypeFromOwnership(51)).toBe("linked");

    const company = createSeedCompany();
    company.relatedEnterprises = [
      {
        id: "rel_mismatch",
        name: "Minority Stake Co",
        relationType: "linked", // stale label
        ownershipPct: 20, // < 25% -> autonomous (0%)
        headcountAwu: 400,
        annualTurnoverCents: 9_000_000_000,
        balanceSheetCents: 9_000_000_000,
      },
    ];
    const sme = evaluateSmeStatus(company);
    expect(sme.aggregations[0].relationType).toBe("autonomous");
    expect(sme.aggregations[0].weight).toBe(0);
    expect(sme.aggregatedHeadcountAwu).toBe(24);
  });

  it("classifies company as non_sme when linked parent pushes headcount >= 250", () => {
    const company = createSeedCompany();
    company.relatedEnterprises.push({
      id: "rel_big_parent",
      name: "EuroHoldings AG",
      relationType: "linked",
      ownershipPct: 75,
      headcountAwu: 220,
      annualTurnoverCents: 6_000_000_000,
      balanceSheetCents: 5_000_000_000,
    });
    const sme = evaluateSmeStatus(company);
    expect(sme.aggregatedHeadcountAwu).toBe(259);
    expect(sme.tier).toBe("non_sme");
    expect(sme.isSme).toBe(false);
  });
});

describe("3-Year Rolling De Minimis Auditor (EU Reg 2023/2831)", () => {
  it("computes exact EUR 62,000 remaining headroom in trailing 3-year window", () => {
    const ledger = createSeedAidLedger();
    const res = evaluateDeMinimis({
      entries: ledger,
      referenceDate: "2026-12-16",
      windowMode: "trailing_3x365",
    });

    // 95k + 68k + 75k = 238k active; 50k partner excluded; 42k 2022 expired outside window
    expect(res.capCents).toBe(DE_MINIMIS_CAP_CENTS);
    expect(res.usedCents).toBe(23_800_000);
    expect(res.remainingHeadroomCents).toBe(6_200_000); // EUR 62,000
    expect(res.activeCount).toBe(3);
  });

  it("handles leap-year boundary subtraction safely", () => {
    expect(subtractThreeYearsIso("2028-02-29")).toBe("2025-02-28");
    expect(subtractThreeYearsIso("2026-12-16")).toBe("2023-12-16");
  });

  it("switches to three_fiscal_years mode cleanly", () => {
    const ledger = createSeedAidLedger();
    ledger.push({
      id: "aid_early_2024",
      programName: "Early 2024 Innovation Check",
      authority: "Regional Fund",
      entityName: "Carpathia Cloud Systems S.R.L.",
      entityScope: "applicant",
      awardDate: "2024-01-05",
      amountCents: 1_000_000, // EUR 10,000
      status: "AWARDED",
      referenceNumber: "REG-2024-001",
    });
    const res = evaluateDeMinimis({
      entries: ledger,
      referenceDate: "2026-12-16",
      windowMode: "three_fiscal_years",
    });
    expect(res.windowStartDate).toBe("2024-01-01");
    expect(res.usedCents).toBe(24_800_000);
    expect(res.remainingHeadroomCents).toBe(5_200_000);
  });
});

describe("Budget Eligibility Quarantine & Co-Financing Solver", () => {
  it("quarantines recoverable VAT, second-hand hardware, and excess overhead", () => {
    const calls = createSeedCalls();
    const edisv = calls[0];
    const lines = createSeedBudgetLines();

    const solution = solveBudgetCoFinancing({
      lines,
      callRules: edisv.rules,
      vatRecoverable: true,
      remainingDeMinimisHeadroomCents: 6_200_000, // EUR 62,000
    });

    // Recoverable VAT (26,600) + second-hand (4,000) excluded before category caps.
    // Pre-cap base = 45,000 + 24,000 + 36,000 + 11,000 + 24,000 = 140,000 EUR
    // Max overhead (15% of 140,000) = 21,000 EUR -> 3,000 EUR overhead quarantined!
    // Eligible total = 140,000 - 3,000 = 137,000 EUR
    expect(solution.quarantinedVatCents).toBe(2_660_000);
    expect(solution.quarantinedIneligibleOtherCents).toBe(700_000); // 4,000 + 3,000
    expect(solution.eligibleTotalCents).toBe(13_700_000);
    // 70% of 137,000 = 95,900 EUR, capped by De Minimis headroom = 62,000 EUR!
    expect(solution.maxGrantCents).toBe(6_200_000);
    expect(solution.bindingConstraint).toBe("DE_MINIMIS_CAP");
    // Proposed grand total = 140,000 + 26,600 + 4,000 = 170,600 EUR -> private cash = 170,600 - 62,000 = 108,600 EUR
    expect(solution.proposedGrandTotalCents).toBe(17_060_000);
    expect(solution.totalPrivateCashOutlayCents).toBe(10_860_000);
    const overheadLine = solution.lines.find((l) => l.category === "overhead");
    expect(overheadLine?.capDetail).toContain("Max 15%");
    expect(overheadLine?.trimTargetCents).toBeDefined();

    // Trimming to trimTargetCents eliminates overhead excess in one step
    const trimmedLines = lines.map((l) =>
      l.category === "overhead"
        ? { ...l, amountCents: overheadLine!.trimTargetCents! }
        : l
    );
    const afterTrim = solveBudgetCoFinancing({
      lines: trimmedLines,
      callRules: edisv.rules,
      vatRecoverable: true,
      remainingDeMinimisHeadroomCents: 6_200_000,
    });
    const trimmedOverhead = afterTrim.lines.find((l) => l.category === "overhead");
    expect(trimmedOverhead?.quarantinedAmountCents).toBe(0);
  });

  it("handles zero eligible costs without division by zero", () => {
    const calls = createSeedCalls();
    const solution = solveBudgetCoFinancing({
      lines: [
        {
          id: "only_vat",
          label: "VAT Only",
          category: "vat",
          amountCents: 1_000_000,
          notes: "",
        },
      ],
      callRules: calls[0].rules,
      vatRecoverable: true,
      remainingDeMinimisHeadroomCents: 30_000_000,
    });
    expect(solution.eligibleTotalCents).toBe(0);
    expect(solution.maxGrantCents).toBe(0);
    expect(solution.grantIntensityEffectivePct).toBe(0);
    expect(solution.bindingConstraint).toBe("ZERO_ELIGIBLE");
  });
});

describe("NACE Exclusions, Verbatim Quotes, and Overall Eligibility", () => {
  it("matches hierarchical NACE prefixes cleanly", () => {
    expect(matchesExcludedNace("01.11", ["01", "64"])).toBe("01");
    expect(matchesExcludedNace("64.19", ["64.1", "92"])).toBe("64.1");
    expect(matchesExcludedNace("62.01", ["01", "64", "92"])).toBeNull();
  });

  it("verifies verbatim clause quotes against call text and catches fabrications", () => {
    const call = createSeedCalls()[0];
    expect(
      verifyVerbatimQuote(
        "Total de minimis aid granted to a single undertaking over any rolling three-year period shall not exceed EUR 300,000.",
        call.rawCallText
      )
    ).toBe(true);
    expect(
      verifyVerbatimQuote(
        "Applicants receive 100% grant intensity without any co-financing.",
        call.rawCallText
      )
    ).toBe(false);
  });

  it("flags primary excluded NACE as DISQUALIFIED", () => {
    const company = createSeedCompany();
    company.primaryNace = "01.11";
    const call = createSeedCalls()[0];
    const dm = evaluateDeMinimis({
      entries: createSeedAidLedger(),
      referenceDate: "2026-12-16",
      windowMode: "trailing_3x365",
    });
    const budget = solveBudgetCoFinancing({
      lines: createSeedBudgetLines(),
      callRules: call.rules,
      vatRecoverable: company.vatRecoverable,
      remainingDeMinimisHeadroomCents: dm.remainingHeadroomCents,
    });
    const evalRes = evaluateCompanyEligibility({
      company,
      call,
      deMinimis: dm,
      budget,
    });
    expect(evalRes.overallStatus).toBe("DISQUALIFIED");
    expect(evalRes.blockers.some((b) => b.includes("01.11"))).toBe(true);
  });
});
