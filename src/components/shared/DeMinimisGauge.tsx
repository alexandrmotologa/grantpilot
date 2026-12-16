"use client";

import Link from "next/link";
import React from "react";
import { formatEurFromCents } from "@/lib/domain/formatters";
import type { DeMinimisEvaluation } from "@/lib/domain/types";

export function DeMinimisGauge({
  deMinimis,
  maxGrantCents,
  deMinimisApplicable,
}: {
  deMinimis: DeMinimisEvaluation;
  maxGrantCents: number;
  deMinimisApplicable: boolean;
}) {
  const cap = deMinimis.capCents;
  const usedRatio = Math.min(1, deMinimis.usedCents / cap);
  const projectedRatio = deMinimisApplicable
    ? Math.min(1, (deMinimis.usedCents + maxGrantCents) / cap)
    : usedRatio;

  const radius = 84;
  const cx = 112;
  const cy = 104;
  const circumference = Math.PI * radius; // semicircle arc length
  const usedDash = usedRatio * circumference;
  const projectedDash = projectedRatio * circumference;

  const headroomTone =
    deMinimis.remainingHeadroomCents <= 0
      ? "text-[#b91c1c]"
      : deMinimis.remainingHeadroomCents < 10_000_000
        ? "text-[#b45309]"
        : "text-[#166534]";

  return (
    <section
      aria-label="3-Year Rolling De Minimis Headroom Gauge"
      className="rounded-lg border border-[#e2e8f0] bg-white p-5 sm:p-6 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-base sm:text-lg text-[#0f172a]">
            3-Year De Minimis Rolling Cap
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            EU Reg 2023/2831 window: {deMinimis.windowStartDate} to{" "}
            {deMinimis.referenceDate}
          </p>
        </div>
        <span
          className={`no-wrap-control inline-flex items-center px-2.5 py-1 rounded-md text-xs font-mono font-medium border ${
            deMinimisApplicable
              ? "bg-[#fffbeb] text-[#92400e] border-[#fcd34d]"
              : "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]"
          }`}
        >
          {deMinimisApplicable ? "Single Undertaking Cap" : "GBER Exempt"}
        </span>
      </div>

      <div className="mt-4 flex flex-col items-center">
        <svg
          viewBox="0 0 224 134"
          className="w-full max-w-[260px] overflow-visible"
          role="img"
          aria-label={`De Minimis utilization ${deMinimis.utilizationPct}% of EUR 300,000 ceiling`}
        >
          {/* Background track */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="18"
            strokeLinecap="round"
          />

          {/* Projected grant impact arc (Gold) */}
          {deMinimisApplicable && projectedDash > usedDash && (
            <path
              d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
              fill="none"
              stroke="#d97706"
              strokeWidth="18"
              strokeLinecap="round"
              strokeDasharray={`${projectedDash} ${circumference}`}
            />
          )}

          {/* Utilized 3-year rolling aid arc (Royal Navy) */}
          {usedDash > 0 && (
            <path
              d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
              fill="none"
              stroke="#1e3a8a"
              strokeWidth="18"
              strokeLinecap="round"
              strokeDasharray={`${usedDash} ${circumference}`}
            />
          )}

          <text
            x={cx}
            y={cy - 24}
            textAnchor="middle"
            className="fill-[#475569] text-[11px] font-medium"
          >
            Remaining Headroom
          </text>
          <text
            x={cx}
            y={cy - 2}
            textAnchor="middle"
            className={`font-mono text-[20px] font-semibold tabular-nums ${
              deMinimis.remainingHeadroomCents <= 0
                ? "fill-[#b91c1c]"
                : "fill-[#0f172a]"
            }`}
          >
            {formatEurFromCents(deMinimis.remainingHeadroomCents)}
          </text>
          <text
            x={cx - radius}
            y={cy + 24}
            textAnchor="start"
            className="fill-[#475569] font-mono text-[10px]"
          >
            EUR 0
          </text>
          <text
            x={cx + radius}
            y={cy + 24}
            textAnchor="end"
            className="fill-[#475569] font-mono text-[10px]"
          >
            EUR 300k
          </text>
        </svg>
      </div>

      <div className="mt-4 pt-4 border-t border-[#e2e8f0] grid grid-cols-3 gap-2 text-left">
        <div>
          <div className="text-[11px] text-[#475569]">Utilized Aid</div>
          <div className="font-mono text-sm font-semibold tabular-nums text-[#1e3a8a]">
            {formatEurFromCents(deMinimis.usedCents)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#475569]">Active Awards</div>
          <div className="font-mono text-sm font-semibold tabular-nums text-[#0f172a]">
            {deMinimis.activeCount} entries
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#475569]">Ceiling Left</div>
          <div className={`font-mono text-sm font-semibold tabular-nums ${headroomTone}`}>
            {(100 - deMinimis.utilizationPct).toFixed(1)}%
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <span>
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#1e3a8a] mr-1.5 align-middle" />
          Awarded/Committed
        </span>
        {deMinimisApplicable && (
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#d97706] mr-1.5 align-middle" />
            Current Grant Request
          </span>
        )}
        <Link
          href="/programs"
          className="no-wrap-control text-[#1e3a8a] font-medium hover:underline"
        >
          Manage Aid Ledger
        </Link>
      </div>
    </section>
  );
}
