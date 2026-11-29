"use server";

import bcrypt from "bcryptjs";
import { FieldEncryptionConfigurationError, validateDataEncryptionKey } from "@/lib/field-encryption.mjs";
import { backfillContactBatch, ContactBackfillError, contactBackfillJobCount } from "@/modules/access/lib/contact-backfill.mjs";
import { adminTelephoneEncryption } from "@/modules/access/lib/admin-telephone-crypto.mjs";
import { encryptWhatsApp } from "@/modules/access/lib/whatsapp-crypto.mjs";
import { recordAuditEvent } from "@/modules/access/lib/audit";
import {
  ATTEMPT_LIMIT_MESSAGE,
  takeAuthAttempt,
  type AttemptStatus,
} from "@/modules/access/lib/auth-attempts";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { hashResetToken, isResetEmail, sendStudentPasswordReset } from "@/modules/access/lib/student-password-reset";
import { getServerSupabaseClient } from "@/lib/supabase-server";
import {
  findSessionUserByCredentials,
} from "@/modules/access/lib/database-auth";
import {
  registerSiswaAccount,
  type SignupState,
} from "@/modules/access/lib/student-registration";
import {
  clearSession,
  createSession,
  getSessionUser,
  type SessionUser,
  type UserRole,
} from "@/modules/access/lib/session";
import {
  updatePublicSessionPassword,
  verifyPublicSessionPassword,
} from "@/modules/access/lib/public-session-settings";

export type LoginState = {
  error: string;
  attempt?: AttemptStatus;
};
export type PublicSessionPasswordState = {
  error: string;
  attempt?: AttemptStatus;
  success: string;
};
export type LogoutState = {
  error: string;
};

export type SignupFormState = SignupState & { attempt?: AttemptStatus };
export type PasswordResetState = {
  error: string;
  success: string;
};
export type UpdateSiswaProfileState = {
  error: string;
  success: string;
  profile?: {
    nama: string;
    username: string;
    email: string;
    kelas: string;
    tahunMasuk: string;
    nomorWhatsapp: string;
  };
};
export type AdminProfileState = {
  error: string;
  success: string;
  profile?: {
    id: number;
    nama: string;
    username: string;
    email: string;
    nomorTelephone: string;
    supportsEmail: boolean;
    supportsNomorTelephone: boolean;
  };
};
export type SiswaAdminActionState = {
  error: string;
  success: string;
  siswa?: {
    id_siswa: number;
    nama: string;
    nis: string;
    nisn: string;
    username: string;
    email: string;
    kelas: string;
    tahun_masuk: number;
    nomor_whatsapp: string;
    status_keanggotaan: string;
  };
};
export type DeleteSiswaActionState = {
  error: string;
  deleted: boolean;
  blockedByTransactions: boolean;
};

function redirectByRole(role: UserRole) {
  if (role === "admin") {
    redirect("/admin");
  }

  if (role === "siswa") {
    redirect("/siswa");
  }

  redirect("/public");
}

export async function loginFromHome(
  _prevState: LoginState | undefined,
  formData: FormData
) {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identifier || !password) {
    return {
      error: "NIS, NISN, nama, username, atau email dan password wajib diisi.",
    };
  }

  let sessionUser;

  try {
    const { allowed, attempt } = await takeAuthAttempt("login");
    if (!allowed) {
      return { error: ATTEMPT_LIMIT_MESSAGE, attempt };
    }

    sessionUser = await findSessionUserByCredentials(identifier, password);

    if (!sessionUser) {
      await recordAuditEvent({ event: "LOGIN_FAILURE", channel: "account" });
      return {
        error: "Login gagal. Periksa kembali identifier dan password.",
        attempt,
      };
    }

    await createSession(sessionUser);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Terjadi kesalahan saat login.";

    if (message.includes("Missing Supabase server credentials")) {
      return {
        error:
          "Konfigurasi Supabase server belum siap. Pastikan .env.local berisi SUPABASE_SECRET_KEY yang aktif, lalu restart dev server.",
      };
    }

    if (process.env.NODE_ENV !== "production") {
      return {
        error: message.startsWith("Failed")
          ? `Supabase login error: ${message}`
          : message,
      };
    }

    return {
      error: "Login gagal. Periksa konfigurasi server dan kredensial database.",
    };
  }

  await recordAuditEvent({ event: "LOGIN_SUCCESS", channel: "account", actor: sessionUser });
  redirectByRole(sessionUser.role);
}

export async function signupSiswa(
  _prevState: SignupFormState | undefined,
  formData: FormData
): Promise<SignupFormState> {
  try {
    const { allowed, attempt } = await takeAuthAttempt("signup");
    if (!allowed) {
      return { error: ATTEMPT_LIMIT_MESSAGE, success: "", attempt };
    }

    const state = await registerSiswaAccount(formData);
    if (state.error) {
      return { ...state, attempt };
    }

    revalidatePath("/admin");
    revalidatePath("/public");
    revalidatePath("/public/absensi");
    return state;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Terjadi kesalahan saat mendaftar.";

    return {
      error: message,
      success: "",
    };
  }
}

