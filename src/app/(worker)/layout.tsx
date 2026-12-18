import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import DashboardShell from "@/components/layout/DashboardShell";
import VerificationBanner from "@/components/worker/VerificationBanner";
import EmailVerificationBanner from "@/components/shared/EmailVerificationBanner";

export default async function WorkerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role !== "worker") redirect("/login");
  return (
    <DashboardShell role="worker">
      <EmailVerificationBanner />
      <VerificationBanner />
      {children}
    </DashboardShell>
  );
}
