import ScopedMessages from "@/components/ScopedMessages";
import { getMessages } from "next-intl/server";
import { scopeMessages } from "@/i18n/scopes";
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
  const messages = scopeMessages(await getMessages(), "buyer");
  return (
    <ScopedMessages messages={messages}>
    <DashboardShell role="buyer">
      <EmailVerificationBanner />
      {children}
    </DashboardShell>
    </ScopedMessages>
  );
}