export async function approveSiswaRegistration(siswaId: number) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    throw new Error("Unauthorized");
  }

  const supabase = getServerSupabaseClient();

  const { data, error } = await supabase
    .from("siswa")
    .update({ status_keanggotaan: "aktif" } as never)
    .eq("id_siswa", siswaId)
    .eq("status_keanggotaan", "menunggu_verifikasi")
    .select("id_siswa")
    .maybeSingle<{ id_siswa: number }>();

  if (error) {
    throw new Error(`Failed to approve siswa: ${error.message}`);
  }

  if (data) {
    await recordAuditEvent({
      event: "STUDENT_APPROVED",
      actor: sessionUser,
      target: { type: "student", id: data.id_siswa },
    });
  }

  revalidatePath("/admin");
  revalidatePath("/admin/anggota");
}

function normalizeSiswaStatus(value: string) {
  const allowedStatuses = ["aktif", "nonaktif", "menunggu_verifikasi"];

  return allowedStatuses.includes(value) ? value : "menunggu_verifikasi";
}

function isForeignKeyConstraintError(error: { code?: string; message?: string }) {
  return (
    error.code === "23503" ||
    Boolean(error.message?.includes("violates foreign key constraint"))
  );
}

async function validateUniqueSiswaFields({
  nama,
  nis,
  nisn,
  username,
  email,
  currentSiswaId,
}: {
  nama: string;
  nis: string;
  nisn: string;
  username: string;
  email: string;
  currentSiswaId?: number;
}) {
  const supabase = getServerSupabaseClient();

  const [nameCheck, nisCheck, nisnCheck, usernameCheck, emailCheck] = await Promise.all([
    supabase
      .from("siswa")
      .select("id_siswa")
      .ilike("nama", nama)
      .limit(1)
      .maybeSingle<{ id_siswa: number }>(),
    supabase
      .from("siswa")
      .select("id_siswa")
      .eq("nis", nis)
      .limit(1)
      .maybeSingle<{ id_siswa: number }>(),
    supabase
      .from("siswa")
      .select("id_siswa")
      .eq("nisn", nisn)
      .limit(1)
      .maybeSingle<{ id_siswa: number }>(),
    supabase
      .from("siswa")
      .select("id_siswa")
      .eq("username", username)
      .limit(1)
      .maybeSingle<{ id_siswa: number }>(),
    supabase
      .from("siswa")
      .select("id_siswa")
      .eq("email", email)
      .limit(1)
      .maybeSingle<{ id_siswa: number }>(),
  ]);

  if (nameCheck.error) {
    throw new Error(`Gagal memvalidasi nama lengkap: ${nameCheck.error.message}`);
  }

  if (nisCheck.error) {
    throw new Error(`Gagal memvalidasi NIS: ${nisCheck.error.message}`);
  }

  if (nisnCheck.error) {
    throw new Error(`Gagal memvalidasi NISN: ${nisnCheck.error.message}`);
  }

  if (usernameCheck.error) {
    throw new Error(`Gagal memvalidasi username: ${usernameCheck.error.message}`);
  }

  if (emailCheck.error) {
    throw new Error(`Gagal memvalidasi email: ${emailCheck.error.message}`);
  }

  if (nameCheck.data && nameCheck.data.id_siswa !== currentSiswaId) {
    return "Nama lengkap sudah digunakan.";
  }

  if (nisCheck.data && nisCheck.data.id_siswa !== currentSiswaId) {
    return "NIS sudah terdaftar.";
  }

  if (nisnCheck.data && nisnCheck.data.id_siswa !== currentSiswaId) {
    return "NISN sudah terdaftar.";
  }

  if (usernameCheck.data && usernameCheck.data.id_siswa !== currentSiswaId) {
    return "Username sudah digunakan.";
  }

  if (emailCheck.data && emailCheck.data.id_siswa !== currentSiswaId) {
    return "Email sudah digunakan.";
  }

  return null;
}

