import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/storage/supabase-server";

export async function GET() {
  const aiProviders = {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
  };

  return NextResponse.json({
    ok: true,
    service: "grantpilot",
    supabaseConfigured: isSupabaseConfigured(),
    aiServerConfigured:
      aiProviders.gemini || aiProviders.openai || aiProviders.anthropic,
    deterministicFallbackAvailable: true,
    timestamp: new Date().toISOString(),
  });
}
