"use client";

import { useState } from "react";
import { convertLegacyContacts } from "@/app/actions/auth";

const initialTotals = { encrypted: 0, unchanged: 0, conflicts: 0 };

export function ConvertLegacyContacts() {
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const [totals, setTotals] = useState(initialTotals);

  async function convert() {
    setRunning(true);
    setMessage("");
    setTotals(initialTotals);
    const current = { ...initialTotals };

    try {
      let job = 0;
      let cursor: number | null = null;
      for (;;) {
        const result = await convertLegacyContacts(job, cursor);
        if (!result.ok) {
          setMessage(result.error);
          return;
        }
        current.encrypted += result.encrypted;
        current.unchanged += result.unchanged;
        current.conflicts += result.conflicts;
        setTotals({ ...current });

        cursor = result.nextId;
        if (cursor === null) {
          job += 1;
          if (job >= result.jobCount) break;
        }
      }
      setMessage(current.conflicts
        ? "Selesai. Jalankan ulang untuk memeriksa data yang berubah bersamaan."
        : "Konversi selesai.");
    } catch {
      setMessage("Permintaan konversi terputus. Muat ulang halaman dan pastikan lu masih login sebagai superadmin.");
    } finally {
      setRunning(false);
      setConfirmed(false);
    }
  }

  return (
    <section className="mb-5 space-y-3 rounded-xl border border-zinc-200 bg-white p-5 text-zinc-900">
      <h2 className="text-lg font-semibold">Konversi nomor lama</h2>
      <p className="text-sm">Enkripsi nomor WhatsApp siswa dan telepon admin yang tersimpan.</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmed} disabled={running}
          onChange={(event) => setConfirmed(event.target.checked)} />
        Saya siap mengonversi nomor pada database aplikasi ini.
      </label>
      <button type="button" disabled={!confirmed || running} onClick={convert}
        className="rounded-lg bg-[#145da0] px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {running ? "Mengonversi..." : "Konversi nomor lama"}
      </button>
      {(running || message) && (
        <div role="status" className="space-y-1 text-sm">
          <p>Terenkripsi {totals.encrypted} · Dilewati {totals.unchanged} · Perubahan bersamaan {totals.conflicts}</p>
          {message && <p>{message}</p>}
        </div>
      )}
    </section>
  );
}
