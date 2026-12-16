import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertPublicHttpsWebhookUrl } from "@/lib/utils/security";

const WebhookDispatchSchema = z.object({
  webhookUrl: z.string().trim().min(8).max(500).optional(),
  channel: z.enum(["webhook", "dossier_export", "cfo_signoff"]).default("webhook"),
  recipient: z.string().trim().min(2).max(120).default("#grant-submissions"),
  payload: z.record(z.unknown()),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = WebhookDispatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Webhook dispatch payload validation failed." },
      { status: 400 }
    );
  }

  const targetUrl =
    parsed.data.webhookUrl || process.env.GRANTPILOT_OUTBOX_WEBHOOK_URL?.trim();

  if (!targetUrl) {
    return NextResponse.json({
      delivered: false,
      status: "QUEUED",
      recipient: parsed.data.recipient,
      message:
        "No outbound webhook URL configured; event recorded in the Grant Outbox ledger.",
    });
  }

  let verifiedUrl: URL;
  try {
    verifiedUrl = await assertPublicHttpsWebhookUrl(targetUrl);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Webhook URL rejected by anti-SSRF policy.",
      },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(verifiedUrl.toString(), {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "grantpilot-outbox/1.0",
      },
      body: JSON.stringify({
        source: "grantpilot",
        channel: parsed.data.channel,
        recipient: parsed.data.recipient,
        timestamp: new Date().toISOString(),
        data: parsed.data.payload,
      }),
    });

    return NextResponse.json({
      delivered: res.ok,
      status: res.ok ? "DELIVERED" : "FAILED",
      httpStatus: res.status,
      recipient: parsed.data.recipient,
    });
  } catch (err) {
    return NextResponse.json(
      {
        delivered: false,
        status: "FAILED",
        error:
          err instanceof Error
            ? err.message
            : "Outbound webhook delivery failed.",
      },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
