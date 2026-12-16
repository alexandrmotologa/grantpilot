import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createDefaultWorkspaceState } from "@/lib/data/seed";
import { WorkspaceIdSchema, WorkspaceStateSchema } from "@/lib/domain/schemas";
import type { WorkspaceState } from "@/lib/domain/types";
import {
  isSupabaseConfigured,
  loadWorkspaceFromSupabase,
  saveWorkspaceToSupabase,
} from "@/lib/storage/supabase-server";

const SaveBodySchema = z
  .object({
    workspaceId: WorkspaceIdSchema,
    state: WorkspaceStateSchema,
  })
  .refine((data) => data.workspaceId === data.state.workspaceId, {
    message: "workspaceId mismatch between body and state.",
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
      {
        error: "Workspace payload validation failed.",
        details: parsed.error.issues.slice(0, 5).map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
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
    parsed.data.state as WorkspaceState
  );
  return NextResponse.json({
    saved: ok,
    source: ok ? "supabase" : "local",
  });
}