export async function createSiswaByAdmin(
  _prevState: SiswaAdminActionState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    return {
      error: "Sesi admin tidak ditemukan.",
      success: "",
    };
  }

  const nama = String(formData.get("nama") ?? "").trim();
  const nis = String(formData.get("nis") ?? "").trim();
  const nisn = String(formData.get("nisn") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const kelas = String(formData.get("kelas") ?? "").trim();
  const tahunMasuk = String(formData.get("tahun_masuk") ?? "").trim();
  const nomorWhatsapp = String(formData.get("nomor_whatsapp") ?? "").trim();
  const statusKeanggotaan = normalizeSiswaStatus(
    String(formData.get("status_keanggotaan") ?? "")
  );

  if (
    !nama ||
    !nis ||
    !nisn ||
    !username ||
    !email ||
    !kelas ||
    !tahunMasuk ||
    !nomorWhatsapp
  ) {
    return {
      error: "Semua data siswa wajib diisi.",
      success: "",
    };
  }

  const parsedTahunMasuk = Number(tahunMasuk);

  if (!Number.isInteger(parsedTahunMasuk) || parsedTahunMasuk < 1900) {
    return {
      error: "Tahun masuk tidak valid.",
      success: "",
    };
  }

  try {
    const duplicateMessage = await validateUniqueSiswaFields({
      nama,
      nis,
      nisn,
      username,
      email,
    });

    if (duplicateMessage) {
      return {
        error: duplicateMessage,
        success: "",
      };
    }

    const supabase = getServerSupabaseClient();
    const { data, error } = await supabase.from("siswa").insert({
      nama,
      nis,
      nisn,
      username,
      email,
      kelas,
      tahun_masuk: parsedTahunMasuk,
      nomor_whatsapp: encryptWhatsApp(nomorWhatsapp),
      status_keanggotaan: statusKeanggotaan,
      password: null,
    } as never)
      .select("id_siswa")
      .single<{ id_siswa: number }>();

    if (error) {
      return {
        error: `Gagal menambah siswa: ${error.message}`,
        success: "",
      };
    }

    if (data) {
      await recordAuditEvent({
        event: "STUDENT_CREATED",
        target: { type: "student", id: data.id_siswa },
        actor: sessionUser,
      });
    }

    revalidatePath("/admin/anggota");

    return {
      error: "",
      success: "Data siswa berhasil ditambahkan.",
    };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat menambah siswa.",
      success: "",
    };
  }
}

export async function updateSiswaByAdmin(
  _prevState: SiswaAdminActionState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    return {
      error: "Sesi admin tidak ditemukan.",
      success: "",
    };
  }

  const siswaId = Number(formData.get("id_siswa"));
  const nama = String(formData.get("nama") ?? "").trim();
  const nis = String(formData.get("nis") ?? "").trim();
  const nisn = String(formData.get("nisn") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const kelas = String(formData.get("kelas") ?? "").trim();
  const tahunMasuk = String(formData.get("tahun_masuk") ?? "").trim();
  const nomorWhatsapp = String(formData.get("nomor_whatsapp") ?? "").trim();
  const statusKeanggotaan = normalizeSiswaStatus(
    String(formData.get("status_keanggotaan") ?? "")
  );

  if (!Number.isInteger(siswaId) || siswaId < 1) {
    return {
      error: "Siswa yang dipilih tidak valid.",
      success: "",
    };
  }

  if (
    !nama ||
    !nis ||
    !nisn ||
    !username ||
    !email ||
    !kelas ||
    !tahunMasuk ||
    !nomorWhatsapp
  ) {
    return {
      error: "Semua data siswa wajib diisi.",
      success: "",
    };
  }

  const parsedTahunMasuk = Number(tahunMasuk);

  if (!Number.isInteger(parsedTahunMasuk) || parsedTahunMasuk < 1900) {
    return {
      error: "Tahun masuk tidak valid.",
      success: "",
    };
  }

  try {
    const duplicateMessage = await validateUniqueSiswaFields({
      nama,
      nis,
      nisn,
      username,
      email,
      currentSiswaId: siswaId,
    });

    if (duplicateMessage) {
      return {
        error: duplicateMessage,
        success: "",
      };
    }

    const supabase = getServerSupabaseClient();
    const { error, count } = await supabase
      .from("siswa")
      .update({
        nama,
        nis,
        nisn,
        username,
        email,
        kelas,
        tahun_masuk: parsedTahunMasuk,
        nomor_whatsapp: encryptWhatsApp(nomorWhatsapp),
        status_keanggotaan: statusKeanggotaan,
      } as never, { count: "exact" })
      .eq("id_siswa", siswaId);

    if (error) {
      return {
        error: `Gagal memperbarui siswa: ${error.message}`,
        success: "",
      };
    }

    if (count) {
      await recordAuditEvent({
        event: "STUDENT_UPDATED",
        target: { type: "student", id: siswaId },
        actor: sessionUser,
      });
    }

    revalidatePath("/admin/anggota");

    return {
      error: "",
      success: "Data siswa berhasil diperbarui.",
      siswa: {
        id_siswa: siswaId,
        nama,
        nis,
        nisn,
        username,
        email,
        kelas,
        tahun_masuk: parsedTahunMasuk,
        nomor_whatsapp: nomorWhatsapp,
        status_keanggotaan: statusKeanggotaan,
      },
    };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memperbarui siswa.",
      success: "",
    };
  }
}

