"use client";

import {
  CheckCircle,
  FileArrowUp,
  Plus,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";
import React, { useState } from "react";
import { ActionLoader } from "@/components/shared/ActionLoader";
import { deriveRelationTypeFromOwnership } from "@/lib/domain/eligibility";
import { formatEurFromCents, parseEurToCents } from "@/lib/domain/formatters";
import type { ExtractedClause, GrantCallRules } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/storage/store";

export default function CallScreenerPage() {
  const {
    state,
    activeCall,
    eligibility,
    integrationSettings,
    selectCall,
    addAnalyzedCall,
    updateCompany,
    addRelatedEnterprise,
    removeRelatedEnterprise,
    showToast,
  } = useWorkspace();

  const [draftCallText, setDraftCallText] = useState<{
    callId: string;
    text: string;
  } | null>(null);
  const callText =
    draftCallText && draftCallText.callId === activeCall.id
      ? draftCallText.text
      : activeCall.rawCallText;

  const [titleOverride, setTitleOverride] = useState("");
  const [codeOverride, setCodeOverride] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);

  // Add related enterprise form state
  const [relName, setRelName] = useState("");
  const [relPct, setRelPct] = useState("100");
  const [relAwu, setRelAwu] = useState("12");
  const [relTurnoverEur, setRelTurnoverEur] = useState("850000");
  const [relBalanceEur, setRelBalanceEur] = useState("500000");
  const derivedRelType = deriveRelationTypeFromOwnership(Number(relPct) || 0);

  const handleAnalyzeCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile && callText.trim().length < 40) {
      showToast(
        "warning",
        "Upload a PDF/DOCX/TXT call file or paste at least 40 characters of guidelines."
      );
      return;
    }

    setParsing(true);
    try {
      const headers: Record<string, string> = {};
      if (
        integrationSettings.provider !== "deterministic" &&
        integrationSettings.apiKey.trim()
      ) {
        headers["x-grantpilot-ai-provider"] = integrationSettings.provider;
        headers["x-grantpilot-api-key"] = integrationSettings.apiKey.trim();
      }

      let res: Response;
      if (selectedFile) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        if (titleOverride.trim()) fd.append("title", titleOverride.trim());
        if (codeOverride.trim()) fd.append("programCode", codeOverride.trim());
        res = await fetch("/api/ai/parse-call", {
          method: "POST",
          headers,
          body: fd,
        });
      } else {
        headers["Content-Type"] = "application/json";
        res = await fetch("/api/ai/parse-call", {
          method: "POST",
          headers,
          body: JSON.stringify({
            rawCallText: callText.trim(),
            title: titleOverride.trim() || undefined,
            programCode: codeOverride.trim() || undefined,
          }),
        });
      }

      const data = (await res.json()) as {
        error?: string;
        title?: string;
        authority?: string;
        programCode?: string;
        rawCallText?: string;
        rules?: GrantCallRules;
        clauses?: ExtractedClause[];
        source?: "llm" | "deterministic";
        provider?: string;
        fallbackReason?: string;
        truncated?: boolean;
      };

      if (!res.ok || !data.rules || !data.clauses) {
        showToast("error", data.error || "Failed to parse grant call guidelines.");
        return;
      }

      const newCallId = `call_${Date.now().toString(36)}`;
      const now = new Date().toISOString();
      addAnalyzedCall({
        id: newCallId,
        title: data.title || "Analyzed Grant Call",
        authority: data.authority || "Managing Authority",
        programCode: data.programCode || "CUSTOM-2026",
        rawCallText: data.rawCallText || callText.trim(),
        rules: data.rules,
        clauses: data.clauses,
        analysisSource: data.source || "deterministic",
        analysisProvider: data.provider || "deterministic",
        createdAt: now,
        updatedAt: now,
      });

      setDraftCallText(null);
      setSelectedFile(null);

      showToast(
        data.fallbackReason ? "info" : "success",
        data.fallbackReason
          ? `Extracted ${data.programCode} via deterministic engine (${data.fallbackReason}).`
          : `Extracted ${data.programCode} with ${data.clauses.length} verified clauses.`
      );
    } catch {
      showToast("error", "Network error while parsing grant call.");
    } finally {
      setParsing(false);
    }
  };

  const handleAddEnterprise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!relName.trim()) {
      showToast("warning", "Enter the related enterprise legal name.");
      return;
    }
    const pct = Math.min(100, Math.max(0, Number(relPct) || 0));
    addRelatedEnterprise({
      name: relName.trim(),
      relationType: deriveRelationTypeFromOwnership(pct),
      ownershipPct: pct,
      headcountAwu: Math.max(0, Number(relAwu) || 0),
      annualTurnoverCents: parseEurToCents(relTurnoverEur),
      balanceSheetCents: parseEurToCents(relBalanceEur),
    });
    setRelName("");
    showToast("success", "Related enterprise added to EU 2003/361/EC aggregation.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0f172a]">
            Call Guidelines Parser & SME Eligibility Gate
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Upload a call PDF, DOCX, or TXT (up to 4 MB) and verify SME aggregation plus NACE exclusions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="screener-preset-select" className="text-xs font-medium text-[#475569]">
            Preset Call
          </label>
          <select
            id="screener-preset-select"
            value={activeCall.id}
            onChange={(e) => {
              selectCall(e.target.value);
              setDraftCallText(null);
            }}
            className="rounded-md border bg-white px-3 py-1.5 text-sm text-[#0f172a]"
          >
            {state.calls.map((c) => (
              <option key={c.id} value={c.id}>
                {c.programCode} - {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Call Guidelines Upload & Extractor */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAnalyzeCall}
          className="lg:col-span-7 rounded-lg border border-[#e2e8f0] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-base text-[#0f172a]">
              Grant Call Guidelines Intake
            </h2>
            {parsing && <ActionLoader label="Extracting call clauses..." />}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="call-title-override"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Call Title Override (Optional)
              </label>
              <input
                id="call-title-override"
                type="text"
                value={titleOverride}
                onChange={(e) => setTitleOverride(e.target.value)}
                placeholder="e.g. Digital SME Innovation 2026"
                className="w-full rounded-md border px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label
                htmlFor="call-code-override"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Program Code (Optional)
              </label>
              <input
                id="call-code-override"
                type="text"
                value={codeOverride}
                onChange={(e) => setCodeOverride(e.target.value)}
                placeholder="e.g. EDISV-2026"
                className="w-full rounded-md border px-3 py-2 text-sm font-mono bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="call-file-upload"
              className="block text-xs font-medium text-[#334155] mb-1"
            >
              Upload Guidelines Document (.pdf, .docx, .txt, max 4 MB)
            </label>
            <input
              id="call-file-upload"
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="w-full rounded-md border border-dashed px-3 py-2 text-xs text-[#334155] file:mr-3 file:rounded file:border-0 file:bg-[#1e3a8a] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="call-raw-textarea"
              className="block text-xs font-medium text-[#334155] mb-1"
            >
              Or Paste Call Guidelines Text (up to 25,000 chars)
            </label>
            <textarea
              id="call-raw-textarea"
              rows={8}
              value={callText}
              onChange={(e) =>
                setDraftCallText({ callId: activeCall.id, text: e.target.value })
              }
              className="w-full rounded-md border px-3 py-2 text-xs font-mono leading-relaxed bg-white text-[#0f172a]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#475569] font-mono">
              Source: {activeCall.analysisSource} ({activeCall.analysisProvider})
            </span>
            <button
              type="submit"
              disabled={parsing}
              className="no-wrap-control inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#1e3a8a] text-sm font-medium text-white hover:bg-[#1e40af] disabled:opacity-60 active:scale-[0.98] transition"
            >
              <FileArrowUp size={16} aria-hidden="true" />
              <span>Analyze & Apply Rules</span>
            </button>
          </div>
        </form>

        {/* Verbatim Clause Evidence */}
        <div className="lg:col-span-5 rounded-lg border border-[#e2e8f0] bg-white p-5 flex flex-col">
          <h2 className="font-display font-semibold text-base text-[#0f172a]">
            Verbatim Cited Call Clauses
          </h2>
          <p className="text-xs text-[#475569] mt-0.5 mb-4">
            Every extracted rule is checked word-for-word against the call source text.
          </p>

          <div
            tabIndex={0}
            role="region"
            aria-label="Verbatim cited call clauses"
            className="space-y-3 overflow-y-auto max-h-[430px] pr-1"
          >
            {activeCall.clauses.map((clause) => (
              <article
                key={clause.id}
                className="rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#1e3a8a]">
                    {clause.pageHint} · {clause.topic.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`no-wrap-control inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                      clause.verifiedInSource
                        ? "bg-[#f0fdf4] text-[#166534]"
                        : "bg-[#fef2f2] text-[#b91c1c]"
                    }`}
                  >
                    {clause.verifiedInSource ? (
                      <>
                        <CheckCircle size={12} weight="fill" aria-hidden="true" />
                        <span>Verified Quote</span>
                      </>
                    ) : (
                      <>
                        <WarningCircle size={12} weight="fill" aria-hidden="true" />
                        <span>Unverified</span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs font-medium text-[#0f172a]">
                  {clause.summary}
                </p>
                <blockquote className="text-xs font-mono text-[#334155] bg-white border border-[#e2e8f0] rounded p-2">
                  &ldquo;{clause.verbatimQuote}&rdquo;
                </blockquote>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Company Financial Profile + Linked/Partner Enterprise Aggregator */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-lg border border-[#e2e8f0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-base text-[#0f172a]">
              Applicant Financial & Sector Profile
            </h2>
            <span className="no-wrap-control font-mono text-xs px-2.5 py-1 rounded bg-[#eff6ff] text-[#1e3a8a] font-semibold">
              SME: {eligibility.sme.tier.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="co-legal-name"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Legal Entity Name
              </label>
              <input
                id="co-legal-name"
                type="text"
                value={state.company.legalName}
                onChange={(e) => updateCompany({ legalName: e.target.value })}
                className="w-full rounded-md border px-3 py-2 text-sm bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="co-reg-id"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Registration ID
              </label>
              <input
                id="co-reg-id"
                type="text"
                value={state.company.registrationId}
                onChange={(e) =>
                  updateCompany({ registrationId: e.target.value })
                }
                className="w-full rounded-md border px-3 py-2 text-sm font-mono bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="co-primary-nace"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Primary NACE / CAEM Code
              </label>
              <input
                id="co-primary-nace"
                type="text"
                value={state.company.primaryNace}
                onChange={(e) => updateCompany({ primaryNace: e.target.value })}
                className="w-full rounded-md border px-3 py-2 text-sm font-mono bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="co-secondary-nace"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Secondary NACE Codes (comma-separated)
              </label>
              <input
                id="co-secondary-nace"
                type="text"
                value={state.company.secondaryNaces.join(", ")}
                onChange={(e) =>
                  updateCompany({
                    secondaryNaces: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full rounded-md border px-3 py-2 text-sm font-mono bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="co-headcount"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Standalone Headcount (AWU)
              </label>
              <input
                id="co-headcount"
                type="number"
                min={0}
                value={state.company.headcountAwu}
                onChange={(e) =>
                  updateCompany({
                    headcountAwu: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full rounded-md border px-3 py-2 text-sm font-mono tabular-nums bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="co-operating-years"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Operating History (Years)
              </label>
              <input
                id="co-operating-years"
                type="number"
                min={0}
                value={state.company.operatingYears}
                onChange={(e) =>
                  updateCompany({
                    operatingYears: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full rounded-md border px-3 py-2 text-sm font-mono tabular-nums bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="co-turnover"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Annual Turnover (EUR)
              </label>
              <input
                id="co-turnover"
                type="number"
                min={0}
                value={Math.round(state.company.annualTurnoverCents / 100)}
                onChange={(e) =>
                  updateCompany({
                    annualTurnoverCents: parseEurToCents(e.target.value),
                  })
                }
                className="w-full rounded-md border px-3 py-2 text-sm font-mono tabular-nums bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="co-balance"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                Balance Sheet Total (EUR)
              </label>
              <input
                id="co-balance"
                type="number"
                min={0}
                value={Math.round(state.company.balanceSheetCents / 100)}
                onChange={(e) =>
                  updateCompany({
                    balanceSheetCents: parseEurToCents(e.target.value),
                  })
                }
                className="w-full rounded-md border px-3 py-2 text-sm font-mono tabular-nums bg-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#0f172a] pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={state.company.vatRecoverable}
              onChange={(e) =>
                updateCompany({ vatRecoverable: e.target.checked })
              }
              className="h-4 w-4 accent-[#1e3a8a]"
            />
            <span>
              Applicant is VAT-registered with recoverable input VAT (quarantines
              VAT budget lines)
            </span>
          </label>
        </div>

        {/* Linked & Partner Enterprise Aggregation */}
        <div className="lg:col-span-6 rounded-lg border border-[#e2e8f0] bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display font-semibold text-base text-[#0f172a]">
              Linked (&gt;50%) & Partner (25% to 50%) Enterprises
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Aggregated Total: {eligibility.sme.aggregatedHeadcountAwu} AWU ·{" "}
              {formatEurFromCents(eligibility.sme.aggregatedTurnoverCents)}{" "}
              turnover ·{" "}
              {formatEurFromCents(eligibility.sme.aggregatedBalanceSheetCents)}{" "}
              balance sheet
            </p>
          </div>

          <div className="divide-y divide-[#e2e8f0] border border-[#e2e8f0] rounded-md">
            {state.company.relatedEnterprises.length === 0 ? (
              <div className="p-4 text-xs text-[#475569] text-center">
                No linked or partner enterprises recorded (100% autonomous SME).
              </div>
            ) : (
              state.company.relatedEnterprises.map((rel) => {
                const aggRow = eligibility.sme.aggregations.find(
                  (a) => a.id === rel.id
                );
                const effectiveType = aggRow?.relationType ?? rel.relationType;
                const weightPct = Math.round((aggRow?.weight ?? 0) * 100);
                return (
                  <div
                    key={rel.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#0f172a] truncate">
                        {rel.name}
                      </div>
                      <div className="font-mono text-[#475569] mt-0.5 tabular-nums">
                        {effectiveType.toUpperCase()} ({rel.ownershipPct}% stake,{" "}
                        {weightPct}% counted) · {rel.headcountAwu} AWU ·{" "}
                        {formatEurFromCents(rel.annualTurnoverCents)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRelatedEnterprise(rel.id)}
                      className="p-1.5 rounded text-[#b91c1c] hover:bg-[#fef2f2]"
                      aria-label={`Remove ${rel.name}`}
                    >
                      <Trash size={15} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleAddEnterprise}
            className="pt-3 border-t border-[#e2e8f0] space-y-3"
          >
            <h3 className="text-xs font-semibold text-[#0f172a]">
              Add Linked or Partner Entity
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label htmlFor="rel-name" className="block text-[11px] text-[#475569] mb-1">
                  Entity Name
                </label>
                <input
                  id="rel-name"
                  type="text"
                  value={relName}
                  onChange={(e) => setRelName(e.target.value)}
                  placeholder="Subsidiary or Holding S.R.L."
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
              <div>
                <div className="block text-[11px] text-[#475569] mb-1">
                  Derived EU 2003/361 Rule
                </div>
                <div className="rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1.5 text-xs font-mono text-[#1e3a8a]">
                  {derivedRelType === "linked"
                    ? "LINKED (100%)"
                    : derivedRelType === "partner"
                      ? `PARTNER (${Math.min(50, Math.max(25, Number(relPct) || 0))}%)`
                      : "AUTONOMOUS (0%)"}
                </div>
              </div>
              <div>
                <label htmlFor="rel-pct" className="block text-[11px] text-[#475569] mb-1">
                  Ownership %
                </label>
                <input
                  id="rel-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={relPct}
                  onChange={(e) => setRelPct(e.target.value)}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
                />
              </div>
              <div>
                <label htmlFor="rel-awu" className="block text-[11px] text-[#475569] mb-1">
                  Headcount (AWU)
                </label>
                <input
                  id="rel-awu"
                  type="number"
                  min={0}
                  value={relAwu}
                  onChange={(e) => setRelAwu(e.target.value)}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
                />
              </div>
              <div>
                <label htmlFor="rel-turnover" className="block text-[11px] text-[#475569] mb-1">
                  Turnover (EUR)
                </label>
                <input
                  id="rel-turnover"
                  type="number"
                  min={0}
                  value={relTurnoverEur}
                  onChange={(e) => setRelTurnoverEur(e.target.value)}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
                />
              </div>
              <div>
                <label htmlFor="rel-balance" className="block text-[11px] text-[#475569] mb-1">
                  Balance Sheet (EUR)
                </label>
                <input
                  id="rel-balance"
                  type="number"
                  min={0}
                  value={relBalanceEur}
                  onChange={(e) => setRelBalanceEur(e.target.value)}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs font-mono bg-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="no-wrap-control inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#1e3a8a] hover:bg-[#f8fafc]"
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add Entity to SME Pool</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
