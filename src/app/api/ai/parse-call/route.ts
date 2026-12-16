import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { analyzeGrantCallWithFallback } from "@/lib/ai/client";
import { consumeAiRateLimit } from "@/lib/ai/rate-limit";
import { resolveRequestAIConfig } from "@/lib/ai/request-config";
import {
  extractCallTextFromBuffer,
  MAX_EXTRACTED_CHARS,
  MAX_UPLOAD_BYTES,
} from "@/lib/utils/file-parser";
import { getClientIpFromHeaders } from "@/lib/utils/security";

const JsonCallSchema = z.object({
  rawCallText: z.string().trim().min(40).max(MAX_EXTRACTED_CHARS),
  title: z.string().trim().max(120).optional(),
  authority: z.string().trim().max(120).optional(),
  programCode: z.string().trim().max(40).optional(),
});

export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") ?? "";
  let rawCallText = "";
  let title: string | undefined;
  let authority: string | undefined;
  let programCode: string | undefined;
  let fileType: "pdf" | "docx" | "txt" | "pasted" = "pasted";
  let truncated = false;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Unable to parse multipart upload." },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    const textField = formData.get("rawCallText");
    title = typeof formData.get("title") === "string" ? String(formData.get("title")) : undefined;
    authority =
      typeof formData.get("authority") === "string"
        ? String(formData.get("authority"))
        : undefined;
    programCode =
      typeof formData.get("programCode") === "string"
        ? String(formData.get("programCode"))
        : undefined;

    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Uploaded file exceeds 4 MB limit." },
          { status: 413 }
        );
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const extracted = await extractCallTextFromBuffer({
          fileName: file.name,
          bytes,
        });
        rawCallText = extracted.text;
        fileType = extracted.fileType;
        truncated = extracted.truncated;
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Failed to extract text from uploaded file.",
          },
          { status: 400 }
        );
      }
    } else if (typeof textField === "string" && textField.trim().length >= 40) {
      rawCallText = textField.trim().slice(0, MAX_EXTRACTED_CHARS);
      truncated = textField.trim().length > MAX_EXTRACTED_CHARS;
    } else {
      return NextResponse.json(
        { error: "Provide a valid PDF/DOCX/TXT file or at least 40 characters of call guidelines." },
        { status: 400 }
      );
    }
  } else {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    const parsed = JsonCallSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Provide at least 40 characters of grant call text (up to 25,000 characters).",
        },
        { status: 400 }
      );
    }
    rawCallText = parsed.data.rawCallText;
    title = parsed.data.title;
    authority = parsed.data.authority;
    programCode = parsed.data.programCode;
  }

  const aiConfig = resolveRequestAIConfig(req.headers);
  let forceFallbackReason: string | undefined;

  if (aiConfig.provider !== "deterministic" && aiConfig.apiKey) {
    const ip = getClientIpFromHeaders(req.headers);
    const rateStatus = await consumeAiRateLimit(ip);
    if (!rateStatus.allowed) {
      forceFallbackReason = rateStatus.reason;
    }
  }

  const analysis = await analyzeGrantCallWithFallback({
    rawCallText,
    config: aiConfig,
    title,
    authority,
    programCode,
    forceFallbackReason,
  });

  return NextResponse.json({
    ...analysis,
    rawCallText,
    fileType,
    truncated,
  });
}
