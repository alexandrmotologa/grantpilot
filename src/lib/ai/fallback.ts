import { verifyClausesAgainstSource } from "@/lib/domain/quote-verifier";
import type { ExtractedClause, GrantCallRules, SmeTier } from "@/lib/domain/types";

export interface ParsedCallPayload {
  title: string;
  authority: string;
  programCode: string;
  rules: GrantCallRules;
  clauses: ExtractedClause[];
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
}

function parseMoneyAmountCents(snippet: string): number | null {
  const match = /(?:EUR|€)\s*([\d.,]+)\s*(k|m)?|([\d.,]+)\s*(k|m)?\s*(?:EUR|€)/i.exec(
    snippet
  );
  if (!match) return null;
  const rawNum = match[1] ?? match[3] ?? "";
  const suffix = (match[2] ?? match[4] ?? "").toLowerCase();
  const normalized = rawNum.replace(/,/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "");
  const val = Number(normalized);
  if (!Number.isFinite(val) || val <= 0) return null;
  const multiplier = suffix === "m" ? 1_000_000 : suffix === "k" ? 1_000 : 1;
  return Math.round(val * multiplier * 100);
}

function findSentenceMatching(
  sentences: string[],
  pattern: RegExp
): string | null {
  return sentences.find((s) => pattern.test(s)) ?? null;
}

function extractLabeledMoneyCents(text: string, labelPattern: RegExp): number | null {
  const m = labelPattern.exec(text);
  if (!m) return null;
  const slice = text.slice(m.index, m.index + 80);
  return parseMoneyAmountCents(slice);
}

function extractPercent(text: string, pattern: RegExp): number | null {
  const m = pattern.exec(text);
  if (!m) return null;
  const num = Number(m[1] ?? m[2]);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return Math.round(num);
}

function extractExcludedNaceCodes(sentences: string[]): string[] {
  const naceSentences = sentences.filter((s) =>
    /(nace|caem|excluded|ineligible|shall not support)/i.test(s)
  );
  const codes = new Set<string>();
  for (const s of naceSentences) {
    if (!/(excluded|ineligible|shall not|prohibited|restricted)/i.test(s)) {
      continue;
    }
    if (
      !/(nace|caem|sector|division|activities|production|manufacture|mining|extraction|gambling|retail|brokerage|forestry|financial|tobacco)/i.test(
        s
      )
    ) {
      continue;
    }

    const sanitized = s
      .replace(/^(?:article|section|clause)\s+\d+(?:\.\d+)?\b/i, " ")
      .replace(/^\d+\.\d+\s+/, " ")
      .replace(/\b(?:19|20)\d{2}\/\d{2,4}(?:\/[A-Za-z]+)?\b/g, " ")
      .replace(/\b\d+(?:[.,]\d+)?\s*%/g, " ")
      .replace(/\b\d+(?:[.,]\d+)?\s+(?:percent|years?|yrs?|months?|days?)\b/gi, " ")
      .replace(/(?:EUR|€)\s*[\d.,]+/gi, " ");

    const matches = sanitized.match(/\b\d{2}(?:\.\d{1,2})?\b/g) ?? [];
    for (const code of matches) {
      codes.add(code);
    }
  }
  return Array.from(codes).slice(0, 12);
}

