"use client";

import { DownloadSimple, Plus, Trash } from "@phosphor-icons/react";
import React, { useState } from "react";
import { formatEurFromCents, parseEurToCents } from "@/lib/domain/formatters";
import type {
  AidEntityScope,
  AidStatus,
  DeMinimisWindowMode,
} from "@/lib/domain/types";
import { useWorkspace } from "@/lib/storage/store";
import {
  buildDeMinimisLedgerCsv,
  triggerBrowserDownload,
} from "@/lib/utils/download";

export default function ProgramsAndAidPage() {
  const {
    state,
    activeCall,
    deMinimis,
    selectCall,
    deleteCall,
    updateCallRules,
    setWindowMode,
    setReferenceDate,
    toggleIncludePendingAid,
    addAidEntry,
    removeAidEntry,
    showToast,
  } = useWorkspace();

  const [programName, setProgramName] = useState("");
  const [authority, setAuthority] = useState("Regional Development Fund");
  const [entityName, setEntityName] = useState(state.company.legalName);
  const [entityScope, setEntityScope] = useState<AidEntityScope>("applicant");
  const [awardDate, setAwardDate] = useState("2025-09-15");
  const [amountEur, setAmountEur] = useState("25000");
  const [status, setStatus] = useState<AidStatus>("AWARDED");
  const [referenceNumber, setReferenceNumber] = useState("DM-2025-990");

  const handleAddAid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!programName.trim() || !entityName.trim()) {
      showToast("warning", "Program name and beneficiary entity are required.");
      return;
    }
    const cents = parseEurToCents(amountEur);
    if (cents <= 0) {
      showToast("warning", "Enter an aid amount greater than EUR 0.");
      return;
    }
    addAidEntry({
      programName: programName.trim(),
      authority: authority.trim() || "Public Authority",
      entityName: entityName.trim(),
      entityScope,
      awardDate,
      amountCents: cents,
      status,
      referenceNumber: referenceNumber.trim(),
    });
    setProgramName("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0f172a]">
            Grant Programs & 3-Year De Minimis Ledger
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Track single-undertaking De Minimis awards under EU Regulation 2023/2831 and tune call thresholds.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            triggerBrowserDownload(
              "deminimis-3yr-ledger.csv",
              buildDeMinimisLedgerCsv(deMinimis),
              "text/csv;charset=utf-8"
            )
          }
          className="no-wrap-control inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#0f172a] hover:bg-[#f8fafc]"
        >
          <DownloadSimple size={15} aria-hidden="true" />
          <span>Export Ledger CSV</span>
        </button>
      </div>

      {/* Rolling Window & Call Policy Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-lg border border-[#e2e8f0] bg-white p-5 space-y-4">
          <h2 className="font-display font-semibold text-base text-[#0f172a]">
            Rolling Window & Simulation Controls
          </h2>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="dm-window-mode"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                3-Year Window Method
              </label>
              <select
                id="dm-window-mode"
                value={state.windowMode}
                onChange={(e) =>
                  setWindowMode(e.target.value as DeMinimisWindowMode)
                }
                className="w-full rounded-md border px-3 py-2 text-sm bg-white"
              >
                <option value="trailing_3x365">
                  Trailing 3 Calendar Years (EU Reg 2023/2831)
                </option>
                <option value="three_fiscal_years">
                  Current + 2 Preceding Fiscal Years (ODA / Regional)
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="dm-reference-date"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Application Reference Date
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="dm-reference-date"
                  type="date"
                  value={state.referenceDate}
                  onChange={(e) => setReferenceDate(e.target.value)}
                  className="flex-1 rounded-md border px-3 py-2 text-sm font-mono bg-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    setReferenceDate(new Date().toISOString().slice(0, 10))
                  }
                  className="no-wrap-control px-3 py-2 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#1e3a8a] hover:bg-[#f8fafc]"
                >
                  Today
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#0f172a] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={state.includePendingAid}
                onChange={(e) => toggleIncludePendingAid(e.target.checked)}
                className="h-4 w-4 accent-[#1e3a8a]"
              />
              <span>Include PENDING applications in headroom stress-test</span>
            </label>
          </div>

          <div className="pt-3 border-t border-[#e2e8f0] grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
            <div>
              <span className="font-sans text-[#475569] block">Window Start</span>
              <strong className="text-[#0f172a]">{deMinimis.windowStartDate}</strong>
            </div>
            <div>
              <span className="font-sans text-[#475569] block">Remaining Cap</span>
              <strong className="text-[#166534]">
                {formatEurFromCents(deMinimis.remainingHeadroomCents)}
              </strong>
            </div>
          </div>
        </div>

        {/* Saved Grant Calls Catalog */}
        <div className="lg:col-span-7 rounded-lg border border-[#e2e8f0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-base text-[#0f172a]">
              Saved Grant Call Rules ({activeCall.programCode})
            </h2>
            <span className="font-mono text-xs text-[#475569]">
              {state.calls.length} programs loaded
            </span>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            {state.calls.map((c) => {
              const active = c.id === activeCall.id;
              return (
                <div key={c.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => selectCall(c.id)}
                    className={`no-wrap-control px-3 py-1.5 rounded-md text-xs font-medium border transition ${
                      active
                        ? "bg-[#1e3a8a] text-white border-[#1e3a8a]"
                        : "bg-white text-[#334155] border-[#cbd5e1] hover:bg-[#f8fafc]"
                    }`}
                  >
                    {c.programCode}
                  </button>
                  {state.calls.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteCall(c.id)}
                      className="p-1 rounded text-[#475569] hover:text-[#b91c1c] hover:bg-[#fef2f2]"
                      aria-label={`Delete ${c.programCode}`}
                      title={`Remove ${c.programCode}`}
                    >
                      <Trash size={13} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label htmlFor="rule-max-grant" className="block text-xs text-[#475569] mb-1">
                Program Max Grant (EUR)
              </label>
              <input
                id="rule-max-grant"
                type="number"
                min={0}
                value={Math.round(activeCall.rules.programMaxGrantCents / 100)}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    programMaxGrantCents: parseEurToCents(e.target.value),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>

            <div>
              <label htmlFor="rule-min-grant" className="block text-xs text-[#475569] mb-1">
                Program Min Grant (EUR)
              </label>
              <input
                id="rule-min-grant"
                type="number"
                min={0}
                value={Math.round(activeCall.rules.programMinGrantCents / 100)}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    programMinGrantCents: parseEurToCents(e.target.value),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>

            <div>
              <label htmlFor="rule-min-cofin" className="block text-xs text-[#475569] mb-1">
                Min Co-Financing (%)
              </label>
              <input
                id="rule-min-cofin"
                type="number"
                min={0}
                max={95}
                value={activeCall.rules.minPrivateCofinancePct}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    minPrivateCofinancePct: Math.min(
                      95,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>

            <div>
              <label htmlFor="rule-overhead-cap" className="block text-xs text-[#475569] mb-1">
                Max Overhead (%)
              </label>
              <input
                id="rule-overhead-cap"
                type="number"
                min={0}
                max={100}
                value={activeCall.rules.maxOverheadPct}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    maxOverheadPct: Math.min(
                      100,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>

            <div>
              <label htmlFor="rule-payroll-cap" className="block text-xs text-[#475569] mb-1">
                Max Payroll (%)
              </label>
              <input
                id="rule-payroll-cap"
                type="number"
                min={0}
                max={100}
                value={activeCall.rules.maxPayrollPct}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    maxPayrollPct: Math.min(
                      100,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>

            <div>
              <label htmlFor="rule-consultancy-cap" className="block text-xs text-[#475569] mb-1">
                Max Consultancy (%)
              </label>
              <input
                id="rule-consultancy-cap"
                type="number"
                min={0}
                max={100}
                value={activeCall.rules.maxConsultancyPct}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    maxConsultancyPct: Math.min(
                      100,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>

            <div>
              <label htmlFor="rule-min-years" className="block text-xs text-[#475569] mb-1">
                Min Operating Years
              </label>
              <input
                id="rule-min-years"
                type="number"
                min={0}
                max={50}
                value={activeCall.rules.minOperatingYears}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    minOperatingYears: Math.min(
                      50,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="rule-excluded-nace" className="block text-xs text-[#475569] mb-1">
                Excluded NACE Prefixes (comma-separated)
              </label>
              <input
                id="rule-excluded-nace"
                type="text"
                value={activeCall.rules.excludedNacePrefixes.join(", ")}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    excludedNacePrefixes: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#0f172a]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={activeCall.rules.vatEligible}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    vatEligible: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#1e3a8a]"
              />
              <span>VAT Eligible</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={activeCall.rules.secondHandEligible}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    secondHandEligible: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#1e3a8a]"
              />
              <span>Second-Hand Equipment Allowed</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={activeCall.rules.deMinimisApplicable}
                onChange={(e) =>
                  updateCallRules(activeCall.id, {
                    deMinimisApplicable: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#1e3a8a]"
              />
              <span>De Minimis 300k Cap Applies</span>
            </label>
          </div>
        </div>
      </section>

      {/* De Minimis Subsidy Ledger Table */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-semibold text-base text-[#0f172a]">
            Single-Undertaking Aid Ledger
          </h2>
          <span className="font-mono text-xs text-[#1e3a8a] font-semibold tabular-nums">
            Used: {formatEurFromCents(deMinimis.usedCents)} / EUR 300,000
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-medium text-[#475569]">
                <th className="py-2.5 px-4">Program</th>
                <th className="py-2.5 px-4">Beneficiary</th>
                <th className="py-2.5 px-4">Scope</th>
                <th className="py-2.5 px-4">Award Date</th>
                <th className="py-2.5 px-4">Amount EUR</th>
                <th className="py-2.5 px-4">3-Yr Cap Impact</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {deMinimis.evaluatedEntries.map((entry) => (
                <tr key={entry.id} className="align-top">
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#0f172a]">
                      {entry.programName}
                    </div>
                    <div className="text-xs text-[#475569]">
                      {entry.authority} · {entry.referenceNumber}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#0f172a]">
                    {entry.entityName}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#334155]">
                    {entry.entityScope.replace(/_/g, " ")}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#0f172a] tabular-nums">
                    {entry.awardDate}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0f172a] tabular-nums">
                    {formatEurFromCents(entry.amountCents)}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`no-wrap-control inline-flex px-2 py-0.5 rounded text-[11px] font-medium ${
                        entry.includedInCap
                          ? "bg-[#fffbeb] text-[#92400e]"
                          : "bg-[#f1f5f9] text-[#475569]"
                      }`}
                    >
                      {entry.includedInCap ? "Counted" : "Excluded"}
                    </span>
                    <div className="text-[11px] text-[#475569] mt-1">
                      {entry.reason}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => removeAidEntry(entry.id)}
                      className="p-1.5 rounded text-[#b91c1c] hover:bg-[#fef2f2]"
                      aria-label={`Remove ${entry.programName}`}
                    >
                      <Trash size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Aid Entry Form */}
        <form
          onSubmit={handleAddAid}
          className="p-4 border-t border-[#e2e8f0] bg-[#f8fafc] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-3">
            <label htmlFor="aid-program" className="block text-xs font-medium text-[#334155] mb-1">
              Program Name
            </label>
            <input
              id="aid-program"
              type="text"
              value={programName}
              onChange={(e) => setProgramName(e.target.value)}
              placeholder="e.g. Regional SME Digital Grant"
              className="w-full rounded-md border px-2.5 py-1.5 text-xs bg-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="aid-authority" className="block text-xs font-medium text-[#334155] mb-1">
              Authority
            </label>
            <input
              id="aid-authority"
              type="text"
              value={authority}
              onChange={(e) => setAuthority(e.target.value)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="aid-entity" className="block text-xs font-medium text-[#334155] mb-1">
              Beneficiary Entity
            </label>
            <input
              id="aid-entity"
              type="text"
              value={entityName}
              onChange={(e) => setEntityName(e.target.value)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="aid-scope" className="block text-xs font-medium text-[#334155] mb-1">
              Entity Scope
            </label>
            <select
              id="aid-scope"
              value={entityScope}
              onChange={(e) => setEntityScope(e.target.value as AidEntityScope)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="applicant">Applicant</option>
              <option value="linked_subsidiary">Linked Subsidiary (&gt;50%)</option>
              <option value="linked_parent">Linked Parent (&gt;50%)</option>
              <option value="partner">Partner (25%-50%)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="aid-status" className="block text-xs font-medium text-[#334155] mb-1">
              Status
            </label>
            <select
              id="aid-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as AidStatus)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="AWARDED">AWARDED</option>
              <option value="COMMITTED">COMMITTED</option>
              <option value="PENDING">PENDING</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="aid-date" className="block text-xs font-medium text-[#334155] mb-1">
              Award Date
            </label>
            <input
              id="aid-date"
              type="date"
              value={awardDate}
              onChange={(e) => setAwardDate(e.target.value)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="aid-ref" className="block text-xs font-medium text-[#334155] mb-1">
              Reference No.
            </label>
            <input
              id="aid-ref"
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="aid-amount" className="block text-xs font-medium text-[#334155] mb-1">
              EUR Amount
            </label>
            <input
              id="aid-amount"
              type="number"
              min={1}
              value={amountEur}
              onChange={(e) => setAmountEur(e.target.value)}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              className="no-wrap-control w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1e3a8a] text-xs font-medium text-white hover:bg-[#1e40af]"
            >
              <Plus size={14} aria-hidden="true" />
              <span>Log Subsidy</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
