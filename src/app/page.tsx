"use client";

import {
  CheckCircle,
  CurrencyEur,
  FileMagnifyingGlass,
  ShieldCheck,
  UserCheck,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import React from "react";
import { AuditOutbox } from "@/components/shared/AuditOutbox";
import { BudgetWaterfall } from "@/components/shared/BudgetWaterfall";
import { DeMinimisGauge } from "@/components/shared/DeMinimisGauge";
import { formatEurFromCents } from "@/lib/domain/formatters";
import { useWorkspace } from "@/lib/storage/store";

export default function CommandCenterPage() {
  const {
    state,
    activeCall,
    deMinimis,
    budget,
    eligibility,
    selectCall,
  } = useWorkspace();

  const statusConfig = {
    ELIGIBLE: {
      label: "Eligible to Apply",
      classes: "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]",
      Icon: CheckCircle,
    },
    CONDITIONAL: {
      label: "Conditional Pass",
      classes: "bg-[#fffbeb] text-[#92400e] border-[#fcd34d]",
      Icon: WarningCircle,
    },
    DISQUALIFIED: {
      label: "Disqualified",
      classes: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
      Icon: XCircle,
    },
  }[eligibility.overallStatus];

  const VerdictIcon = statusConfig.Icon;

  return (
    <div className="space-y-6">
      {/* Top Command Bar */}
      <section className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0f172a] tracking-tight">
              {state.company.legalName}
            </h1>
            <span
              className={`no-wrap-control inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${statusConfig.classes}`}
            >
              <VerdictIcon size={15} weight="fill" aria-hidden="true" />
              <span>{statusConfig.label}</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#475569] mt-1 font-mono tabular-nums">
            NACE {state.company.primaryNace} · SME Tier:{" "}
            {eligibility.sme.tier.toUpperCase()} ({eligibility.sme.aggregatedHeadcountAwu}{" "}
            AWU) · Active Call: {activeCall.programCode}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="home-call-selector" className="sr-only">
            Select active grant call
          </label>
          <select
            id="home-call-selector"
            value={activeCall.id}
            onChange={(e) => selectCall(e.target.value)}
            className="rounded-md border bg-white px-3 py-2 text-sm text-[#0f172a] max-w-full sm:max-w-xs"
          >
            {state.calls.map((c) => (
              <option key={c.id} value={c.id}>
                {c.programCode}: {c.title}
              </option>
            ))}
          </select>

          <Link
            href="/screener"
            className="no-wrap-control inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#cbd5e1] bg-white text-sm font-medium text-[#0f172a] hover:bg-[#f1f5f9] transition"
          >
            <FileMagnifyingGlass size={16} aria-hidden="true" />
            <span>Screen Call</span>
          </Link>

          <Link
            href="/budget"
            className="no-wrap-control inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1e3a8a] text-sm font-medium text-white hover:bg-[#1e40af] transition"
          >
            <CurrencyEur size={16} aria-hidden="true" />
            <span>Rebalance Budget</span>
          </Link>
        </div>
      </section>

      {/* Centerpiece: 3-Year De Minimis Rolling Gauge + Eligible vs. Quarantined VAT Waterfall */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DeMinimisGauge
          deMinimis={deMinimis}
          maxGrantCents={budget.maxGrantCents}
          deMinimisApplicable={activeCall.rules.deMinimisApplicable}
        />
        <BudgetWaterfall budget={budget} />
      </div>

      {/* Blockers / Warnings Callout if any */}
      {(eligibility.blockers.length > 0 || eligibility.warnings.length > 0) && (
        <section
          aria-label="Compliance alerts"
          className="rounded-lg border border-[#e2e8f0] bg-white p-4 sm:p-5 space-y-2.5"
        >
          <h2 className="font-display font-semibold text-sm text-[#0f172a]">
            Active Eligibility Findings ({eligibility.blockers.length} blockers,{" "}
            {eligibility.warnings.length} conditional flags)
          </h2>
          <ul className="space-y-2">
            {eligibility.blockers.map((msg, i) => (
              <li
                key={`blk_${i}`}
                className="flex items-start gap-2 text-xs sm:text-sm text-[#b91c1c]"
              >
                <XCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
                <span>{msg}</span>
              </li>
            ))}
            {eligibility.warnings.map((msg, i) => (
              <li
                key={`wrn_${i}`}
                className="flex items-start gap-2 text-xs sm:text-sm text-[#92400e]"
              >
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="shrink-0 mt-0.5"
                />
                <span>{msg}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Hard Eligibility Gate Matrix */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-[#0f172a]">
              Eligibility Gate Matrix ({activeCall.programCode})
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              {activeCall.authority} · Program max{" "}
              {formatEurFromCents(activeCall.rules.programMaxGrantCents)} · Min
              co-financing {activeCall.rules.minPrivateCofinancePct}%
            </p>
          </div>
          <span className="no-wrap-control font-mono text-xs text-[#334155] bg-[#f8fafc] border border-[#e2e8f0] px-2.5 py-1 rounded-md">
            {activeCall.clauses.filter((c) => c.verifiedInSource).length}/
            {activeCall.clauses.length} Clauses Verified
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-medium text-[#475569]">
                <th className="py-2.5 px-4">Compliance Gate</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Observed</th>
                <th className="py-2.5 px-4">Threshold</th>
                <th className="py-2.5 px-4">Audit Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {eligibility.checks.map((chk) => (
                <tr key={chk.id} className="align-top">
                  <td className="py-3 px-4 font-medium text-[#0f172a]">
                    {chk.label}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`no-wrap-control inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium ${
                        chk.status === "pass"
                          ? "bg-[#f0fdf4] text-[#166534]"
                          : chk.status === "warn"
                            ? "bg-[#fffbeb] text-[#92400e]"
                            : "bg-[#fef2f2] text-[#b91c1c]"
                      }`}
                    >
                      {chk.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#0f172a] tabular-nums">
                    {chk.observed}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#475569] tabular-nums">
                    {chk.threshold}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#334155]">
                    {chk.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Autopilot vs Human Gate Matrix */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-lg border border-[#e2e8f0] bg-white p-5">
          <div className="flex items-center gap-2 text-[#1e3a8a] font-display font-semibold text-base">
            <ShieldCheck size={18} weight="bold" aria-hidden="true" />
            <h2>Deterministic Autopilot</h2>
          </div>
          <ul className="mt-3 space-y-2 text-xs sm:text-sm text-[#334155]">
            <li>
              Aggregated {eligibility.sme.aggregations.length} partner/linked
              enterprises under EU Recommendation 2003/361/EC.
            </li>
            <li>
              Audited {deMinimis.evaluatedEntries.length} subsidy records across
              the {deMinimis.windowStartDate} to {deMinimis.referenceDate} window.
            </li>
            <li>
              Quarantined {formatEurFromCents(budget.quarantinedVatCents)} in
              recoverable VAT and{" "}
              {formatEurFromCents(budget.quarantinedIneligibleOtherCents)} in
              capped/excluded items.
            </li>
          </ul>
        </div>

        <div className="rounded-lg border border-[#e2e8f0] bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#0f172a] font-display font-semibold text-base">
              <UserCheck size={18} weight="bold" aria-hidden="true" />
              <h2>Founder / CFO Sign-Off Gate</h2>
            </div>
            <p className="mt-2 text-xs sm:text-sm text-[#334155]">
              {state.cfoSignOff
                ? `Approved by ${state.cfoSignOff.signedBy} (${state.cfoSignOff.role}) on ${state.cfoSignOff.signedAt.slice(0, 10)}. Snapshot hash: ${state.cfoSignOff.snapshotHash}.`
                : `Confirm ${formatEurFromCents(budget.totalPrivateCashOutlayCents)} total private cash outlay (including quarantined VAT) before exporting the Readiness Dossier.`}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/budget"
              className="no-wrap-control px-3.5 py-2 rounded-md bg-[#1e3a8a] text-xs font-medium text-white hover:bg-[#1e40af]"
            >
              {state.cfoSignOff ? "View Signed Dossier" : "Review & Sign Off"}
            </Link>
          </div>
        </div>
      </section>

      <AuditOutbox />
    </div>
  );
}
