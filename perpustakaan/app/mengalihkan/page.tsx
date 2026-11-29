import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardPath } from "@/modules/access/lib/guards";
import { getSessionUser } from "@/modules/access/lib/session";
import { RedirectToStudentDashboard } from "./redirect-to-student-dashboard";

export const metadata: Metadata = {
  title: "Mengalihkan ke dasbor siswa",
  robots: { index: false, follow: false },
};

export default async function RedirectingPage() {
  const user = await getSessionUser();

  if (user?.role !== "siswa") {
    redirect(user ? getDashboardPath(user.role) : "/");
  }

  return <RedirectToStudentDashboard />;
}
