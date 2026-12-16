"use client";

import { X } from "@phosphor-icons/react";
import React, { useEffect, useRef, useState } from "react";
import type { AIProviderName } from "@/lib/ai/request-config";
import { useWorkspace } from "@/lib/storage/store";

function SettingsModalContent({ onClose }: { onClose: () => void }) {
  const { integrationSettings, updateIntegrationSettings } = useWorkspace();
  const [provider, setProvider] = useState<AIProviderName>(
    integrationSettings.provider
  );
  const [apiKey, setApiKey] = useState(integrationSettings.apiKey);
  const [webhookUrl, setWebhookUrl] = useState(integrationSettings.webhookUrl);
  const dialogRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    selectRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg rounded-lg border border-[#e2e8f0] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e2e8f0]">
          <h2
            id="settings-modal-title"
            className="font-display font-semibold text-base text-[#0f172a]"
          >
            AI Extraction & Outbox Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#475569] hover:text-[#0f172a] hover:bg-[#f1f5f9]"
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateIntegrationSettings({ provider, apiKey, webhookUrl });
            onClose();
          }}
          className="p-5 space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="ai-provider-select"
              className="block text-sm font-medium text-[#0f172a]"
            >
              Call Extractor Mode
            </label>
            <select
              ref={selectRef}
              id="ai-provider-select"
              value={provider}
              onChange={(e) => setProvider(e.target.value as AIProviderName)}
              className="w-full rounded-md border px-3 py-2 text-sm bg-white text-[#0f172a]"
            >
              <option value="deterministic">
                Deterministic Rule Engine (Zero-Key Local Parser)
              </option>
              <option value="gemini">BYOK: Google Gemini 2.5 Flash</option>
              <option value="openai">BYOK: OpenAI GPT-4o Mini</option>
              <option value="anthropic">BYOK: Anthropic Claude Haiku</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="byok-api-key"
              className="block text-sm font-medium text-[#0f172a]"
            >
              Session API Key (Optional)
            </label>
            <input
              id="byok-api-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Stored in browser sessionStorage only"
              autoComplete="off"
              className="w-full rounded-md border px-3 py-2 text-sm bg-white text-[#0f172a]"
            />
            <p className="text-xs text-[#475569]">
              Leave blank to use server keys or the deterministic call parser.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="outbox-webhook-url"
              className="block text-sm font-medium text-[#0f172a]"
            >
              Submission Outbox Webhook (HTTPS)
            </label>
            <input
              id="outbox-webhook-url"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.example.com/services/..."
              className="w-full rounded-md border px-3 py-2 text-sm bg-white text-[#0f172a]"
            />
            <p className="text-xs text-[#475569]">
              Public HTTPS endpoints only; private and loopback networks are blocked.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
            <button
              type="button"
              onClick={onClose}
              className="no-wrap-control px-4 py-2 rounded-md border border-[#cbd5e1] text-sm font-medium text-[#334155] hover:bg-[#f8fafc]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="no-wrap-control px-4 py-2 rounded-md bg-[#1e3a8a] text-sm font-medium text-white hover:bg-[#1e40af]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;
  return <SettingsModalContent onClose={onClose} />;
}
