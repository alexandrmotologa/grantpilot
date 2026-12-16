"use client";

import { PaperPlaneTilt } from "@phosphor-icons/react";
import React, { useState } from "react";
import { useWorkspace } from "@/lib/storage/store";
import { ActionLoader } from "./ActionLoader";

export function AuditOutbox() {
  const { state, dispatchWebhook } = useWorkspace();
  const [sending, setSending] = useState(false);

  const handleDispatch = async () => {
    setSending(true);
    try {
      await dispatchWebhook("#grant-submissions");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-lg border border-[#e2e8f0] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e2e8f0]">
        <div>
          <h2 className="font-display font-semibold text-base text-[#0f172a]">
            Compliance Audit Log & Submission Outbox
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Immutable trail of eligibility checks, CFO sign-offs, and outbox notifications.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {sending && <ActionLoader label="Dispatching outbox..." />}
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleDispatch()}
            className="no-wrap-control inline-flex items-center gap-2 px-3 py-2 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#0f172a] hover:bg-[#f8fafc] disabled:opacity-60 active:scale-[0.98] transition"
          >
            <PaperPlaneTilt size={15} aria-hidden="true" />
            <span>Notify #grant-submissions</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#475569] mb-2">
            Audit Log ({state.auditLog.length})
          </h3>
          <div
            tabIndex={0}
            role="region"
            aria-label="Audit log entries"
            className="divide-y divide-[#e2e8f0] border border-[#e2e8f0] rounded-md max-h-60 overflow-y-auto"
          >
            {state.auditLog.slice(0, 8).map((ev) => (
              <div key={ev.id} className="px-3 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-medium text-[#1e3a8a]">
                    {ev.action}
                  </span>
                  <span className="text-[#475569] font-mono">
                    {ev.createdAt.slice(0, 10)}
                  </span>
                </div>
                <p className="text-[#0f172a] mt-1">{ev.summary}</p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#475569] mb-2">
            Outbox Queue ({state.outbox.length})
          </h3>
          {state.outbox.length === 0 ? (
            <div className="border border-dashed border-[#cbd5e1] rounded-md p-6 text-center text-xs text-[#475569]">
              No outbox dispatches yet. Record a CFO sign-off or send a submission notice.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Outbox queue items"
              className="divide-y divide-[#e2e8f0] border border-[#e2e8f0] rounded-md max-h-60 overflow-y-auto"
            >
              {state.outbox.slice(0, 8).map((item) => (
                <div key={item.id} className="px-3 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium text-[#0f172a]">
                      {item.recipient}
                    </span>
                    <span
                      className={`no-wrap-control px-2 py-0.5 rounded font-mono text-[11px] ${
                        item.status === "DELIVERED"
                          ? "bg-[#f0fdf4] text-[#166534]"
                          : item.status === "FAILED"
                            ? "bg-[#fef2f2] text-[#b91c1c]"
                            : "bg-[#f8fafc] text-[#334155] border border-[#e2e8f0]"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-[#475569] font-mono mt-1 truncate">
                    {JSON.stringify(item.payload)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
