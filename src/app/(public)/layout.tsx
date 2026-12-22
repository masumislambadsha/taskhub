import ScopedMessages from "@/components/ScopedMessages";
import { getMessages } from "next-intl/server";
import { scopeMessages } from "@/i18n/scopes";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const messages = scopeMessages(await getMessages(), "public");
  return (
    <ScopedMessages messages={messages}>
      <Navbar />
      <main className="">{children}</main>
      <Footer />
    </ScopedMessages>
  );
}
