import mammoth from "mammoth";
import { extractText } from "unpdf";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_EXTRACTED_CHARS = 25_000;

export interface ParsedCallUpload {
  text: string;
  fileType: "pdf" | "docx" | "txt";
  truncated: boolean;
  originalCharCount: number;
}

function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

function hasZipMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  return (
    bytes[0] === 0x50 && // P
    bytes[1] === 0x4b && // K
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  );
}

function normalizeExtractedText(raw: string): {
  text: string;
  truncated: boolean;
  originalCharCount: number;
} {
  const cleaned = raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleaned) {
    throw new Error("The uploaded file contains no readable text.");
  }

  const originalCharCount = cleaned.length;
  const truncated = originalCharCount > MAX_EXTRACTED_CHARS;
  return {
    text: truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned,
    truncated,
    originalCharCount,
  };
}

export async function extractCallTextFromBuffer(params: {
  fileName: string;
  bytes: Uint8Array;
}): Promise<ParsedCallUpload> {
  const { fileName, bytes } = params;
  if (bytes.byteLength === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("File exceeds the 4 MB upload size limit.");
  }

  const lower = fileName.toLowerCase();

  if (lower.endsWith(".pdf")) {
    if (!hasPdfMagicBytes(bytes)) {
      throw new Error("Invalid PDF signature. Please upload a valid PDF document.");
    }
    const pdfRes = await extractText(bytes, { mergePages: true });
    const raw = Array.isArray(pdfRes.text)
      ? pdfRes.text.join("\n")
      : String(pdfRes.text ?? "");
    const normalized = normalizeExtractedText(raw);
    return { ...normalized, fileType: "pdf" };
  }

  if (lower.endsWith(".docx")) {
    if (!hasZipMagicBytes(bytes)) {
      throw new Error("Invalid DOCX archive signature.");
    }
    const docxRes = await mammoth.extractRawText({
      buffer: Buffer.from(bytes),
    });
    const normalized = normalizeExtractedText(docxRes.value ?? "");
    return { ...normalized, fileType: "docx" };
  }

  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let decoded = "";
    try {
      decoded = decoder.decode(bytes);
    } catch {
      throw new Error("Text file must be valid UTF-8 encoding.");
    }
    const normalized = normalizeExtractedText(decoded);
    return { ...normalized, fileType: "txt" };
  }

  throw new Error(
    "Unsupported file format. Accepted formats: .pdf, .docx, .txt, .md (up to 4 MB)."
  );
}
