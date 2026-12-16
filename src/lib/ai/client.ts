import { z } from "zod";
import { verifyClausesAgainstSource } from "@/lib/domain/quote-verifier";
import type { ExtractedClause } from "@/lib/domain/types";
import {
  parseCallGuidelinesDeterministically,
  type ParsedCallPayload,
} from "./fallback";
import type { AIProviderName, ResolvedAIConfig } from "./request-config";

const LLMClauseSchema = z.object({
  topic: z.enum([
    "de_minimis",
    "sme_status",
    "nace_exclusion",
    "vat_rule",
    "cofinancing",
    "overhead_cap",
    "other",
  ]),
  summary: z.string().min(4).max(240),
  verbatimQuote: z.string().min(8).max(500),
  pageHint: z.string().max(40).optional().default("Call Text"),
  severity: z.enum(["info", "warning", "blocker"]).optional().default("info"),
});

const LLMCallPayloadSchema = z.object({
  title: z.string().min(2).max(120),
  authority: z.string().min(2).max(120),
  programCode: z.string().min(2).max(40),
  rules: z.object({
    programMaxGrantEur: z.number().min(1000).max(50_000_000),
    programMinGrantEur: z.number().min(0).max(50_000_000),
    minPrivateCofinancePct: z.number().min(0).max(95),
    vatEligible: z.boolean(),
    secondHandEligible: z.boolean(),
    maxOverheadPct: z.number().min(0).max(100),
    maxPayrollPct: z.number().min(0).max(100),
    maxConsultancyPct: z.number().min(0).max(100),
    minOperatingYears: z.number().min(0).max(25),
    allowedSmeTiers: z
      .array(z.enum(["micro", "small", "medium"]))
      .min(1)
      .max(3),
    excludedNacePrefixes: z.array(z.string().max(12)).max(20),
    deMinimisApplicable: z.boolean(),
  }),
  clauses: z.array(LLMClauseSchema).min(1).max(10),
});

export interface AnalyzedCallOutput extends ParsedCallPayload {
  source: "llm" | "deterministic";
  provider: AIProviderName;
  fallbackReason?: string;
}

