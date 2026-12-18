import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import DashboardShell from "@/components/layout/DashboardShell";
import EmailVerificationBanner from "@/components/shared/EmailVerificationBanner";

export default async function BuyerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role !== "buyer") redirect("/login");
  return (
    <DashboardShell role="buyer">
      <EmailVerificationBanner />
      {children}
    </DashboardShell>
  );
}