export async function rejectSiswaRegistration(siswaId: number) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    throw new Error("Unauthorized");
  }

  const supabase = getServerSupabaseClient();
  const { error, count } = await supabase
    .from("siswa")
    .delete({ count: "exact" })
    .eq("id_siswa", siswaId)
    .eq("status_keanggotaan", "menunggu_verifikasi");

  if (error) {
    throw new Error(`Failed to reject siswa: ${error.message}`);
  }

  if (count) {
    await recordAuditEvent({
      event: "STUDENT_REJECTED",
      target: { type: "student", id: siswaId },
      actor: sessionUser,
    });
  }

  revalidatePath("/admin/anggota");
}

export async function deleteSiswaByAdmin(
  siswaId: number
): Promise<DeleteSiswaActionState> {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    throw new Error("Unauthorized");
  }

  const supabase = getServerSupabaseClient();
  const { error, count } = await supabase.from("siswa").delete({ count: "exact" }).eq("id_siswa", siswaId);

  if (error) {
    if (isForeignKeyConstraintError(error)) {
      return {
        error:
          "Siswa terikat dengan transaksi dan tidak dapat dihapus dari database.",
        deleted: false,
        blockedByTransactions: true,
      };
    }

    return {
      error: `Failed to delete siswa: ${error.message}`,
      deleted: false,
      blockedByTransactions: false,
    };
  }

  if (count) {
    await recordAuditEvent({
      event: "STUDENT_DELETED",
      target: { type: "student", id: siswaId },
      actor: sessionUser,
    });
  }

  revalidatePath("/admin/anggota");

  return {
    error: "",
    deleted: true,
    blockedByTransactions: false,
  };
}

export async function deactivateSiswaByAdmin(siswaId: number) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    throw new Error("Unauthorized");
  }

  const supabase = getServerSupabaseClient();
  const { error, count } = await supabase
    .from("siswa")
    .update({ status_keanggotaan: "nonaktif" } as never, { count: "exact" })
    .eq("id_siswa", siswaId);

  if (error) {
    throw new Error(`Failed to deactivate siswa: ${error.message}`);
  }

  if (count) {
    await recordAuditEvent({
      event: "STUDENT_DEACTIVATED",
      target: { type: "student", id: siswaId },
      actor: sessionUser,
    });
  }

  revalidatePath("/admin/anggota");
}

export async function updateSiswaPassword(siswaId: number, formData: FormData) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    throw new Error("Unauthorized");
  }

  const newPassword = String(formData.get("new_password") ?? "");

  if (newPassword.length < 8) {
    throw new Error("Password baru minimal 8 karakter.");
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const supabase = getServerSupabaseClient();

  const { error, count } = await supabase
    .from("siswa")
    .update({ password: passwordHash } as never, { count: "exact" })
    .eq("id_siswa", siswaId);

  if (error) {
    throw new Error(`Failed to update siswa password: ${error.message}`);
  }

  if (count) {
    await recordAuditEvent({
      event: "STUDENT_PASSWORD_CHANGED",
      target: { type: "student", id: siswaId },
      actor: sessionUser,
    });
  }

  revalidatePath("/admin");
}

export async function sendResetEmailByAdmin(studentId: number, confirmedEmail: string) {
  const actor = await getSessionUser();
  if (actor?.role !== "admin") throw new Error("Unauthorized");
  if (!Number.isInteger(studentId) || typeof confirmedEmail !== "string" ||
      !isResetEmail(confirmedEmail)) {
    throw new Error("Alamat email siswa tidak valid.");
  }

  const { count, error } = await getServerSupabaseClient()
    .from("siswa")
    .update({ recovery_email: confirmedEmail.toLowerCase() } as never, { count: "exact" })
    .eq("id_siswa", studentId)
    .eq("status_keanggotaan", "aktif")
    .eq("email", confirmedEmail);

  if (error || !count) throw new Error("Akun atau email siswa sudah berubah.");
  if (!(await sendStudentPasswordReset(studentId, confirmedEmail))) {
    throw new Error("Permintaan sebelumnya masih baru. Coba lagi dalam satu menit.");
  }
}

export async function requestSiswaPasswordReset(
  _prevState: PasswordResetState,
  formData: FormData
): Promise<PasswordResetState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!isResetEmail(email)) {
    return { error: "Masukkan alamat email yang valid.", success: "" };
  }

  try {
    const { allowed } = await takeAuthAttempt("password-reset-request");
    if (!allowed) return { error: "Terlalu banyak percobaan. Coba lagi dalam 30 detik.", success: "" };

    after(async () => {
      try {
        const { data, error } = await getServerSupabaseClient()
          .from("siswa")
          .select("id_siswa, email")
          .eq("recovery_email", email)
          .eq("status_keanggotaan", "aktif")
          .maybeSingle<{ id_siswa: number; email: string }>();
        if (error) throw error;
        if (data) await sendStudentPasswordReset(data.id_siswa, data.email);
      } catch {
        console.error("Password reset email processing failed");
      }
    });
    return {
      error: "",
      success: "Jika email cocok dengan akun aktif dan sudah dikonfirmasi, tautan reset akan dikirim.",
    };
  } catch {
    return { error: "Layanan reset belum tersedia. Coba lagi nanti.", success: "" };
  }
}

