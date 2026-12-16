import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createDefaultWorkspaceState } from "@/lib/data/seed";
import type { WorkspaceState } from "@/lib/domain/types";
import {
  isSupabaseConfigured,
  loadWorkspaceFromSupabase,
  saveWorkspaceToSupabase,
} from "@/lib/storage/supabase-server";

const WorkspaceIdSchema = z
  .string()
  .trim()
  .min(4)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

const SaveBodySchema = z.object({
  workspaceId: WorkspaceIdSchema,
  state: z.object({
    workspaceId: WorkspaceIdSchema,
    version: z.number().int().min(1),
    activeCallId: z.string().min(1).max(80),
    windowMode: z.enum(["trailing_3x365", "three_fiscal_years"]),
    referenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    includePendingAid: z.boolean(),
    company: z.record(z.unknown()),
    calls: z.array(z.record(z.unknown())).min(1).max(30),
    aidLedger: z.array(z.record(z.unknown())).max(100),
    budgetLines: z.array(z.record(z.unknown())).max(100),
    cfoSignOff: z.record(z.unknown()).nullable(),
    auditLog: z.array(z.record(z.unknown())).max(100),
    outbox: z.array(z.record(z.unknown())).max(100),
  }),
});

export async function GET(req: NextRequest) {
  const rawId = req.nextUrl.searchParams.get("workspaceId") ?? "default-workspace";
  const parsedId = WorkspaceIdSchema.safeParse(rawId);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid workspaceId format." },
      { status: 400 }
    );
  }

  const workspaceId = parsedId.data;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      source: "local",
      supabaseConfigured: false,
      state: createDefaultWorkspaceState(workspaceId),
    });
  }

  const existing = await loadWorkspaceFromSupabase(workspaceId);
  if (existing) {
    return NextResponse.json({
      source: "supabase",
      supabaseConfigured: true,
      state: existing,
    });
  }

  const seeded = createDefaultWorkspaceState(workspaceId);
  await saveWorkspaceToSupabase(seeded);
  return NextResponse.json({
    source: "supabase",
    supabaseConfigured: true,
    state: seeded,
  });
}

export async function PUT(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = SaveBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Workspace payload validation failed." },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      saved: false,
      source: "local",
      message: "Supabase not configured; saved locally in browser storage.",
    });
  }

  const ok = await saveWorkspaceToSupabase(
    parsed.data.state as unknown as WorkspaceState
  );
  return NextResponse.json({
    saved: ok,
    source: ok ? "supabase" : "local",
  });
}
