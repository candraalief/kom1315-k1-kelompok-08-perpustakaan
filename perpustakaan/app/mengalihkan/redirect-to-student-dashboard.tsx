"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const dashboard = "/siswa";

export function RedirectToStudentDashboard() {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setTimeout(() => router.replace(dashboard), 2500);
    return () => window.clearTimeout(timer);
  }, [router]);

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 px-5 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div role="status">
          <div aria-hidden="true" className="mb-5 size-8 rounded-full border-[3px] border-blue-100 border-t-[#145da0] motion-safe:animate-spin" />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Mengalihkan ke dasbor siswa…
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Halaman yang kamu buka khusus untuk admin.
          </p>
        </div>
        <Link
          href={dashboard}
          replace
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#145da0] px-4 text-sm font-semibold text-white hover:bg-[#104b86] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#145da0]"
        >
          Buka dasbor siswa
        </Link>
      </section>
    </main>
  );
}