export function parseCallGuidelinesDeterministically(
  rawCallText: string,
  overrides?: {
    title?: string;
    authority?: string;
    programCode?: string;
  }
): ParsedCallPayload {
  const text = rawCallText.trim();
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const sentences = splitSentences(text);

  const detectedCode =
    overrides?.programCode?.trim() ||
    /\b([A-Z]{2,8}-[A-Z0-9-]{2,14})\b/.exec(text)?.[1] ||
    "CALL-2026";

  const detectedTitle =
    overrides?.title?.trim() ||
    (lines[0]?.replace(/\s*\([^)]+\)\s*$/, "").slice(0, 96) || "Custom Grant Call");

  const authorityLine = lines.find((l) => /authority|directorate|fund|ministry|oda/i.test(l));
  const detectedAuthority =
    overrides?.authority?.trim() ||
    authorityLine?.replace(/^managing authority:\s*/i, "").slice(0, 96) ||
    "Public Managing Authority";

  // Grant max/min extraction
  const maxGrantSentence =
    findSentenceMatching(sentences, /(maximum|ceiling|max)\s+(?:non-repayable\s+)?grant|grant\s+(?:award\s+)?ceiling/i) ??
    findSentenceMatching(sentences, /(?:EUR|€)\s*[\d.,]+/i);

  const programMaxGrantCents =
    extractLabeledMoneyCents(
      text,
      /(?:maximum|ceiling|max)\s+(?:non-repayable\s+)?grant|grant\s+(?:award\s+)?ceiling/i
    ) ||
    (maxGrantSentence && parseMoneyAmountCents(maxGrantSentence)) ||
    15_000_000;
  const programMinGrantCents =
    extractLabeledMoneyCents(
      text,
      /minimum\s+(?:eligible\s+)?grant(?:\s+threshold)?|min(?:imum)?\s+grant\s+threshold|\(minimum\b/i
    ) || 1_500_000;

  // Co-financing & intensity
  let minPrivateCofinancePct =
    extractPercent(
      text,
      /(?:at least|minimum(?:\s+private)?)\s+(\d{1,2})\s*%\s*(?:private\s+)?co-?financing/i
    ) ??
    extractPercent(text, /co-?financing(?:\s+contribution)?\s+(?:is|of)\s+(\d{1,2})\s*%/i);

  if (minPrivateCofinancePct === null) {
    const intensityPct = extractPercent(
      text,
      /(?:maximum\s+(?:public\s+funding\s+|grant\s+)?)intensity(?:\s+is|\s+of)?\s+(\d{1,2})\s*%/i
    );
    minPrivateCofinancePct = intensityPct !== null ? Math.max(0, 100 - intensityPct) : 30;
  }

  // VAT & Second-hand rules
  const vatSentence = findSentenceMatching(sentences, /\bvat\b|value added tax/i);
  const vatEligible = vatSentence
    ? !/(ineligible|not eligible|excluded|borne exclusively|private working capital)/i.test(
        vatSentence
      )
    : false;

  const secondHandSentence = findSentenceMatching(
    sentences,
    /second-hand|refurbished|used equipment/i
  );
  const secondHandEligible = secondHandSentence
    ? /(permitted|eligible)/i.test(secondHandSentence) &&
      !/ineligible|excluded/i.test(secondHandSentence)
    : false;

  // Category caps
  const maxOverheadPct =
    extractPercent(
      text,
      /(?:indirect(?:\s+administrative)?\s+)?overhead(?:\s+is)?\s+capped\s+at\s+(\d{1,2})\s*%/i
    ) ?? 15;
  const maxPayrollPct =
    extractPercent(
      text,
      /(?:project(?:\s+engineering)?\s+)?payroll(?:\s+is)?\s+capped\s+at\s+(\d{1,2})\s*%/i
    ) ?? 45;
  const maxConsultancyPct =
    extractPercent(
      text,
      /(?:external(?:\s+technical)?\s+)?consultancy(?:\s+is)?\s+capped\s+at\s+(\d{1,2})\s*%/i
    ) ?? 20;

  const yearsMatch = /(?:at least|minimum)\s+(\d{1,2})\s+(?:full\s+)?(?:operating\s+)?(?:fiscal\s+)?years?/i.exec(
    text
  );
  const minOperatingYears = yearsMatch ? Math.max(0, Number(yearsMatch[1])) : 1;

  // SME tiers
  const allowedSmeTiers: Array<Exclude<SmeTier, "non_sme">> = [];
  if (/\bmicro\b/i.test(text)) allowedSmeTiers.push("micro");
  if (/\bsmall\b/i.test(text)) allowedSmeTiers.push("small");
  if (/\bmedium\b/i.test(text) && !/micro and small enterprises/i.test(text)) {
    allowedSmeTiers.push("medium");
  }
  if (allowedSmeTiers.length === 0) {
    allowedSmeTiers.push("micro", "small", "medium");
  }

  const deMinimisApplicable =
    !/exempt\s+from\s+(?:the\s+)?(?:eur\s*300[,.]?000\s+)?de\s+minimis/i.test(text) &&
    !/gber.*exempt/i.test(text);

  const excludedNacePrefixes = extractExcludedNaceCodes(sentences);

  const candidateClauses: Array<Omit<ExtractedClause, "verifiedInSource">> = [];

  const dmSentence = findSentenceMatching(sentences, /de\s+minimis|gber/i);
  if (dmSentence) {
    candidateClauses.push({
      id: "det_clause_dm",
      topic: "de_minimis",
      summary: deMinimisApplicable
        ? "EU Regulation 2023/2831 rolling 3-year EUR 300,000 De Minimis cap applies"
        : "GBER exemption applies (De Minimis EUR 300,000 cap not consumed)",
      verbatimQuote: dmSentence,
      pageHint: "Parsed Rule",
      severity: deMinimisApplicable ? "warning" : "info",
    });
  }

  const cofinSentence = findSentenceMatching(sentences, /co-?financing|intensity/i);
  if (cofinSentence) {
    candidateClauses.push({
      id: "det_clause_cofin",
      topic: "cofinancing",
      summary: `Minimum ${minPrivateCofinancePct}% private co-financing required`,
      verbatimQuote: cofinSentence,
      pageHint: "Parsed Rule",
      severity: "info",
    });
  }

  if (vatSentence) {
    candidateClauses.push({
      id: "det_clause_vat",
      topic: "vat_rule",
      summary: vatEligible
        ? "VAT may be eligible under call rules"
        : "Recoverable VAT is ineligible and quarantined from grant reimbursement",
      verbatimQuote: vatSentence,
      pageHint: "Parsed Rule",
      severity: vatEligible ? "info" : "warning",
    });
  }

  const naceSentence = findSentenceMatching(
    sentences,
    /(?:excluded|ineligible|shall not support).*(?:nace|caem|sector|agriculture|mining)/i
  );
  if (naceSentence) {
    candidateClauses.push({
      id: "det_clause_nace",
      topic: "nace_exclusion",
      summary: `Excluded NACE/CAEM sectors: ${excludedNacePrefixes.join(", ") || "See clause"}`,
      verbatimQuote: naceSentence,
      pageHint: "Parsed Rule",
      severity: "blocker",
    });
  }

  const overheadSentence = findSentenceMatching(sentences, /overhead|payroll|consultancy/i);
  if (overheadSentence) {
    candidateClauses.push({
      id: "det_clause_caps",
      topic: "overhead_cap",
      summary: `Cost caps: ${maxOverheadPct}% overhead, ${maxPayrollPct}% payroll, ${maxConsultancyPct}% consultancy`,
      verbatimQuote: overheadSentence,
      pageHint: "Parsed Rule",
      severity: "info",
    });
  }

  if (candidateClauses.length === 0 && sentences[0]) {
    candidateClauses.push({
      id: "det_clause_general",
      topic: "other",
      summary: "Primary call scope statement extracted from document",
      verbatimQuote: sentences[0],
      pageHint: "Parsed Rule",
      severity: "info",
    });
  }

  const verifiedClauses = verifyClausesAgainstSource(
    candidateClauses.map((c) => ({ ...c, verifiedInSource: false })),
    text
  );

  return {
    title: detectedTitle,
    authority: detectedAuthority,
    programCode: detectedCode,
    rules: {
      programMaxGrantCents,
      programMinGrantCents: Math.min(programMinGrantCents, programMaxGrantCents),
      minPrivateCofinancePct,
      vatEligible,
      secondHandEligible,
      maxOverheadPct,
      maxPayrollPct,
      maxConsultancyPct,
      minOperatingYears,
      allowedSmeTiers,
      excludedNacePrefixes,
      deMinimisApplicable,
    },
    clauses: verifiedClauses,
  };
}
