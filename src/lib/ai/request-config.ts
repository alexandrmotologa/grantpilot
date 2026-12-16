export type AIProviderName = "gemini" | "openai" | "anthropic" | "deterministic";

export interface ResolvedAIConfig {
  provider: AIProviderName;
  apiKey: string | null;
  mode: "server" | "byok" | "deterministic";
}

export function resolveRequestAIConfig(headers?: Headers): ResolvedAIConfig {
  const byokProvider = headers?.get("x-grantpilot-ai-provider")?.trim().toLowerCase();
  const byokKey = headers?.get("x-grantpilot-api-key")?.trim();

  if (
    byokKey &&
    byokKey.length >= 10 &&
    (byokProvider === "gemini" || byokProvider === "openai" || byokProvider === "anthropic")
  ) {
    return {
      provider: byokProvider,
      apiKey: byokKey,
      mode: "byok",
    };
  }

  const configured = (process.env.GRANTPILOT_AI_PROVIDER ?? "auto").trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || null;
  const openaiKey = process.env.OPENAI_API_KEY?.trim() || null;
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim() || null;

  if (configured === "deterministic") {
    return { provider: "deterministic", apiKey: null, mode: "deterministic" };
  }
  if (configured === "gemini" && geminiKey) {
    return { provider: "gemini", apiKey: geminiKey, mode: "server" };
  }
  if (configured === "openai" && openaiKey) {
    return { provider: "openai", apiKey: openaiKey, mode: "server" };
  }
  if (configured === "anthropic" && anthropicKey) {
    return { provider: "anthropic", apiKey: anthropicKey, mode: "server" };
  }

  if (configured === "auto") {
    if (geminiKey) return { provider: "gemini", apiKey: geminiKey, mode: "server" };
    if (openaiKey) return { provider: "openai", apiKey: openaiKey, mode: "server" };
    if (anthropicKey) return { provider: "anthropic", apiKey: anthropicKey, mode: "server" };
  }

  return { provider: "deterministic", apiKey: null, mode: "deterministic" };
}