export async function resetSiswaPassword(
  _prevState: PasswordResetState,
  formData: FormData
): Promise<PasswordResetState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("new_password") ?? "");
  const confirmation = String(formData.get("confirm_password") ?? "");
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return { error: "Tautan reset tidak valid atau sudah kedaluwarsa.", success: "" };
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    return { error: "Gunakan minimal 8 karakter dan maksimal 72 byte.", success: "" };
  }
  if (password !== confirmation) return { error: "Konfirmasi password belum sama.", success: "" };

  try {
    const { allowed } = await takeAuthAttempt("password-reset-consume");
    if (!allowed) return { error: "Terlalu banyak percobaan. Coba lagi dalam 30 detik.", success: "" };

    const { data: studentId, error } = await getServerSupabaseClient().rpc(
      "consume_student_password_reset",
      { p_token_hash: hashResetToken(token), p_password_hash: await bcrypt.hash(password, 10) } as never
    );
    if (error) throw error;
    if (typeof studentId !== "number") {
      return { error: "Tautan reset tidak valid atau sudah kedaluwarsa.", success: "" };
    }
    await recordAuditEvent({
      event: "STUDENT_PASSWORD_RESET",
      target: { type: "student", id: studentId },
    });
    return { error: "", success: "Password berhasil diganti. Silakan login kembali." };
  } catch {
    return { error: "Layanan reset belum tersedia. Coba lagi nanti.", success: "" };
  }
}

export async function updateOwnSiswaProfile(
  _prevState: UpdateSiswaProfileState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "siswa") {
    return {
      error: "Sesi siswa tidak ditemukan.",
      success: "",
    };
  }

  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const kelas = String(formData.get("kelas") ?? "").trim();
  const nomorWhatsapp = String(formData.get("nomor_whatsapp") ?? "").trim();

  if (!username || !email || !kelas || !nomorWhatsapp) {
    return {
      error: "Semua data profil wajib diisi.",
      success: "",
    };
  }

  const supabase = getServerSupabaseClient();

  const currentSiswaResult = await supabase
    .from("siswa")
    .select("nama, tahun_masuk")
    .eq("id_siswa", sessionUser.id)
    .limit(1)
    .maybeSingle<{ nama: string; tahun_masuk: number | null }>();

  if (currentSiswaResult.error) {
    return {
      error: `Gagal membaca profil siswa: ${currentSiswaResult.error.message}`,
      success: "",
    };
  }

  if (!currentSiswaResult.data) {
    return {
      error: "Data profil siswa tidak ditemukan.",
      success: "",
    };
  }

  const nama = currentSiswaResult.data.nama;
  const tahunMasuk =
    currentSiswaResult.data.tahun_masuk === null
      ? ""
      : String(currentSiswaResult.data.tahun_masuk);

  const [usernameCheck, emailCheck] = await Promise.all([
    supabase
      .from("siswa")
      .select("id_siswa")
      .eq("username", username)
      .neq("id_siswa", sessionUser.id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("siswa")
      .select("id_siswa")
      .eq("email", email)
      .neq("id_siswa", sessionUser.id)
      .limit(1)
      .maybeSingle(),
  ]);

  if (usernameCheck.error) {
    return {
      error: `Gagal memvalidasi username: ${usernameCheck.error.message}`,
      success: "",
    };
  }

  if (emailCheck.error) {
    return {
      error: `Gagal memvalidasi email: ${emailCheck.error.message}`,
      success: "",
    };
  }

  if (usernameCheck.data) {
    return {
      error: "Username sudah digunakan oleh akun siswa lain.",
      success: "",
    };
  }

  if (emailCheck.data) {
    return {
      error: "Email sudah digunakan oleh akun siswa lain.",
      success: "",
    };
  }

  const { error, count } = await supabase
    .from("siswa")
    .update({
      nama,
      username,
      email,
      kelas,
      nomor_whatsapp: encryptWhatsApp(nomorWhatsapp),
    } as never, { count: "exact" })
    .eq("id_siswa", sessionUser.id);

  if (error) {
    return {
      error: `Gagal memperbarui profil siswa: ${error.message}`,
      success: "",
    };
  }

  if (count) {
    await recordAuditEvent({
      event: "STUDENT_UPDATED",
      target: { type: "student", id: sessionUser.id },
      actor: sessionUser,
    });
  }

  await createSession({
    ...sessionUser,
    name: nama,
    identifier: username || email || nama,
    className: kelas,
  });

  revalidatePath("/siswa");
  revalidatePath("/siswa/profil");

  return {
    error: "",
    success: "Profil siswa berhasil diperbarui.",
    profile: {
      nama,
      username,
      email,
      kelas,
      tahunMasuk,
      nomorWhatsapp,
    },
  };
}

