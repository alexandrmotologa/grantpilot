"use client";

import Link from "next/link";
import React from "react";
import { formatEurFromCents } from "@/lib/domain/formatters";
import type { BudgetSolution } from "@/lib/domain/types";

interface WaterfallBar {
  id: string;
  label: string;
  valueCents: number;
  startCents: number;
  endCents: number;
  color: string;
  textColor: string;
  prefix: string;
}

export function BudgetWaterfall({ budget }: { budget: BudgetSolution }) {
  const maxTotal = Math.max(1, budget.proposedGrandTotalCents);
  const afterVat = budget.proposedGrandTotalCents - budget.quarantinedVatCents;
  const eligible = budget.eligibleTotalCents;
  const grant = budget.maxGrantCents;
  const privateCash = budget.totalPrivateCashOutlayCents;

  const bars: WaterfallBar[] = [
    {
      id: "proposed",
      label: "Proposed Total",
      valueCents: budget.proposedGrandTotalCents,
      startCents: 0,
      endCents: budget.proposedGrandTotalCents,
      color: "#1e3a8a",
      textColor: "text-[#0f172a]",
      prefix: "",
    },
    {
      id: "vat",
      label: "Quarantined VAT",
      valueCents: budget.quarantinedVatCents,
      startCents: afterVat,
      endCents: budget.proposedGrandTotalCents,
      color: "#b91c1c",
      textColor: "text-[#b91c1c]",
      prefix: "-",
    },
    {
      id: "caps",
      label: "Capped & Used",
      valueCents: budget.quarantinedIneligibleOtherCents,
      startCents: eligible,
      endCents: afterVat,
      color: "#d97706",
      textColor: "text-[#b45309]",
      prefix: "-",
    },
    {
      id: "eligible",
      label: "Eligible Base",
      valueCents: eligible,
      startCents: 0,
      endCents: eligible,
      color: "#334155",
      textColor: "text-[#0f172a]",
      prefix: "=",
    },
    {
      id: "grant",
      label: "Grant Covered",
      valueCents: grant,
      startCents: 0,
      endCents: grant,
      color: "#166534",
      textColor: "text-[#166534]",
      prefix: "",
    },
    {
      id: "private",
      label: "Private Cash",
      valueCents: privateCash,
      startCents: grant,
      endCents: budget.proposedGrandTotalCents,
      color: "#1e40af",
      textColor: "text-[#1e3a8a]",
      prefix: "+",
    },
  ];

  const constraintLabel: Record<BudgetSolution["bindingConstraint"], string> = {
    DE_MINIMIS_CAP: "Capped by De Minimis Headroom",
    PROGRAM_MAX: "Capped by Program Max Grant",
    INTENSITY_RATIO: "Bound by Co-Financing Intensity",
    ZERO_ELIGIBLE: "No Eligible Lines",
  };

  return (
    <section
      aria-label="Budget Eligibility and Co-Financing Waterfall Diagram"
      className="rounded-lg border border-[#e2e8f0] bg-white p-5 sm:p-6 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-base sm:text-lg text-[#0f172a]">
            Eligible Budget vs. Quarantined VAT Waterfall
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            {constraintLabel[budget.bindingConstraint]}
          </p>
        </div>
        <Link
          href="/budget"
          className="no-wrap-control px-2.5 py-1 rounded-md border border-[#cbd5e1] text-xs font-medium text-[#1e3a8a] hover:bg-[#f8fafc]"
        >
          Edit Budget Lines
        </Link>
      </div>

      <div className="mt-5 space-y-3">
        {bars.map((bar) => {
          const leftPct = Math.max(0, Math.min(100, (bar.startCents / maxTotal) * 100));
          const widthPct =
            bar.valueCents === 0
              ? 0
              : Math.max(1.5, Math.min(100 - leftPct, ((bar.endCents - bar.startCents) / maxTotal) * 100));

          return (
            <div
              key={bar.id}
              className="grid grid-cols-[124px_1fr_104px] sm:grid-cols-[164px_1fr_120px] items-center gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#334155] truncate">
                  {bar.label}
                </div>
                {bar.id === "private" && (
                  <div className="text-[10px] font-mono text-[#475569] tabular-nums">
                    {formatEurFromCents(budget.requiredPrivateCofinanceOnEligibleCents)} +{" "}
                    {formatEurFromCents(budget.quarantinedTotalCents)}
                  </div>
                )}
              </div>

              <div className="relative h-6 rounded bg-[#f8fafc] border border-[#e2e8f0] overflow-hidden">
                {widthPct > 0 && (
                  <div
                    className="absolute top-1 bottom-1 rounded-sm transition-all duration-300"
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      backgroundColor: bar.color,
                    }}
                  />
                )}
              </div>

              <div
                className={`text-right font-mono text-xs sm:text-sm font-semibold tabular-nums ${bar.textColor}`}
              >
                {bar.prefix}
                {formatEurFromCents(bar.valueCents)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 pt-4 border-t border-[#e2e8f0] grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <span className="text-[#475569] block">Eligible Co-Finance</span>
          <span className="font-mono font-semibold text-sm text-[#0f172a] tabular-nums">
            {formatEurFromCents(budget.requiredPrivateCofinanceOnEligibleCents)}
          </span>
        </div>
        <div>
          <span className="text-[#475569] block">Quarantined VAT + Caps</span>
          <span className="font-mono font-semibold text-sm text-[#b91c1c] tabular-nums">
            {formatEurFromCents(budget.quarantinedTotalCents)}
          </span>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <span className="text-[#475569] block">Grant Share of Eligible</span>
          <span className="font-mono font-semibold text-sm text-[#166534] tabular-nums">
            {budget.grantIntensityEffectivePct}%
          </span>
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#475569] tabular-nums">
        <span>
          Reconciliation: {formatEurFromCents(grant)} Grant +{" "}
          {formatEurFromCents(privateCash)} Private ={" "}
          {formatEurFromCents(budget.proposedGrandTotalCents)} Total
        </span>
      </div>
    </section>
  );
}
