"use client";

import {
  CheckCircle,
  DownloadSimple,
  FileText,
  Plus,
  Printer,
  Trash,
} from "@phosphor-icons/react";
import React, { useState } from "react";
import { ActionLoader } from "@/components/shared/ActionLoader";
import { formatEurFromCents, parseEurToCents } from "@/lib/domain/formatters";
import type { BudgetCategory } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/storage/store";
import {
  buildBudgetScheduleCsv,
  buildReadinessDossierMarkdown,
  triggerBrowserDownload,
} from "@/lib/utils/download";

const CATEGORY_LABELS: Record<BudgetCategory, string> = {
  equipment: "New Equipment / CapEx",
  cloud_rnd: "Cloud & R&D Compute",
  payroll: "Project Payroll",
  consultancy: "External Consultancy",
  overhead: "Indirect Overhead",
  vat: "Value Added Tax (VAT)",
  second_hand: "Used / Second-Hand Equipment",
};

export default function BudgetRebalancerPage() {
  const {
    state,
    activeCall,
    deMinimis,
    budget,
    eligibility,
    addBudgetLine,
    updateBudgetLine,
    removeBudgetLine,
    trimBudgetLineToCap,
    trimAllCappedLines,
    signOffBudget,
    showToast,
  } = useWorkspace();

  const hasCappedLines = budget.lines.some(
    (l) =>
      (l.quarantineReason === "OVERHEAD_CAP_EXCEEDED" ||
        l.quarantineReason === "PAYROLL_CAP_EXCEEDED" ||
        l.quarantineReason === "CONSULTANCY_CAP_EXCEEDED") &&
      l.quarantinedAmountCents > 0
  );

  const [newLabel, setNewLabel] = useState("");
  const [newCategory, setNewCategory] = useState<BudgetCategory>("equipment");
  const [newAmountEur, setNewAmountEur] = useState("15000");
  const [newNotes, setNewNotes] = useState("");

  const [signerName, setSignerName] = useState("Elena Popescu");
  const [signerRole, setSignerRole] = useState("Chief Financial Officer");
  const [signing, setSigning] = useState(false);

  const handleAddLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) {
      showToast("warning", "Enter a cost line description.");
      return;
    }
    const cents = parseEurToCents(newAmountEur);
    if (cents <= 0) {
      showToast("warning", "Enter an amount greater than EUR 0.");
      return;
    }
    addBudgetLine({
      label: newLabel.trim(),
      category: newCategory,
      amountCents: cents,
      notes: newNotes.trim(),
    });
    setNewLabel("");
    setNewNotes("");
  };

  const handleSignOff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigning(true);
    try {
      await signOffBudget(signerName, signerRole);
    } finally {
      setSigning(false);
    }
  };

  const grandTotal = Math.max(1, budget.proposedGrandTotalCents);
  const grantPct = (budget.maxGrantCents / grandTotal) * 100;
  const cofinPct = (budget.requiredPrivateCofinanceOnEligibleCents / grandTotal) * 100;
  const quarantinePct = (budget.quarantinedTotalCents / grandTotal) * 100;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0f172a]">
            Cost Eligibility Quarantine & Co-Financing Rebalancer
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Active Call: {activeCall.programCode} · Min Private Co-Finance:{" "}
            {activeCall.rules.minPrivateCofinancePct}% · Overhead Cap:{" "}
            {activeCall.rules.maxOverheadPct}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasCappedLines && (
            <button
              type="button"
              onClick={trimAllCappedLines}
              className="no-wrap-control inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#fcd34d] bg-[#fffbeb] text-xs font-medium text-[#92400e] hover:bg-[#fef3c7]"
            >
              <span>Auto-Trim Excess</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              triggerBrowserDownload(
                `${activeCall.programCode.toLowerCase()}-budget.csv`,
                buildBudgetScheduleCsv(budget),
                "text/csv;charset=utf-8"
              )
            }
            className="no-wrap-control inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            <DownloadSimple size={15} aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerBrowserDownload(
                `${activeCall.programCode.toLowerCase()}-readiness-dossier.md`,
                buildReadinessDossierMarkdown({
                  company: state.company,
                  call: activeCall,
                  deMinimis,
                  budget,
                  eligibility,
                  signOff: state.cfoSignOff,
                }),
                "text/markdown;charset=utf-8"
              )
            }
            className="no-wrap-control inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            <FileText size={15} aria-hidden="true" />
            <span>Export Dossier</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="no-wrap-control inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#1e3a8a] text-xs font-medium text-white hover:bg-[#1e40af]"
          >
            <Printer size={15} aria-hidden="true" />
            <span>Print A4 Pack</span>
          </button>
        </div>
      </div>

      {/* Stacked Co-Financing & Quarantine Summary Bar */}
      <section className="no-print rounded-lg border border-[#e2e8f0] bg-white p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-[#475569]">Proposed Total</div>
            <div className="font-mono font-bold text-lg text-[#0f172a] tabular-nums">
              {formatEurFromCents(budget.proposedGrandTotalCents)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#475569]">Public Grant Covered</div>
            <div className="font-mono font-bold text-lg text-[#166534] tabular-nums">
              {formatEurFromCents(budget.maxGrantCents)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#475569]">Quarantined VAT + Caps</div>
            <div className="font-mono font-bold text-lg text-[#b91c1c] tabular-nums">
              {formatEurFromCents(budget.quarantinedTotalCents)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#475569]">Total Private Cash Outlay</div>
            <div className="font-mono font-bold text-lg text-[#1e3a8a] tabular-nums">
              {formatEurFromCents(budget.totalPrivateCashOutlayCents)}
            </div>
          </div>
        </div>

        <div className="h-4 w-full rounded-md overflow-hidden bg-[#f1f5f9] flex border border-[#e2e8f0]">
          <div
            style={{ width: `${grantPct}%` }}
            className="bg-[#166534] transition-all"
            title={`Public Grant: ${formatEurFromCents(budget.maxGrantCents)}`}
          />
          <div
            style={{ width: `${cofinPct}%` }}
            className="bg-[#1e3a8a] transition-all"
            title={`Eligible Co-Finance: ${formatEurFromCents(budget.requiredPrivateCofinanceOnEligibleCents)}`}
          />
          <div
            style={{ width: `${quarantinePct}%` }}
            className="bg-[#b91c1c] transition-all"
            title={`Quarantined Ineligible/VAT: ${formatEurFromCents(budget.quarantinedTotalCents)}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#166534] mr-1.5" />
            Grant Covered ({grantPct.toFixed(1)}%)
          </span>
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#1e3a8a] mr-1.5" />
            Eligible Private Co-Finance ({cofinPct.toFixed(1)}%)
          </span>
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#b91c1c] mr-1.5" />
            Quarantined VAT & Capped Lines ({quarantinePct.toFixed(1)}%)
          </span>
        </div>
      </section>

      {/* Editable Budget Table */}
      <section className="no-print rounded-lg border border-[#e2e8f0] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-medium text-[#475569]">
                <th className="py-2.5 px-4">Cost Line</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Proposed EUR</th>
                <th className="py-2.5 px-4">Eligible EUR</th>
                <th className="py-2.5 px-4">Quarantined EUR</th>
                <th className="py-2.5 px-4">Rule Outcome</th>
                <th className="py-2.5 px-4">Exclude</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {budget.lines.map((line) => (
                <tr key={line.id} className="align-middle">
                  <td className="py-3 px-4 min-w-[200px]">
                    <input
                      aria-label={`Cost label for ${line.label}`}
                      type="text"
                      value={line.label}
                      onChange={(e) =>
                        updateBudgetLine(line.id, { label: e.target.value })
                      }
                      className="w-full rounded border px-2 py-1 text-xs font-medium text-[#0f172a] bg-white"
                    />
                  </td>
                  <td className="py-3 px-4 min-w-[170px]">
                    <select
                      aria-label={`Category for ${line.label}`}
                      value={line.category}
                      onChange={(e) =>
                        updateBudgetLine(line.id, {
                          category: e.target.value as BudgetCategory,
                        })
                      }
                      className="w-full rounded border px-2 py-1 text-xs bg-white"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 w-32">
                    <input
                      aria-label={`Amount EUR for ${line.label}`}
                      type="number"
                      min={0}
                      value={Math.round(line.amountCents / 100)}
                      onChange={(e) =>
                        updateBudgetLine(line.id, {
                          amountCents: parseEurToCents(e.target.value),
                        })
                      }
                      className="w-full rounded border px-2 py-1 text-xs font-mono tabular-nums bg-white"
                    />
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#166534] tabular-nums">
                    {formatEurFromCents(line.eligibleAmountCents)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#b91c1c] tabular-nums">
                    {formatEurFromCents(line.quarantinedAmountCents)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`no-wrap-control inline-flex px-2 py-0.5 rounded text-[11px] font-medium ${
                          line.quarantinedAmountCents === 0
                            ? "bg-[#f0fdf4] text-[#166534]"
                            : line.eligibleAmountCents > 0
                              ? "bg-[#fffbeb] text-[#92400e]"
                              : "bg-[#fef2f2] text-[#b91c1c]"
                        }`}
                      >
                        {line.quarantineLabel}
                      </span>
                      {line.capDetail && (
                        <span className="text-[11px] font-mono text-[#475569]">
                          {line.capDetail}
                        </span>
                      )}
                      {(line.quarantineReason === "OVERHEAD_CAP_EXCEEDED" ||
                        line.quarantineReason === "PAYROLL_CAP_EXCEEDED" ||
                        line.quarantineReason === "CONSULTANCY_CAP_EXCEEDED") &&
                        line.quarantinedAmountCents > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              trimBudgetLineToCap(
                                line.id,
                                line.trimTargetCents ?? line.eligibleAmountCents
                              )
                            }
                            className="no-wrap-control text-[11px] font-medium text-[#1e3a8a] hover:underline"
                          >
                            Trim to {formatEurFromCents(line.trimTargetCents ?? line.eligibleAmountCents)}
                          </button>
                        )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <input
                      aria-label={`Force exclude ${line.label}`}
                      type="checkbox"
                      checked={Boolean(line.forceIneligible)}
                      onChange={(e) =>
                        updateBudgetLine(line.id, {
                          forceIneligible: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#1e3a8a]"
                    />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => removeBudgetLine(line.id)}
                      className="p-1.5 rounded text-[#b91c1c] hover:bg-[#fef2f2]"
                      aria-label={`Delete ${line.label}`}
                    >
                      <Trash size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Cost Line Row */}
        <form
          onSubmit={handleAddLine}
          className="p-4 border-t border-[#e2e8f0] bg-[#f8fafc] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-3">
            <label htmlFor="new-line-label" className="block text-xs font-medium text-[#334155] mb-1">
              New Cost Item
            </label>
            <input
              id="new-line-label"
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. Automated QA Robotics Rig"
              className="w-full rounded-md border px-3 py-1.5 text-xs bg-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="new-line-category" className="block text-xs font-medium text-[#334155] mb-1">
              Category
            </label>
            <select
              id="new-line-category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as BudgetCategory)}
              className="w-full rounded-md border px-3 py-1.5 text-xs bg-white"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-line-amount" className="block text-xs font-medium text-[#334155] mb-1">
              Amount (EUR)
            </label>
            <input
              id="new-line-amount"
              type="number"
              min={1}
              value={newAmountEur}
              onChange={(e) => setNewAmountEur(e.target.value)}
              className="w-full rounded-md border px-3 py-1.5 text-xs font-mono bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-line-notes" className="block text-xs font-medium text-[#334155] mb-1">
              Compliance Note
            </label>
            <input
              id="new-line-notes"
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Optional justification"
              className="w-full rounded-md border px-3 py-1.5 text-xs bg-white"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              className="no-wrap-control w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1e3a8a] text-xs font-medium text-white hover:bg-[#1e40af]"
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add Cost Line</span>
            </button>
          </div>
        </form>
      </section>

      {/* CFO Sign-Off Panel */}
      <section className="no-print rounded-lg border border-[#e2e8f0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#e2e8f0]">
          <div>
            <h2 className="font-display font-semibold text-base text-[#0f172a]">
              Founder / CFO Cash-Flow Sign-Off
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Certifies {formatEurFromCents(budget.totalPrivateCashOutlayCents)} total private funding commitment before submission.
            </p>
          </div>
          {signing && <ActionLoader label="Sealing budget snapshot..." />}
        </div>

        <form
          onSubmit={handleSignOff}
          className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <label htmlFor="cfo-name" className="block text-xs font-medium text-[#334155] mb-1">
              Approving Officer Name
            </label>
            <input
              id="cfo-name"
              type="text"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm bg-white"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="cfo-role" className="block text-xs font-medium text-[#334155] mb-1">
              Title / Role
            </label>
            <input
              id="cfo-role"
              type="text"
              value={signerRole}
              onChange={(e) => setSignerRole(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm bg-white"
            />
          </div>
          <div className="sm:col-span-4 flex justify-end">
            <button
              type="submit"
              disabled={signing}
              className="no-wrap-control w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#166534] text-sm font-medium text-white hover:bg-[#14532d] disabled:opacity-60"
            >
              <CheckCircle size={16} weight="bold" aria-hidden="true" />
              <span>Approve Rebalanced Budget</span>
            </button>
          </div>
        </form>

        {state.cfoSignOff && (
          <div className="mt-4 rounded-md border border-[#bbf7d0] bg-[#f0fdf4] p-3.5 text-xs text-[#166534] font-mono">
            SIGNED: {state.cfoSignOff.signedBy} ({state.cfoSignOff.role}) ·{" "}
            {state.cfoSignOff.signedAt} · Hash: {state.cfoSignOff.snapshotHash} ·
            Remaining De Minimis After Award:{" "}
            {formatEurFromCents(state.cfoSignOff.remainingDeMinimisAfterCents)}
          </div>
        )}
      </section>

      {/* Printable A4 Readiness Dossier */}
      <section className="print-only-sheet rounded-lg border border-[#e2e8f0] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#e2e8f0] pb-4">
          <div>
            <h2 className="font-display font-bold text-lg text-[#0f172a]">
              Application Readiness Dossier: {activeCall.programCode}
            </h2>
            <p className="text-xs text-[#475569]">
              {state.company.legalName} ({state.company.registrationId}) ·{" "}
              {activeCall.title}
            </p>
          </div>
          <span className="no-wrap-control font-mono text-xs px-2.5 py-1 rounded border border-[#e2e8f0] bg-[#f8fafc] text-[#0f172a]">
            Verdict: {eligibility.overallStatus}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div>
            <span className="text-[#475569] block font-sans">Eligible Base</span>
            <strong>{formatEurFromCents(budget.eligibleTotalCents)}</strong>
          </div>
          <div>
            <span className="text-[#475569] block font-sans">Achievable Grant</span>
            <strong>{formatEurFromCents(budget.maxGrantCents)}</strong>
          </div>
          <div>
            <span className="text-[#475569] block font-sans">Quarantined VAT/Caps</span>
            <strong>{formatEurFromCents(budget.quarantinedTotalCents)}</strong>
          </div>
          <div>
            <span className="text-[#475569] block font-sans">Private Cash Needed</span>
            <strong>{formatEurFromCents(budget.totalPrivateCashOutlayCents)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