function normalizeUsername(value: FormDataEntryValue | null) {
  return String(value ?? "").trim().toLowerCase();
}

function isSuperAdmin(sessionUser: SessionUser | null): sessionUser is SessionUser {
  return Boolean(sessionUser && sessionUser.role === "admin" && sessionUser.id === 0);
}

export async function convertLegacyContacts(job: number, afterId: number | null) {
  if (!isSuperAdmin(await getSessionUser())) {
    throw new Error("Konversi hanya tersedia untuk superadmin.");
  }

  if (!Number.isInteger(job) || job < 0 || job >= contactBackfillJobCount ||
      (afterId !== null && !Number.isSafeInteger(afterId))) {
    throw new Error("Posisi konversi tidak valid.");
  }

  try {
    validateDataEncryptionKey();
    const result = await backfillContactBatch(getServerSupabaseClient(), job, afterId);
    return { ok: true as const, ...result, jobCount: contactBackfillJobCount };
  } catch (error) {
    console.error("Contact conversion failed", error instanceof Error ? error.message : "unknown");
    return {
      ok: false as const,
      error: error instanceof FieldEncryptionConfigurationError || error instanceof ContactBackfillError
        ? error.message
        : "Konversi gagal di server. Periksa Vercel Runtime Logs.",
    };
  }
}

async function getAdminSchemaSupport(adminId: number) {
  const supabase = getServerSupabaseClient();
  const { data, error } = await supabase
    .from("admin")
    .select("*")
    .eq("id_admin", adminId)
    .limit(1)
    .maybeSingle<Record<string, unknown>>();

  if (error) {
    throw new Error(`Gagal membaca schema admin: ${error.message}`);
  }

  return {
    supportsEmail: Boolean(
      data && Object.prototype.hasOwnProperty.call(data, "email")
    ),
    telephoneColumn:
      data && Object.prototype.hasOwnProperty.call(data, "nomor_telephone")
        ? "nomor_telephone"
        : data && Object.prototype.hasOwnProperty.call(data, "nomor_telepon")
          ? "nomor_telepon"
          : null,
  };
}

export async function updateOwnAdminProfile(
  _prevState: AdminProfileState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!isSuperAdmin(sessionUser)) {
    return {
      error: "Hanya superadmin yang boleh mengedit data admin.",
      success: "",
    };
  }

  const nama = String(formData.get("nama") ?? "").trim();
  const username = normalizeUsername(formData.get("username"));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const nomorTelephone = String(formData.get("nomor_telephone") ?? "").trim();

  if (!nama || !username) {
    return {
      error: "Nama lengkap dan username wajib diisi.",
      success: "",
    };
  }

  const supabase = getServerSupabaseClient();

  try {
    const usernameCheck = await supabase
      .from("admin")
      .select("id_admin")
      .eq("username", username)
      .neq("id_admin", sessionUser.id)
      .limit(1)
      .maybeSingle();

    if (usernameCheck.error) {
      return {
        error: `Gagal memvalidasi username: ${usernameCheck.error.message}`,
        success: "",
      };
    }

    if (usernameCheck.data) {
      return {
        error: "Username sudah digunakan oleh admin lain.",
        success: "",
      };
    }

    const schema = await getAdminSchemaSupport(sessionUser.id);
    const payload: Record<string, string> = { nama, username };

    if (schema.supportsEmail) {
      payload.email = email;
    }

    if (schema.telephoneColumn) {
      payload[schema.telephoneColumn] = nomorTelephone
        ? adminTelephoneEncryption.encrypt(nomorTelephone)
        : "";
    }

    const { error, count } = await supabase
      .from("admin")
      .update(payload as never, { count: "exact" })
      .eq("id_admin", sessionUser.id);

    if (error) {
      return {
        error: `Gagal memperbarui profil admin: ${error.message}`,
        success: "",
      };
    }

    if (count) {
      await recordAuditEvent({
        event: "ADMIN_UPDATED",
        target: { type: "admin", id: sessionUser.id },
        actor: sessionUser,
      });
    }

    await createSession({
      ...sessionUser,
      name: nama,
      identifier: username || nama,
    });

    revalidatePath("/admin");
    revalidatePath("/admin/profil");

    return {
      error: "",
      success: "Profil admin berhasil diperbarui.",
      profile: {
        id: sessionUser.id,
        nama,
        username,
        email: schema.supportsEmail ? email : "",
        nomorTelephone: schema.telephoneColumn ? nomorTelephone : "",
        supportsEmail: schema.supportsEmail,
        supportsNomorTelephone: Boolean(schema.telephoneColumn),
      },
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat memperbarui profil admin.";

    return {
      error: message,
      success: "",
    };
  }
}

