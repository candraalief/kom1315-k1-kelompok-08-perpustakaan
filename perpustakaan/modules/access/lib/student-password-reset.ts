import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { getServerSupabaseClient } from "@/lib/supabase-server";

export function isResetEmail(email: string) {
  return email.length <= 254 &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email);
}

export function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function sendStudentPasswordReset(studentId: number, email: string) {
  if (!isResetEmail(email)) throw new Error("Alamat email siswa tidak valid.");
  const sender = process.env.EmailSMTP_USER?.trim();
  const password = process.env.EmailSMTP_KEY?.replace(/\s/g, "");
  const deployment = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = process.env.APP_URL || (deployment ? `https://${deployment}` : undefined);

  if (!sender || !password || !origin) {
    throw new Error("Konfigurasi email reset belum lengkap.");
  }

  const link = new URL("/lupa-password", origin);
  if (process.env.NODE_ENV === "production" && link.protocol !== "https:") {
    throw new Error("URL reset produksi wajib menggunakan HTTPS.");
  }
  const token = randomBytes(32).toString("hex");
  link.searchParams.set("token", token);

  const { data, error } = await getServerSupabaseClient().rpc(
    "issue_student_password_reset",
    { p_student_id: studentId, p_email: email, p_token_hash: hashResetToken(token) } as never
  );
  if (error) throw new Error("Gagal menyiapkan tautan reset.");
  if (data !== true) return false;

  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: sender, pass: password },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    await transport.sendMail({
      from: { name: "Perpustakaan SMAN 10 Bogor", address: sender },
      to: { name: "", address: email },
      subject: "Reset password perpustakaan",
      text: `Buka tautan ini untuk mengganti password akun perpustakaan. Tautan berlaku 15 menit dan hanya dapat digunakan sekali.\n\n${link.href}\n\nAbaikan pesan ini jika kamu tidak meminta reset.`,
    });
  } catch (error) {
    console.error("Nodemailer sendMail error detail:", error);
    throw new Error("Email reset gagal dikirim. Coba lagi dalam satu menit.");
  }
  return true;
}
