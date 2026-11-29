import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { getServerSupabaseClient } from "@/lib/supabase-server";

export type AttemptStatus = {
  remaining: number;
  retryAfterSeconds: number;
};

type AttemptResult = {
  allowed: boolean;
  remaining: number;
  retry_after_seconds: number;
};

export const ATTEMPT_LIMIT_MESSAGE = "Batas percobaan tercapai.";

export async function takeAuthAttempt(flow: "login" | "signup" | "public" | "password-reset-request" | "password-reset-consume") {
  const requestHeaders = await headers();
  const clientIp = process.env.VERCEL === "1"
    ? requestHeaders.get("x-vercel-forwarded-for")?.trim()
    : undefined;
  const source = clientIp && isIP(clientIp) ? clientIp : "shared";
  const bucket = createHash("sha256").update(`${flow}:${source}`).digest("hex");

  const { data, error } = await getServerSupabaseClient()
    .rpc("take_auth_attempt", { p_bucket: bucket } as never)
    .single<AttemptResult>();
  if (error || !data) {
    throw new Error("Pemeriksaan batas percobaan gagal. Coba lagi nanti.");
  }

  return {
    allowed: data.allowed,
    attempt: {
      remaining: data.remaining,
      retryAfterSeconds: data.retry_after_seconds,
    } satisfies AttemptStatus,
  };
}
