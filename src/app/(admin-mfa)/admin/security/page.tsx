import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isAdminRole } from "@/lib/roles";
import SecurityClient from "./SecurityClient";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations("adminSecurity"))("title")} | TaskHub` };
}

export default async function AdminSecurityPage() {
  const session = await auth();
  if (!session || !isAdminRole(session.user.role)) redirect("/login");
  return <SecurityClient demo={session.user.role === "demo_admin"} />;
}
