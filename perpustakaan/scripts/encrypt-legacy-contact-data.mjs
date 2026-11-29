import { createClient } from "@supabase/supabase-js";
import { backfillContactBatch, contactBackfillJobCount } from "../modules/access/lib/contact-backfill.mjs";
import { encryptWhatsApp } from "../modules/access/lib/whatsapp-crypto.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !secret) throw new Error("Konfigurasi Supabase server belum lengkap.");
encryptWhatsApp("");

const supabase = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const totals = { encrypted: 0, unchanged: 0, conflicts: 0 };
for (let job = 0; job < contactBackfillJobCount; job += 1) {
  let nextId = null;
  do {
    const result = await backfillContactBatch(supabase, job, nextId);
    totals.encrypted += result.encrypted;
    totals.unchanged += result.unchanged;
    totals.conflicts += result.conflicts;
    nextId = result.nextId;
  } while (nextId !== null);
}

console.log(`Terenkripsi: ${totals.encrypted}. Dilewati: ${totals.unchanged}. Perubahan bersamaan: ${totals.conflicts}.`);
if (totals.conflicts) process.exitCode = 1;
