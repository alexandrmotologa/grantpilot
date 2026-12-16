import { createDefaultWorkspaceState } from "@/lib/data/seed";
import type { WorkspaceState } from "@/lib/domain/types";

const STORAGE_KEY = "grantpilot.workspace.v1";

export function getOrCreateSessionWorkspaceId(): string {
  if (typeof window === "undefined") return "default-workspace";
  const key = "grantpilot.workspace.id";
  const existing = window.localStorage.getItem(key);
  if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
    return existing;
  }
  const generated = `ws_${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(key, generated);
  return generated;
}

export function loadLocalWorkspace(workspaceId: string): WorkspaceState {
  if (typeof window === "undefined") {
    return createDefaultWorkspaceState(workspaceId);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultWorkspaceState(workspaceId);
    }
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.calls) ||
      parsed.calls.length === 0 ||
      !parsed.company
    ) {
      return createDefaultWorkspaceState(workspaceId);
    }
    return {
      ...createDefaultWorkspaceState(workspaceId),
      ...parsed,
      workspaceId,
    };
  } catch {
    return createDefaultWorkspaceState(workspaceId);
  }
}

export function saveLocalWorkspace(state: WorkspaceState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues cleanly
  }
}