function buildSystemPrompt(): string {
  return [
    "You are an EU and ODA Public Grant Compliance Auditor.",
    "Extract quantitative eligibility rules and verbatim clauses from the grant call text as strictly valid JSON (no markdown fences):",
    "{",
    '  "title": string,',
    '  "authority": string,',
    '  "programCode": string,',
    '  "rules": {',
    '    "programMaxGrantEur": number,',
    '    "programMinGrantEur": number,',
    '    "minPrivateCofinancePct": number,',
    '    "vatEligible": boolean,',
    '    "secondHandEligible": boolean,',
    '    "maxOverheadPct": number,',
    '    "maxPayrollPct": number,',
    '    "maxConsultancyPct": number,',
    '    "minOperatingYears": number,',
    '    "allowedSmeTiers": ["micro" | "small" | "medium"],',
    '    "excludedNacePrefixes": string[],',
    '    "deMinimisApplicable": boolean',
    "  },",
    '  "clauses": [{ "topic": "de_minimis"|"sme_status"|"nace_exclusion"|"vat_rule"|"cofinancing"|"overhead_cap"|"other", "summary": string, "verbatimQuote": string, "pageHint": string, "severity": "info"|"warning"|"blocker" }]',
    "}",
    "Rules:",
    "- Every verbatimQuote MUST be copied word-for-word from the call text.",
    "- Never invent excluded NACE codes or grant caps not present in the source text.",
    "- Keep all prose concise, factual, and in English.",
  ].join("\n");
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

async function callProviderJson(
  config: ResolvedAIConfig,
  rawCallText: string
): Promise<unknown> {
  if (!config.apiKey || config.provider === "deterministic") {
    throw new Error("No LLM key configured.");
  }

  const systemPrompt = buildSystemPrompt();
  const userPrompt = `Grant Call Guidelines:\n\n${rawCallText}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16_000);

  try {
    if (config.provider === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error("Empty Gemini response");
      return extractJsonObject(text);
    }

    if (config.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new Error("Empty OpenAI response");
      return extractJsonObject(text);
    }

    if (config.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-3-5-haiku-latest",
          max_tokens: 2400,
          temperature: 0.1,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const data = (await res.json()) as {
        content?: Array<{ text?: string }>;
      };
      const text = data.content?.[0]?.text;
      if (!text) throw new Error("Empty Anthropic response");
      return extractJsonObject(text);
    }

    throw new Error("Unsupported provider");
  } finally {
    clearTimeout(timeout);
  }
}

export async function analyzeGrantCallWithFallback(params: {
  rawCallText: string;
  config: ResolvedAIConfig;
  title?: string;
  authority?: string;
  programCode?: string;
  forceFallbackReason?: string;
}): Promise<AnalyzedCallOutput> {
  if (
    params.forceFallbackReason ||
    params.config.provider === "deterministic" ||
    !params.config.apiKey
  ) {
    const det = parseCallGuidelinesDeterministically(params.rawCallText, {
      title: params.title,
      authority: params.authority,
      programCode: params.programCode,
    });
    return {
      ...det,
      source: "deterministic",
      provider: "deterministic",
      fallbackReason: params.forceFallbackReason,
    };
  }

  try {
    const rawJson = await callProviderJson(params.config, params.rawCallText);
    const parsed = LLMCallPayloadSchema.parse(rawJson);

    const maxGrantCents = Math.round(parsed.rules.programMaxGrantEur * 100);
    const minGrantCents = Math.min(
      maxGrantCents,
      Math.round(parsed.rules.programMinGrantEur * 100)
    );

    const verifiedClauses: ExtractedClause[] = verifyClausesAgainstSource(
      parsed.clauses.map((c, idx) => ({
        id: `llm_clause_${idx + 1}`,
        topic: c.topic,
        summary: c.summary,
        verbatimQuote: c.verbatimQuote,
        pageHint: c.pageHint,
        verifiedInSource: false,
        severity: c.severity,
      })),
      params.rawCallText
    );

    // Ensure at least verified deterministic clauses backstop any unverified LLM output
    const hasVerified = verifiedClauses.some((c) => c.verifiedInSource);
    const det = parseCallGuidelinesDeterministically(params.rawCallText, {
      title: params.title,
      authority: params.authority,
      programCode: params.programCode,
    });

    const mergedClauses = hasVerified ? verifiedClauses : det.clauses;

    return {
      title: params.title?.trim() || parsed.title,
      authority: params.authority?.trim() || parsed.authority,
      programCode: params.programCode?.trim() || parsed.programCode,
      rules: {
        programMaxGrantCents: maxGrantCents,
        programMinGrantCents: minGrantCents,
        minPrivateCofinancePct: Math.round(parsed.rules.minPrivateCofinancePct),
        vatEligible: parsed.rules.vatEligible,
        secondHandEligible: parsed.rules.secondHandEligible,
        maxOverheadPct: Math.round(parsed.rules.maxOverheadPct),
        maxPayrollPct: Math.round(parsed.rules.maxPayrollPct),
        maxConsultancyPct: Math.round(parsed.rules.maxConsultancyPct),
        minOperatingYears: Math.round(parsed.rules.minOperatingYears),
        allowedSmeTiers: parsed.rules.allowedSmeTiers,
        excludedNacePrefixes: parsed.rules.excludedNacePrefixes,
        deMinimisApplicable: parsed.rules.deMinimisApplicable,
      },
      clauses: mergedClauses,
      source: "llm",
      provider: params.config.provider,
    };
  } catch (err) {
    const det = parseCallGuidelinesDeterministically(params.rawCallText, {
      title: params.title,
      authority: params.authority,
      programCode: params.programCode,
    });
    return {
      ...det,
      source: "deterministic",
      provider: "deterministic",
      fallbackReason:
        err instanceof Error
          ? err.message
          : "LLM extractor fell back to deterministic parser.",
    };
  }
}