export async function updateAdminAccount(
  _prevState: AdminProfileState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!isSuperAdmin(sessionUser)) {
    return {
      error: "Hanya superadmin yang boleh mengedit data admin.",
      success: "",
    };
  }

  const adminId = Number(formData.get("admin_id"));
  const nama = String(formData.get("nama") ?? "").trim();
  const username = normalizeUsername(formData.get("username"));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const nomorTelephone = String(formData.get("nomor_telephone") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!Number.isInteger(adminId) || adminId < 0) {
    return {
      error: "Admin yang dipilih tidak valid.",
      success: "",
    };
  }

  if (!nama || !username) {
    return {
      error: "Nama lengkap dan username wajib diisi.",
      success: "",
    };
  }

  if (password && password.length < 8) {
    return {
      error: "Password baru minimal 8 karakter.",
      success: "",
    };
  }

  const supabase = getServerSupabaseClient();

  try {
    const usernameCheck = await supabase
      .from("admin")
      .select("id_admin")
      .eq("username", username)
      .neq("id_admin", adminId)
      .limit(1)
      .maybeSingle();

    if (usernameCheck.error) {
      return {
        error: `Gagal memvalidasi username: ${usernameCheck.error.message}`,
        success: "",
      };
    }

    if (usernameCheck.data) {
      return {
        error: "Username sudah digunakan oleh admin lain.",
        success: "",
      };
    }

    const schema = await getAdminSchemaSupport(sessionUser.id);
    const payload: Record<string, string> = { nama, username };

    if (schema.supportsEmail) {
      payload.email = email;
    }

    if (schema.telephoneColumn) {
      payload[schema.telephoneColumn] = nomorTelephone
        ? adminTelephoneEncryption.encrypt(nomorTelephone)
        : "";
    }

    if (password) {
      payload.password = await bcrypt.hash(password, 10);
    }

    const { error, count } = await supabase
      .from("admin")
      .update(payload as never, { count: "exact" })
      .eq("id_admin", adminId);

    if (error) {
      return {
        error: `Gagal memperbarui data admin: ${error.message}`,
        success: "",
      };
    }

    if (count) {
      await recordAuditEvent({
        event: "ADMIN_UPDATED",
        target: { type: "admin", id: adminId },
        actor: sessionUser,
      });
      if (password) {
        await recordAuditEvent({
          event: "ADMIN_PASSWORD_CHANGED",
          target: { type: "admin", id: adminId },
          actor: sessionUser,
        });
      }
    }

    if (adminId === sessionUser.id) {
      await createSession({
        ...sessionUser,
        name: nama,
        identifier: username || nama,
      });
    }

    revalidatePath("/admin/profil");

    return {
      error: "",
      success: "Data admin berhasil diperbarui.",
      profile: {
        id: adminId,
        nama,
        username,
        email: schema.supportsEmail ? email : "",
        nomorTelephone: schema.telephoneColumn ? nomorTelephone : "",
        supportsEmail: schema.supportsEmail,
        supportsNomorTelephone: Boolean(schema.telephoneColumn),
      },
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat memperbarui data admin.";

    return {
      error: message,
      success: "",
    };
  }
}

export async function createAdminAccount(
  _prevState: AdminProfileState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!isSuperAdmin(sessionUser)) {
    return {
      error: "Hanya superadmin yang boleh menambah admin.",
      success: "",
    };
  }

  const nama = String(formData.get("nama") ?? "").trim();
  const username = normalizeUsername(formData.get("username"));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const nomorTelephone = String(formData.get("nomor_telephone") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!nama || !username || !password) {
    return {
      error: "Nama lengkap, username, dan password wajib diisi.",
      success: "",
    };
  }

  if (password.length < 8) {
    return {
      error: "Password admin baru minimal 8 karakter.",
      success: "",
    };
  }

  const supabase = getServerSupabaseClient();

  try {
    const usernameCheck = await supabase
      .from("admin")
      .select("id_admin")
      .eq("username", username)
      .limit(1)
      .maybeSingle();

    if (usernameCheck.error) {
      return {
        error: `Gagal memvalidasi username: ${usernameCheck.error.message}`,
        success: "",
      };
    }

    if (usernameCheck.data) {
      return {
        error: "Username sudah digunakan oleh admin lain.",
        success: "",
      };
    }

    const schema = await getAdminSchemaSupport(sessionUser.id);
    const passwordHash = await bcrypt.hash(password, 10);
    const payload: Record<string, string> = {
      nama,
      username,
      password: passwordHash,
    };

    if (schema.supportsEmail) {
      payload.email = email;
    }

    if (schema.telephoneColumn) {
      payload[schema.telephoneColumn] = nomorTelephone
        ? adminTelephoneEncryption.encrypt(nomorTelephone)
        : "";
    }

    const { data, error } = await supabase
      .from("admin")
      .insert(payload as never)
      .select("id_admin")
      .single<{ id_admin: number }>();

    if (error) {
      return {
        error: `Gagal membuat akun admin: ${error.message}`,
        success: "",
      };
    }

    if (data) {
      await recordAuditEvent({
        event: "ADMIN_CREATED",
        target: { type: "admin", id: data.id_admin },
        actor: sessionUser,
      });
    }

    revalidatePath("/admin/profil");

    return {
      error: "",
      success: "Akun admin baru berhasil dibuat.",
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat membuat akun admin.";

    return {
      error: message,
      success: "",
    };
  }
}

