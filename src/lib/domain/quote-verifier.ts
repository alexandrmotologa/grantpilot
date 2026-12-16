import type { ExtractedClause } from "./types";

export function normalizeForQuoteMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^a-z0-9€%.,:/+\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function verifyVerbatimQuote(quote: string, sourceText: string): boolean {
  const normalizedQuote = normalizeForQuoteMatch(quote);
  if (normalizedQuote.length < 8) {
    return false;
  }
  const normalizedSource = normalizeForQuoteMatch(sourceText);
  if (!normalizedSource) {
    return false;
  }
  return normalizedSource.includes(normalizedQuote);
}

export function verifyClausesAgainstSource(
  clauses: ExtractedClause[],
  sourceText: string
): ExtractedClause[] {
  return clauses.map((clause) => ({
    ...clause,
    verifiedInSource: verifyVerbatimQuote(clause.verbatimQuote, sourceText),
  }));
}
