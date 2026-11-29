"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestSiswaPasswordReset, resetSiswaPassword } from "@/app/actions/auth";
import { PasswordInput } from "./password-input";

const initialState = { error: "", success: "" };

export function ResetSiswaPasswordForm({ token }: { token?: string }) {
  const [state, action, pending] = useActionState(
    token ? resetSiswaPassword : requestSiswaPasswordReset,
    initialState
  );

  return (
    <section className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-lg">
      <h1 className="text-2xl font-semibold text-zinc-900">
        {token ? "Buat password baru" : "Lupa password siswa"}
      </h1>
      {!state.success ? (
        <form action={action} className="space-y-4">
          {token ? (
            <>
              <input type="hidden" name="token" value={token} />
              <PasswordInput id="new_password" label="Password baru" minLength={8} required />
              <PasswordInput id="confirm_password" label="Konfirmasi password" minLength={8} required />
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-700">
                Masukkan email atau username yang digunakan saat mendaftar.
              </p>
              <label className="block space-y-1 text-sm font-medium text-zinc-900">
                Email atau username siswa
                <input
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  required
                  className="block w-full rounded-lg border border-zinc-300 px-3 py-2"
                />
              </label>
            </>
          )}
          {state.error ? <p role="alert" className="text-sm text-red-700">{state.error}</p> : null}
          <button type="submit" disabled={pending} className="w-full rounded-lg bg-[#145da0] px-4 py-2 text-white disabled:bg-zinc-400">
            {pending ? "Memproses..." : token ? "Ganti password" : "Kirim tautan reset"}
          </button>
        </form>
      ) : (
        <p role="status" className="text-sm text-emerald-700">{state.success}</p>
      )}
      <Link href="/" className="inline-block text-sm font-medium text-[#145da0]">
        Kembali ke login
      </Link>
    </section>
  );
}
