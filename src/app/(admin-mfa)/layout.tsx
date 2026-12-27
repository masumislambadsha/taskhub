import { getMessages } from "next-intl/server";
import PlainHeader from "@/components/layout/PlainHeader";
import ScopedMessages from "@/components/ScopedMessages";
import { scopeMessages } from "@/i18n/scopes";

/** Outside the admin layout on purpose: that layout sends an admin who has not finished two-factor here, so this page cannot require it. */
export default async function AdminMfaLayout({ children }: { children: React.ReactNode }) {
  return (
    <ScopedMessages messages={scopeMessages(await getMessages(), "adminMfa")}>
      <div className="min-h-screen bg-background flex flex-col">
        <PlainHeader />
        <main className="flex-grow flex items-center justify-center p-4 pb-20">{children}</main>
      </div>
    </ScopedMessages>
  );
}
