import type { Metadata } from "next";
import { ResetSiswaPasswordForm } from "@/modules/access/ui/reset-siswa-password-form";

export const metadata: Metadata = {
  title: "Reset password siswa",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams?: Promise<{ token?: string | string[] }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const token = resolvedParams?.token;

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#d8e7f8_0%,#edf4fb_100%)] px-6 py-10 sm:px-10">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl items-center justify-center">
        <ResetSiswaPasswordForm token={typeof token === "string" ? token : undefined} />
      </div>
    </main>
  );
}
