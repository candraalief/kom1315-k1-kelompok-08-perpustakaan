import { adminTelephoneEncryption } from "./admin-telephone-crypto.mjs";
import {
  decryptWhatsApp,
  encryptWhatsApp,
  isEncryptedWhatsApp,
} from "./whatsapp-crypto.mjs";

const jobs = [
  {
    table: "siswa", id: "id_siswa", column: "nomor_whatsapp",
    crypto: { encrypt: encryptWhatsApp, decrypt: decryptWhatsApp, isEncrypted: isEncryptedWhatsApp },
    rpc: "encrypt_legacy_whatsapp",
  },
  ...["nomor_telephone", "nomor_telepon"].map((column) => ({
    table: "admin", id: "id_admin", column,
    crypto: adminTelephoneEncryption,
    rpc: "encrypt_legacy_admin_telephone",
  })),
];

export class ContactBackfillError extends Error {}

export const contactBackfillJobCount = jobs.length;

/**
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {number} jobIndex
 * @param {number | null} afterId
 */
export async function backfillContactBatch(supabase, jobIndex, afterId) {
  const job = jobs[jobIndex];
  const batchSize = 10;
  const status = { encrypted: 0, unchanged: 0, conflicts: 0 };
  let query = supabase
    .from(job.table)
    .select(`${job.id}, ${job.column}`)
    .order(job.id)
    .limit(batchSize);
  if (afterId !== null) query = query.gt(job.id, afterId);

  const { data: rows, error } = await query;
  if (job.table === "admin" && afterId === null && error && ["42703", "PGRST204"].includes(error.code)) {
    return { ...status, nextId: null };
  }
  if (error) {
    throw new ContactBackfillError(`Supabase gagal membaca ${job.table}.${job.column} (kode ${error.code || "tidak tersedia"}).`);
  }
  if (!rows?.length) return { ...status, nextId: null };

  let lastId = afterId;
  for (const row of rows) {
    const id = row[job.id];
    const number = row[job.column];
    if (typeof id !== "number" || (number !== null && typeof number !== "string")) {
      throw new Error("Format data kontak tidak dikenali.");
    }

    lastId = id;
    if (number === null || number === "" || job.crypto.isEncrypted(number)) {
      try {
        job.crypto.decrypt(number);
      } catch {
        throw new ContactBackfillError(
          `Ciphertext pada ${job.table}.${job.column} gagal dibuka. Cocokkan kunci Vercel dengan kunci yang dipakai saat nomor dienkripsi.`
        );
      }
      status.unchanged += 1;
      continue;
    }

    // Compare and update atomically without putting plaintext in the request URL.
    const args = job.table === "siswa"
      ? { p_student_id: id }
      : { p_admin_id: id, p_column: job.column };
    const { data: updated, error: updateError } = await supabase.rpc(job.rpc, {
      ...args,
      p_expected: number,
      p_ciphertext: job.crypto.encrypt(number),
    });
    if (updateError) {
      const code = updateError.code;
      if (code === "PGRST202" || code === "42883") {
        throw new ContactBackfillError(
          `Fungsi ${job.rpc} belum tersedia. Jalankan SQL pemasangan di proyek Supabase yang dipakai Vercel.`
        );
      }
      if (code === "42501") {
        throw new ContactBackfillError(
          `Supabase menolak izin untuk ${job.rpc}. Periksa izin service_role dan kredensial server Vercel.`
        );
      }
      throw new ContactBackfillError(
        `Supabase gagal menyimpan ${job.table}.${job.column} (kode ${code || "tidak tersedia"}).`
      );
    }
    if (updated) status.encrypted += 1;
    else status.conflicts += 1;
  }

  return { ...status, nextId: rows.length === batchSize ? lastId : null };
}
