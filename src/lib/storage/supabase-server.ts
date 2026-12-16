import { createDefaultWorkspaceState } from "@/lib/data/seed";
import type { WorkspaceState } from "@/lib/domain/types";

function getSupabaseEnv(): {
  url: string;
  apiKey: string;
  serverSecret: string;
} | null {
  const url = process.env.SUPABASE_URL?.trim();
  const apiKey = process.env.SUPABASE_API_KEY?.trim();
  const serverSecret = process.env.GRANTPILOT_SERVER_DB_SECRET?.trim();
  if (!url || !apiKey || !serverSecret) {
    return null;
  }
  return { url: url.replace(/\/+$/, ""), apiKey, serverSecret };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

function buildHeaders(env: { apiKey: string; serverSecret: string }): HeadersInit {
  return {
    "Content-Type": "application/json",
    apikey: env.apiKey,
    Authorization: `Bearer ${env.apiKey}`,
    "x-grantpilot-server-secret": env.serverSecret,
    Prefer: "resolution=merge-duplicates,return=representation",
  };
}

export async function loadWorkspaceFromSupabase(
  workspaceId: string
): Promise<WorkspaceState | null> {
  const env = getSupabaseEnv();
  if (!env) return null;

  const headers = buildHeaders(env);
  const wsRes = await fetch(
    `${env.url}/rest/v1/grantpilot_workspaces?id=eq.${encodeURIComponent(workspaceId)}&limit=1`,
    { headers, cache: "no-store" }
  );
  if (!wsRes.ok) return null;

  const wsRows = (await wsRes.json()) as Array<{
    id: string;
    version: number;
    active_call_id?: string | null;
    window_mode?: WorkspaceState["windowMode"];
    company_profile: WorkspaceState["company"];
    budget_lines: WorkspaceState["budgetLines"];
    cfo_signoff?: WorkspaceState["cfoSignOff"];
  }>;

  const ws = wsRows[0];
  if (!ws) return null;

  const [callsRes, ledgerRes, auditRes, outboxRes] = await Promise.all([
    fetch(
      `${env.url}/rest/v1/grantpilot_calls?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=created_at.desc`,
      { headers, cache: "no-store" }
    ),
    fetch(
      `${env.url}/rest/v1/grantpilot_aid_ledger?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=award_date.desc`,
      { headers, cache: "no-store" }
    ),
    fetch(
      `${env.url}/rest/v1/grantpilot_audit_log?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=created_at.desc&limit=50`,
      { headers, cache: "no-store" }
    ),
    fetch(
      `${env.url}/rest/v1/grantpilot_outbox?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=created_at.desc&limit=50`,
      { headers, cache: "no-store" }
    ),
  ]);

  const callsRaw = callsRes.ok
    ? ((await callsRes.json()) as Array<Record<string, unknown>>)
    : [];
  const ledgerRaw = ledgerRes.ok
    ? ((await ledgerRes.json()) as Array<Record<string, unknown>>)
    : [];
  const auditRaw = auditRes.ok
    ? ((await auditRes.json()) as Array<Record<string, unknown>>)
    : [];
  const outboxRaw = outboxRes.ok
    ? ((await outboxRes.json()) as Array<Record<string, unknown>>)
    : [];

  const fallback = createDefaultWorkspaceState(workspaceId);

  const calls: WorkspaceState["calls"] =
    callsRaw.length > 0
      ? callsRaw.map((row) => ({
          id: String(row.id),
          title: String(row.title),
          authority: String(row.authority),
          programCode: String(row.program_code),
          rawCallText: String(row.raw_call_text),
          rules: row.rules as WorkspaceState["calls"][number]["rules"],
          clauses: row.clauses as WorkspaceState["calls"][number]["clauses"],
          analysisSource:
            row.analysis_source === "llm" ? "llm" : "deterministic",
          analysisProvider: String(row.analysis_provider ?? "deterministic"),
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        }))
      : fallback.calls;

  const aidLedger: WorkspaceState["aidLedger"] = ledgerRaw.map((row) => ({
    id: String(row.id),
    programName: String(row.program_name),
    authority: String(row.authority),
    entityName: String(row.entity_name),
    entityScope: String(
      row.entity_scope
    ) as WorkspaceState["aidLedger"][number]["entityScope"],
    awardDate: String(row.award_date),
    amountCents: Number(row.amount_cents ?? 0),
    status: String(row.status) as WorkspaceState["aidLedger"][number]["status"],
    referenceNumber: String(row.reference_number ?? ""),
  }));

  const activeCallId =
    ws.active_call_id && calls.some((c) => c.id === ws.active_call_id)
      ? ws.active_call_id
      : calls[0].id;

  return {
    workspaceId: ws.id,
    version: ws.version,
    activeCallId,
    windowMode: ws.window_mode ?? "trailing_3x365",
    referenceDate: fallback.referenceDate,
    includePendingAid: false,
    company: ws.company_profile,
    calls,
    aidLedger,
    budgetLines: ws.budget_lines,
    cfoSignOff: ws.cfo_signoff ?? null,
    auditLog: auditRaw.map((a) => ({
      id: String(a.id),
      actor: String(a.actor),
      action: String(a.action),
      targetId: String(a.target_id ?? ""),
      summary: String(a.summary),
      createdAt: String(a.created_at),
    })),
    outbox: outboxRaw.map((o) => ({
      id: String(o.id),
      channel: String(o.channel) as WorkspaceState["outbox"][number]["channel"],
      recipient: String(o.recipient),
      payload: (o.payload ?? {}) as Record<string, unknown>,
      status: String(o.status) as WorkspaceState["outbox"][number]["status"],
      createdAt: String(o.created_at),
    })),
  };
}

export async function saveWorkspaceToSupabase(
  state: WorkspaceState
): Promise<boolean> {
  const env = getSupabaseEnv();
  if (!env) return false;

  const headers = buildHeaders(env);
  const wsRes = await fetch(`${env.url}/rest/v1/grantpilot_workspaces`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      id: state.workspaceId,
      version: state.version,
      active_call_id: state.activeCallId,
      window_mode: state.windowMode,
      company_profile: state.company,
      budget_lines: state.budgetLines,
      cfo_signoff: state.cfoSignOff,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!wsRes.ok) return false;

  if (state.calls.length > 0) {
    const keepIds = state.calls.map((c) => encodeURIComponent(c.id)).join(",");
    await fetch(
      `${env.url}/rest/v1/grantpilot_calls?workspace_id=eq.${encodeURIComponent(state.workspaceId)}&id=not.in.(${keepIds})`,
      { method: "DELETE", headers }
    );
    await fetch(`${env.url}/rest/v1/grantpilot_calls`, {
      method: "POST",
      headers,
      body: JSON.stringify(
        state.calls.map((c) => ({
          id: c.id,
          workspace_id: state.workspaceId,
          title: c.title,
          authority: c.authority,
          program_code: c.programCode,
          raw_call_text: c.rawCallText,
          rules: c.rules,
          clauses: c.clauses,
          analysis_source: c.analysisSource,
          analysis_provider: c.analysisProvider,
          created_at: c.createdAt,
          updated_at: c.updatedAt,
        }))
      ),
    });
  }

  await fetch(
    `${env.url}/rest/v1/grantpilot_aid_ledger?workspace_id=eq.${encodeURIComponent(state.workspaceId)}`,
    { method: "DELETE", headers }
  );
  if (state.aidLedger.length > 0) {
    await fetch(`${env.url}/rest/v1/grantpilot_aid_ledger`, {
      method: "POST",
      headers,
      body: JSON.stringify(
        state.aidLedger.map((entry) => ({
          id: entry.id,
          workspace_id: state.workspaceId,
          program_name: entry.programName,
          authority: entry.authority,
          entity_name: entry.entityName,
          entity_scope: entry.entityScope,
          award_date: entry.awardDate,
          amount_cents: entry.amountCents,
          status: entry.status,
          reference_number: entry.referenceNumber,
          updated_at: new Date().toISOString(),
        }))
      ),
    });
  }

  if (state.auditLog.length > 0) {
    await fetch(`${env.url}/rest/v1/grantpilot_audit_log`, {
      method: "POST",
      headers,
      body: JSON.stringify(
        state.auditLog.slice(0, 30).map((a) => ({
          id: a.id,
          workspace_id: state.workspaceId,
          actor: a.actor,
          action: a.action,
          target_id: a.targetId,
          summary: a.summary,
          created_at: a.createdAt,
        }))
      ),
    });
  }

  if (state.outbox.length > 0) {
    await fetch(`${env.url}/rest/v1/grantpilot_outbox`, {
      method: "POST",
      headers,
      body: JSON.stringify(
        state.outbox.slice(0, 30).map((o) => ({
          id: o.id,
          workspace_id: state.workspaceId,
          channel: o.channel,
          recipient: o.recipient,
          payload: o.payload,
          status: o.status,
          created_at: o.createdAt,
        }))
      ),
    });
  }

  return true;
}
