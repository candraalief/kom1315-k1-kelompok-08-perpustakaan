import { createHash, randomBytes } from "node:crypto";
import { getServerSupabaseClient } from "@/lib/supabase-server";
import { cookies } from "next/headers";

export type UserRole = "admin" | "siswa" | "public";

export type SessionUser = {
  id: number;
  role: UserRole;
  name: string;
  identifier: string;
  className?: string;
};

const SESSION_COOKIE_NAME = "perpustakaan_session";

const SESSION_LIFETIME_SECONDS = 8 * 60 * 60;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function readTokenHash(value: string | undefined) {
  return value && /^[0-9a-f]{64}$/.test(value) ? hashToken(value) : null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const hash = readTokenHash(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!hash) return null;

  const { data, error } = await getServerSupabaseClient()
    .from("app_sessions")
    .select("user_data")
    .eq("token_hash", hash)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle<{ user_data: SessionUser }>();
  if (error) throw new Error("Gagal memeriksa sesi.");
  return data?.user_data ?? null;
}

export async function createSession(session: SessionUser) {
  const cookieStore = await cookies();
  const token = randomBytes(32).toString("hex");
  const { error } = await getServerSupabaseClient().rpc("rotate_app_session", {
    previous_hash: readTokenHash(cookieStore.get(SESSION_COOKIE_NAME)?.value),
    new_hash: hashToken(token),
    new_user: session,
    new_expiry: new Date(Date.now() + SESSION_LIFETIME_SECONDS * 1000).toISOString(),
  } as never);
  if (error) throw new Error("Gagal menyimpan sesi.");

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_LIFETIME_SECONDS,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  const hash = readTokenHash(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (hash) {
    const { error } = await getServerSupabaseClient()
      .from("app_sessions")
      .delete()
      .eq("token_hash", hash);
    if (error) throw new Error("Gagal mengakhiri sesi.");
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}
