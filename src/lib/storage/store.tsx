"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { AIProviderName } from "@/lib/ai/request-config";
import { createDefaultWorkspaceState } from "@/lib/data/seed";
import { solveBudgetCoFinancing } from "@/lib/domain/budget-solver";
import { evaluateDeMinimis } from "@/lib/domain/deminimis";
import { evaluateCompanyEligibility } from "@/lib/domain/eligibility";
import { formatEurFromCents } from "@/lib/domain/formatters";
import type {
  AuditEvent,
  BudgetLineInput,
  BudgetSolution,
  CompanyProfile,
  DeMinimisEntry,
  DeMinimisEvaluation,
  DeMinimisWindowMode,
  EligibilityEvaluation,
  GrantCall,
  GrantCallRules,
  OutboxItem,
  RelatedEnterprise,
  WorkspaceState,
} from "@/lib/domain/types";
import {
  getOrCreateSessionWorkspaceId,
  loadLocalWorkspace,
  saveLocalWorkspace,
} from "./local-store";

export interface ToastMessage {
  id: string;
  tone: "success" | "info" | "warning" | "error";
  message: string;
}

export interface ClientIntegrationSettings {
  provider: AIProviderName;
  apiKey: string;
  webhookUrl: string;
}

interface WorkspaceContextValue {
  state: WorkspaceState;
  activeCall: GrantCall;
  deMinimis: DeMinimisEvaluation;
  budget: BudgetSolution;
  eligibility: EligibilityEvaluation;
  persistenceMode: "supabase" | "local";
  isHydrated: boolean;
  isSyncing: boolean;
  toast: ToastMessage | null;
  integrationSettings: ClientIntegrationSettings;
  showToast: (tone: ToastMessage["tone"], message: string) => void;
  dismissToast: () => void;
  updateIntegrationSettings: (next: ClientIntegrationSettings) => void;
  selectCall: (callId: string) => void;
  addAnalyzedCall: (call: GrantCall) => void;
  deleteCall: (callId: string) => void;
  updateCallRules: (callId: string, patch: Partial<GrantCallRules>) => void;
  updateCompany: (patch: Partial<CompanyProfile>) => void;
  addRelatedEnterprise: (rel: Omit<RelatedEnterprise, "id">) => void;
  removeRelatedEnterprise: (id: string) => void;
  setWindowMode: (mode: DeMinimisWindowMode) => void;
  setReferenceDate: (isoDate: string) => void;
  toggleIncludePendingAid: (value: boolean) => void;
  addAidEntry: (entry: Omit<DeMinimisEntry, "id">) => void;
  removeAidEntry: (id: string) => void;
  addBudgetLine: (line: Omit<BudgetLineInput, "id">) => void;
  updateBudgetLine: (id: string, patch: Partial<BudgetLineInput>) => void;
  removeBudgetLine: (id: string) => void;
  trimBudgetLineToCap: (lineId: string, eligibleAmountCents: number) => void;
  trimAllCappedLines: () => void;
  signOffBudget: (signedBy: string, role: string) => Promise<void>;
  dispatchWebhook: (recipient?: string) => Promise<void>;
  recordAuditEvent: (action: string, summary: string, targetId?: string) => void;
  resetToSeed: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const SETTINGS_STORAGE_KEY = "grantpilot.client.settings.v1";

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

async function computeSnapshotHash(payload: string): Promise<string> {
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(payload)
    );
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 16);
  }
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WorkspaceState>(() =>
    createDefaultWorkspaceState("default-workspace")
  );
  const [persistenceMode, setPersistenceMode] = useState<"supabase" | "local">("local");
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [integrationSettings, setIntegrationSettings] =
    useState<ClientIntegrationSettings>({
      provider: "auto" as AIProviderName,
      apiKey: "",
      webhookUrl: "",
    });

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (tone: ToastMessage["tone"], message: string) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ id: createId("toast"), tone, message });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const wsId = getOrCreateSessionWorkspaceId();
      const localInitial = loadLocalWorkspace(wsId);
      if (!cancelled) {
        setState(localInitial);
      }

      try {
        const savedSettings = window.sessionStorage.getItem(SETTINGS_STORAGE_KEY);
        if (savedSettings && !cancelled) {
          const parsed = JSON.parse(savedSettings) as Partial<ClientIntegrationSettings>;
          setIntegrationSettings({
            provider: (parsed.provider as AIProviderName) || ("auto" as AIProviderName),
            apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
            webhookUrl: typeof parsed.webhookUrl === "string" ? parsed.webhookUrl : "",
          });
        }
      } catch {
        // Ignore sessionStorage restrictions
      }

      try {
        const res = await fetch(
          `/api/workspace?workspaceId=${encodeURIComponent(wsId)}`,
          { cache: "no-store" }
        );
        const data = res.ok
          ? ((await res.json()) as {
              source?: "supabase" | "local";
              supabaseConfigured?: boolean;
              state?: WorkspaceState;
            })
          : null;
        if (!cancelled && data?.supabaseConfigured && data.state) {
          setPersistenceMode("supabase");
          setState(data.state);
          saveLocalWorkspace(data.state);
        }
      } catch {
        // Keep local workspace cleanly
      } finally {
        if (!cancelled) setIsHydrated(true);
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, []);

  const persistWorkspace = useCallback((next: WorkspaceState) => {
    saveLocalWorkspace(next);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      setIsSyncing(true);
      try {
        const res = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: next.workspaceId,
            state: next,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { source?: "supabase" | "local" };
          if (data.source === "supabase") {
            setPersistenceMode("supabase");
          }
        }
      } catch {
        // Local storage remains intact
      } finally {
        setIsSyncing(false);
      }
    }, 450);
  }, []);

  const mutate = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState) => {
      setState((prev) => {
        const draft = updater(prev);
        const next: WorkspaceState = {
          ...draft,
          version: prev.version + 1,
        };
        persistWorkspace(next);
        return next;
      });
    },
    [persistWorkspace]
  );

  const appendAudit = (
    events: AuditEvent[],
    actor: string,
    action: string,
    summary: string,
    targetId = ""
  ): AuditEvent[] => [
    {
      id: createId("aud"),
      actor,
      action,
      targetId,
      summary,
      createdAt: new Date().toISOString(),
    },
    ...events.slice(0, 49),
  ];

  const activeCall = useMemo(() => {
    return (
      state.calls.find((c) => c.id === state.activeCallId) ?? state.calls[0]
    );
  }, [state.calls, state.activeCallId]);

  const deMinimis = useMemo(
    () =>
      evaluateDeMinimis({
        entries: state.aidLedger,
        referenceDate: state.referenceDate,
        windowMode: state.windowMode,
        includePending: state.includePendingAid,
      }),
    [
      state.aidLedger,
      state.referenceDate,
      state.windowMode,
      state.includePendingAid,
    ]
  );

  const budget = useMemo(
    () =>
      solveBudgetCoFinancing({
        lines: state.budgetLines,
        callRules: activeCall.rules,
        vatRecoverable: state.company.vatRecoverable,
        remainingDeMinimisHeadroomCents: deMinimis.remainingHeadroomCents,
      }),
    [
      state.budgetLines,
      activeCall.rules,
      state.company.vatRecoverable,
      deMinimis.remainingHeadroomCents,
    ]
  );

  const eligibility = useMemo(
    () =>
      evaluateCompanyEligibility({
        company: state.company,
        call: activeCall,
        deMinimis,
        budget,
      }),
    [state.company, activeCall, deMinimis, budget]
  );

  const updateIntegrationSettings = useCallback(
    (next: ClientIntegrationSettings) => {
      setIntegrationSettings(next);
      try {
        window.sessionStorage.setItem(
          SETTINGS_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore sessionStorage limits
      }
      showToast("success", "AI and webhook settings saved for this session.");
    },
    [showToast]
  );

  const selectCall = useCallback(
    (callId: string) => {
      mutate((prev) => {
        const target = prev.calls.find((c) => c.id === callId);
        if (!target) return prev;
        return {
          ...prev,
          activeCallId: callId,
          cfoSignOff: null,
          auditLog: appendAudit(
            prev.auditLog,
            "Auditor",
            "CALL_SELECTED",
            `Switched active evaluation call to ${target.programCode}.`,
            callId
          ),
        };
      });
    },
    [mutate]
  );

  const addAnalyzedCall = useCallback(
    (call: GrantCall) => {
      mutate((prev) => ({
        ...prev,
        activeCallId: call.id,
        cfoSignOff: null,
        calls: [call, ...prev.calls.filter((c) => c.id !== call.id)],
        auditLog: appendAudit(
          prev.auditLog,
          call.analysisSource === "llm" ? `AI (${call.analysisProvider})` : "Deterministic Parser",
          "CALL_EXTRACTED",
          `Parsed ${call.programCode} (${call.clauses.length} cited clauses).`,
          call.id
        ),
      }));
    },
    [mutate]
  );

  const deleteCall = useCallback(
    (callId: string) => {
      if (state.calls.length <= 1) {
        showToast("warning", "At least one grant call must remain in the catalog.");
        return;
      }
      mutate((prev) => {
        if (prev.calls.length <= 1) return prev;
        const removed = prev.calls.find((c) => c.id === callId);
        const remaining = prev.calls.filter((c) => c.id !== callId);
        const nextActive =
          prev.activeCallId === callId ? remaining[0].id : prev.activeCallId;
        return {
          ...prev,
          activeCallId: nextActive,
          cfoSignOff: null,
          calls: remaining,
          auditLog: appendAudit(
            prev.auditLog,
            "Auditor",
            "CALL_DELETED",
            `Removed grant call ${removed?.programCode ?? callId} from catalog.`,
            callId
          ),
        };
      });
      showToast("info", "Grant call removed from workspace catalog.");
    },
    [mutate, showToast, state.calls.length]
  );

  const updateCallRules = useCallback(
    (callId: string, patch: Partial<GrantCallRules>) => {
      mutate((prev) => ({
        ...prev,
        cfoSignOff: null,
        calls: prev.calls.map((c) =>
          c.id === callId
            ? {
                ...c,
                rules: { ...c.rules, ...patch },
                updatedAt: new Date().toISOString(),
              }
            : c
        ),
      }));
    },
    [mutate]
  );

  const updateCompany = useCallback(
    (patch: Partial<CompanyProfile>) => {
      mutate((prev) => ({
        ...prev,
        cfoSignOff: null,
        company: { ...prev.company, ...patch },
      }));
    },
    [mutate]
  );

  const addRelatedEnterprise = useCallback(
    (rel: Omit<RelatedEnterprise, "id">) => {
      mutate((prev) => {
        const entry: RelatedEnterprise = { ...rel, id: createId("rel") };
        return {
          ...prev,
          cfoSignOff: null,
          company: {
            ...prev.company,
            relatedEnterprises: [...prev.company.relatedEnterprises, entry],
          },
          auditLog: appendAudit(
            prev.auditLog,
            "Auditor",
            "ENTITY_ADDED",
            `Added ${entry.relationType} enterprise ${entry.name} (${entry.ownershipPct}%).`,
            entry.id
          ),
        };
      });
    },
    [mutate]
  );

  const removeRelatedEnterprise = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        cfoSignOff: null,
        company: {
          ...prev.company,
          relatedEnterprises: prev.company.relatedEnterprises.filter(
            (r) => r.id !== id
          ),
        },
      }));
    },
    [mutate]
  );

  const setWindowMode = useCallback(
    (mode: DeMinimisWindowMode) => {
      mutate((prev) => ({
        ...prev,
        windowMode: mode,
        cfoSignOff: null,
        auditLog: appendAudit(
          prev.auditLog,
          "Auditor",
          "WINDOW_MODE_CHANGED",
          `Switched De Minimis rolling window to ${mode}.`
        ),
      }));
    },
    [mutate]
  );

  const setReferenceDate = useCallback(
    (isoDate: string) => {
      mutate((prev) => ({ ...prev, referenceDate: isoDate, cfoSignOff: null }));
    },
    [mutate]
  );

  const toggleIncludePendingAid = useCallback(
    (value: boolean) => {
      mutate((prev) => ({
        ...prev,
        includePendingAid: value,
        cfoSignOff: null,
      }));
    },
    [mutate]
  );

  const addAidEntry = useCallback(
    (entry: Omit<DeMinimisEntry, "id">) => {
      mutate((prev) => {
        const created: DeMinimisEntry = { ...entry, id: createId("aid") };
        return {
          ...prev,
          cfoSignOff: null,
          aidLedger: [created, ...prev.aidLedger],
          auditLog: appendAudit(
            prev.auditLog,
            "CFO / Finance",
            "AID_LEDGER_ADDED",
            `Logged ${formatEurFromCents(created.amountCents)} under ${created.programName} (${created.entityScope}).`,
            created.id
          ),
        };
      });
      showToast("success", "Subsidy entry added to 3-year De Minimis ledger.");
    },
    [mutate, showToast]
  );

  const removeAidEntry = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        cfoSignOff: null,
        aidLedger: prev.aidLedger.filter((e) => e.id !== id),
      }));
      showToast("info", "Subsidy entry removed from ledger.");
    },
    [mutate, showToast]
  );

  const addBudgetLine = useCallback(
    (line: Omit<BudgetLineInput, "id">) => {
      mutate((prev) => {
        const created: BudgetLineInput = { ...line, id: createId("line") };
        return {
          ...prev,
          cfoSignOff: null,
          budgetLines: [...prev.budgetLines, created],
          auditLog: appendAudit(
            prev.auditLog,
            "Finance",
            "BUDGET_LINE_ADDED",
            `Added cost item ${created.label} (${formatEurFromCents(created.amountCents)}).`,
            created.id
          ),
        };
      });
      showToast("success", "Cost line added and rebalanced.");
    },
    [mutate, showToast]
  );

  const updateBudgetLine = useCallback(
    (id: string, patch: Partial<BudgetLineInput>) => {
      mutate((prev) => ({
        ...prev,
        cfoSignOff: null,
        budgetLines: prev.budgetLines.map((l) =>
          l.id === id ? { ...l, ...patch } : l
        ),
      }));
    },
    [mutate]
  );

  const removeBudgetLine = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        cfoSignOff: null,
        budgetLines: prev.budgetLines.filter((l) => l.id !== id),
      }));
      showToast("info", "Budget line removed and co-financing recalculated.");
    },
    [mutate, showToast]
  );

  const trimBudgetLineToCap = useCallback(
    (lineId: string, eligibleAmountCents: number) => {
      const targetCents = Math.max(0, Math.round(eligibleAmountCents));
      mutate((prev) => {
        const target = prev.budgetLines.find((l) => l.id === lineId);
        if (!target) return prev;
        return {
          ...prev,
          cfoSignOff: null,
          budgetLines: prev.budgetLines.map((l) =>
            l.id === lineId ? { ...l, amountCents: targetCents } : l
          ),
          auditLog: appendAudit(
            prev.auditLog,
            "Finance",
            "BUDGET_TRIMMED_TO_CAP",
            `Trimmed ${target.label} from ${formatEurFromCents(target.amountCents)} to ${formatEurFromCents(targetCents)}.`,
            lineId
          ),
        };
      });
      showToast("success", `Line trimmed to ${formatEurFromCents(targetCents)} cap.`);
    },
    [mutate, showToast]
  );

  const trimAllCappedLines = useCallback(() => {
    const cappedMap = new Map<string, number>();
    for (const line of budget.lines) {
      if (
        (line.quarantineReason === "OVERHEAD_CAP_EXCEEDED" ||
          line.quarantineReason === "PAYROLL_CAP_EXCEEDED" ||
          line.quarantineReason === "CONSULTANCY_CAP_EXCEEDED") &&
        line.quarantinedAmountCents > 0
      ) {
        cappedMap.set(line.id, line.trimTargetCents ?? line.eligibleAmountCents);
      }
    }
    if (cappedMap.size === 0) {
      showToast("info", "No category-capped budget lines require trimming.");
      return;
    }
    mutate((prev) => ({
      ...prev,
      cfoSignOff: null,
      budgetLines: prev.budgetLines.map((l) =>
        cappedMap.has(l.id) ? { ...l, amountCents: cappedMap.get(l.id)! } : l
      ),
      auditLog: appendAudit(
        prev.auditLog,
        "Finance",
        "BUDGET_AUTO_TRIMMED",
        `Aligned ${cappedMap.size} capped line(s) to call ceiling percentages.`
      ),
    }));
    showToast("success", `Trimmed ${cappedMap.size} capped line(s) to call ceilings.`);
  }, [budget.lines, mutate, showToast]);

  const signOffBudget = useCallback(
    async (signedBy: string, role: string) => {
      const cleanName = signedBy.trim() || "Chief Financial Officer";
      const cleanRole = role.trim() || "CFO";
      const remainingAfter = activeCall.rules.deMinimisApplicable
        ? Math.max(0, deMinimis.remainingHeadroomCents - budget.maxGrantCents)
        : deMinimis.remainingHeadroomCents;

      const snapshotPayload = JSON.stringify({
        callId: activeCall.id,
        maxGrantCents: budget.maxGrantCents,
        eligibleTotalCents: budget.eligibleTotalCents,
        quarantinedTotalCents: budget.quarantinedTotalCents,
        totalPrivateCashOutlayCents: budget.totalPrivateCashOutlayCents,
        remainingAfter,
      });

      const snapshotHash = await computeSnapshotHash(snapshotPayload);
      const signedAt = new Date().toISOString();

      mutate((prev) => {
        const outboxItem: OutboxItem = {
          id: createId("out"),
          channel: "cfo_signoff",
          recipient: "#grant-submissions",
          payload: {
            programCode: activeCall.programCode,
            signedBy: cleanName,
            maxGrantEur: budget.maxGrantCents / 100,
            privateCashOutlayEur: budget.totalPrivateCashOutlayCents / 100,
            snapshotHash,
          },
          status: "QUEUED",
          createdAt: signedAt,
        };
        return {
          ...prev,
          cfoSignOff: {
            signedBy: cleanName,
            role: cleanRole,
            signedAt,
            callId: activeCall.id,
            callTitle: activeCall.title,
            maxGrantCents: budget.maxGrantCents,
            eligibleTotalCents: budget.eligibleTotalCents,
            quarantinedTotalCents: budget.quarantinedTotalCents,
            totalPrivateCashOutlayCents: budget.totalPrivateCashOutlayCents,
            remainingDeMinimisAfterCents: remainingAfter,
            snapshotHash,
          },
          auditLog: appendAudit(
            prev.auditLog,
            `${cleanName} (${cleanRole})`,
            "CFO_BUDGET_SIGNOFF",
            `Approved ${activeCall.programCode} budget (${formatEurFromCents(budget.maxGrantCents)} grant, ${formatEurFromCents(budget.totalPrivateCashOutlayCents)} private cash).`,
            snapshotHash
          ),
          outbox: [outboxItem, ...prev.outbox.slice(0, 29)],
        };
      });

      showToast(
        "success",
        `CFO sign-off recorded (hash ${snapshotHash}). Ready for dossier export.`
      );
    },
    [activeCall, budget, deMinimis.remainingHeadroomCents, mutate, showToast]
  );

  const dispatchWebhook = useCallback(
    async (recipient = "#grant-submissions") => {
      const payload = {
        company: state.company.legalName,
        programCode: activeCall.programCode,
        overallStatus: eligibility.overallStatus,
        remainingDeMinimisEur: deMinimis.remainingHeadroomCents / 100,
        maxGrantEur: budget.maxGrantCents / 100,
        totalPrivateCashOutlayEur: budget.totalPrivateCashOutlayCents / 100,
      };

      try {
        const res = await fetch("/api/webhooks/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            webhookUrl: integrationSettings.webhookUrl.trim() || undefined,
            channel: "webhook",
            recipient,
            payload,
          }),
        });
        const data = (await res.json()) as {
          status?: OutboxItem["status"];
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          showToast("error", data.error || "Webhook dispatch rejected.");
          return;
        }

        const outboxItem: OutboxItem = {
          id: createId("out"),
          channel: "webhook",
          recipient,
          payload,
          status: data.status ?? "QUEUED",
          createdAt: new Date().toISOString(),
        };

        mutate((prev) => ({
          ...prev,
          outbox: [outboxItem, ...prev.outbox.slice(0, 29)],
          auditLog: appendAudit(
            prev.auditLog,
            "Outbox Dispatcher",
            "WEBHOOK_DISPATCHED",
            `Outbox event for ${activeCall.programCode} status: ${outboxItem.status}.`,
            outboxItem.id
          ),
        }));

        showToast(
          outboxItem.status === "DELIVERED" ? "success" : "info",
          data.message || `Webhook dispatch ${outboxItem.status.toLowerCase()}.`
        );
      } catch {
        showToast("error", "Network error dispatching webhook.");
      }
    },
    [
      activeCall.programCode,
      budget.maxGrantCents,
      budget.totalPrivateCashOutlayCents,
      deMinimis.remainingHeadroomCents,
      eligibility.overallStatus,
      integrationSettings.webhookUrl,
      mutate,
      showToast,
      state.company.legalName,
    ]
  );

  const recordAuditEvent = useCallback(
    (action: string, summary: string, targetId = "") => {
      mutate((prev) => ({
        ...prev,
        auditLog: appendAudit(prev.auditLog, "Auditor", action, summary, targetId),
      }));
    },
    [mutate]
  );

  const resetToSeed = useCallback(async () => {
    const fresh = createDefaultWorkspaceState(state.workspaceId);
    setState(fresh);
    saveLocalWorkspace(fresh);
    try {
      await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: fresh.workspaceId,
          state: fresh,
        }),
      });
    } catch {
      // Ignore network issues
    }
    showToast("info", "Workspace restored to default EU/ODA baseline.");
  }, [showToast, state.workspaceId]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      state,
      activeCall,
      deMinimis,
      budget,
      eligibility,
      persistenceMode,
      isHydrated,
      isSyncing,
      toast,
      integrationSettings,
      showToast,
      dismissToast,
      updateIntegrationSettings,
      selectCall,
      addAnalyzedCall,
      deleteCall,
      updateCallRules,
      updateCompany,
      addRelatedEnterprise,
      removeRelatedEnterprise,
      setWindowMode,
      setReferenceDate,
      toggleIncludePendingAid,
      addAidEntry,
      removeAidEntry,
      addBudgetLine,
      updateBudgetLine,
      removeBudgetLine,
      trimBudgetLineToCap,
      trimAllCappedLines,
      signOffBudget,
      dispatchWebhook,
      recordAuditEvent,
      resetToSeed,
    }),
    [
      state,
      activeCall,
      deMinimis,
      budget,
      eligibility,
      persistenceMode,
      isHydrated,
      isSyncing,
      toast,
      integrationSettings,
      showToast,
      dismissToast,
      updateIntegrationSettings,
      selectCall,
      addAnalyzedCall,
      deleteCall,
      updateCallRules,
      updateCompany,
      addRelatedEnterprise,
      removeRelatedEnterprise,
      setWindowMode,
      setReferenceDate,
      toggleIncludePendingAid,
      addAidEntry,
      removeAidEntry,
      addBudgetLine,
      updateBudgetLine,
      removeBudgetLine,
      trimBudgetLineToCap,
      trimAllCappedLines,
      signOffBudget,
      dispatchWebhook,
      recordAuditEvent,
      resetToSeed,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  }
  return ctx;
}
