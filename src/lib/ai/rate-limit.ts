import { hashIpForRateLimit } from "@/lib/utils/security";

export interface RateLimitStatus {
  allowed: boolean;
  reason?: string;
  remainingBurst: number;
  remainingDaily: number;
}

const BURST_WINDOW_MS = 2 * 60 * 1000;
const BURST_LIMIT = 5;
const DAILY_IP_LIMIT = 25;
const DAILY_GLOBAL_LIMIT = 120;

const inMemoryCounters = new Map<string, number>();

function getSupabaseEnv(): {
  url: string;
  apiKey: string;
  serverSecret: string;
} | null {
  const url = process.env.SUPABASE_URL?.trim();
  const apiKey = process.env.SUPABASE_API_KEY?.trim();
  const serverSecret = process.env.GRANTPILOT_SERVER_DB_SECRET?.trim();
  if (!url || !apiKey || !serverSecret) return null;
  return { url: url.replace(/\/+$/, ""), apiKey, serverSecret };
}

async function readAndIncrementSupabaseCounter(
  key: string,
  windowStart: number
): Promise<number | null> {
  const env = getSupabaseEnv();
  if (!env) return null;

  const headers: HeadersInit = {
    "Content-Type": "application/json",
    apikey: env.apiKey,
    Authorization: `Bearer ${env.apiKey}`,
    "x-grantpilot-server-secret": env.serverSecret,
  };

  try {
    const getRes = await fetch(
      `${env.url}/rest/v1/grantpilot_rate_limits?ip=eq.${encodeURIComponent(key)}&window_start=eq.${windowStart}&limit=1`,
      { headers, cache: "no-store" }
    );
    if (!getRes.ok) return null;
    const rows = (await getRes.json()) as Array<{ count: number }>;
    const current = rows[0]?.count ?? 0;
    const next = current + 1;

    await fetch(`${env.url}/rest/v1/grantpilot_rate_limits`, {
      method: "POST",
      headers: {
        ...headers,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        ip: key,
        window_start: windowStart,
        count: next,
      }),
    });
    return next;
  } catch {
    return null;
  }
}

function incrementMemoryCounter(key: string, windowStart: number): number {
  const mapKey = `${key}:${windowStart}`;
  const next = (inMemoryCounters.get(mapKey) ?? 0) + 1;
  inMemoryCounters.set(mapKey, next);
  if (inMemoryCounters.size > 2000) {
    inMemoryCounters.clear();
  }
  return next;
}

export async function consumeAiRateLimit(rawIp: string): Promise<RateLimitStatus> {
  const now = Date.now();
  const burstWindow = Math.floor(now / BURST_WINDOW_MS);
  const dayWindow = Math.floor(now / (24 * 60 * 60 * 1000));
  const hashedIp = hashIpForRateLimit(rawIp);

  const [burstCount, ipDayCount, globalDayCount] = await Promise.all([
    readAndIncrementSupabaseCounter(`burst:${hashedIp}`, burstWindow).then(
      (v) => v ?? incrementMemoryCounter(`burst:${hashedIp}`, burstWindow)
    ),
    readAndIncrementSupabaseCounter(`day:${hashedIp}`, dayWindow).then(
      (v) => v ?? incrementMemoryCounter(`day:${hashedIp}`, dayWindow)
    ),
    readAndIncrementSupabaseCounter("day:global", dayWindow).then(
      (v) => v ?? incrementMemoryCounter("day:global", dayWindow)
    ),
  ]);

  if (globalDayCount > DAILY_GLOBAL_LIMIT) {
    return {
      allowed: false,
      reason: "Daily global AI extraction quota reached. Using deterministic parser.",
      remainingBurst: 0,
      remainingDaily: 0,
    };
  }

  if (ipDayCount > DAILY_IP_LIMIT) {
    return {
      allowed: false,
      reason: "Daily per-IP AI extraction quota reached (25/day). Using deterministic parser.",
      remainingBurst: 0,
      remainingDaily: 0,
    };
  }

  if (burstCount > BURST_LIMIT) {
    return {
      allowed: false,
      reason: "Burst rate limit reached (5 extractions per 2 minutes). Using deterministic parser.",
      remainingBurst: 0,
      remainingDaily: Math.max(0, DAILY_IP_LIMIT - ipDayCount),
    };
  }

  return {
    allowed: true,
    remainingBurst: Math.max(0, BURST_LIMIT - burstCount),
    remainingDaily: Math.max(0, DAILY_IP_LIMIT - ipDayCount),
  };
}