export async function deleteAdminAccount(
  _prevState: AdminProfileState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!isSuperAdmin(sessionUser)) {
    return {
      error: "Hanya superadmin yang boleh menghapus admin.",
      success: "",
    };
  }

  const adminId = Number(formData.get("admin_id"));

  if (!Number.isInteger(adminId) || adminId < 0) {
    return {
      error: "Admin yang dipilih tidak valid.",
      success: "",
    };
  }

  if (adminId === 0) {
    return {
      error: "Akun superadmin tidak boleh dihapus.",
      success: "",
    };
  }

  const supabase = getServerSupabaseClient();
  const { error, count } = await supabase.from("admin").delete({ count: "exact" }).eq("id_admin", adminId);

  if (error) {
    return {
      error: `Gagal menghapus admin: ${error.message}`,
      success: "",
    };
  }

  if (count) {
    await recordAuditEvent({
      event: "ADMIN_DELETED",
      target: { type: "admin", id: adminId },
      actor: sessionUser,
    });
  }

  revalidatePath("/admin/profil");

  return {
    error: "",
    success: "Akun admin berhasil dihapus.",
  };
}

export async function loginAsPublic(
  _prevState: PublicSessionPasswordState | undefined,
  formData: FormData
) {
  const password = String(formData.get("public_password") ?? "");

  if (!password) {
    return {
      error: "Password publik wajib diisi.",
      success: "",
    };
  }

  try {
    const { allowed, attempt } = await takeAuthAttempt("public");
    if (!allowed) {
      return { error: ATTEMPT_LIMIT_MESSAGE, success: "", attempt };
    }

    const isPasswordValid = await verifyPublicSessionPassword(password);

    if (!isPasswordValid) {
      await recordAuditEvent({ event: "LOGIN_FAILURE", channel: "public" });
      return {
        error: "Password publik tidak sesuai.",
        attempt,
        success: "",
      };
    }
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Gagal memverifikasi password publik.",
      success: "",
    };
  }

  const sessionUser: SessionUser = {
    id: 0,
    role: "public",
    name: "Monitor Publik",
    identifier: "public",
  };
  await createSession(sessionUser);
  await recordAuditEvent({ event: "LOGIN_SUCCESS", channel: "public", actor: sessionUser });

  redirect("/public");
}

export async function changePublicSessionPassword(
  _prevState: PublicSessionPasswordState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (!sessionUser || sessionUser.role !== "admin") {
    return {
      error: "Sesi admin tidak ditemukan.",
      success: "",
    };
  }

  const newPassword = String(formData.get("new_public_password") ?? "");
  const confirmPassword = String(formData.get("confirm_public_password") ?? "");

  if (!newPassword || !confirmPassword) {
    return {
      error: "Password baru dan konfirmasi password wajib diisi.",
      success: "",
    };
  }

  if (newPassword.length < 6) {
    return {
      error: "Password publik minimal 6 karakter.",
      success: "",
    };
  }

  if (newPassword !== confirmPassword) {
    return {
      error: "Konfirmasi password publik belum sama.",
      success: "",
    };
  }

  try {
    await updatePublicSessionPassword({
      password: newPassword,
      adminId: sessionUser.id,
    });

    await recordAuditEvent({
      event: "PUBLIC_PASSWORD_CHANGED",
      target: { type: "public_access" },
      actor: sessionUser,
    });

    revalidatePath("/admin");

    return {
      error: "",
      success: "Password mode publik berhasil diperbarui.",
    };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Gagal memperbarui password mode publik.",
      success: "",
    };
  }
}

export async function logoutUser(
  _prevState: LogoutState | undefined,
  formData: FormData
) {
  const sessionUser = await getSessionUser();

  if (sessionUser?.role === "public") {
    const password = String(formData.get("public_password") ?? "");

    if (!password) {
      return {
        error: "Password publik wajib diisi untuk keluar.",
      };
    }

    try {
      const isPasswordValid = await verifyPublicSessionPassword(password);

      if (!isPasswordValid) {
        return {
          error: "Password publik tidak sesuai.",
        };
      }
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memverifikasi password publik.",
      };
    }
  }

  await clearSession();
  if (sessionUser) {
    await recordAuditEvent({ event: "LOGOUT", actor: sessionUser });
  }
  redirect("/");
}
