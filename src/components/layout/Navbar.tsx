"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import NotificationBell from "@/components/notifications/NotificationBell";
import Logo from "@/components/ui/Logo";
import HamburgerIcon from "@/components/ui/HamburgerIcon";
import DarkModeToggle from "@/components/ui/DarkModeToggle";
import { isAdminRole } from "@/lib/roles";
import { useRoleLabel } from "@/lib/use-role-label";
import Badge from "@/components/ui/Badge";
import LanguageSwitcher from "@/components/ui/LanguageSwitcher";
import { useTranslations } from "next-intl";

const navLinks = [
  { href: "/how-it-works", key: "howItWorks" },
  { href: "/tasks", key: "browseTasks" },
  { href: "/leaderboard", key: "leaderboard" },
  { href: "/blog", key: "blog" },
  { href: "/faq", key: "faq" },
  { href: "/contact", key: "contact" },
  { href: "/support", key: "support" },
] as const;

export default function Navbar() {
  const t = useTranslations("nav");
  const roleLabel = useRoleLabel();
  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardHref =
    isAdminRole(session?.user?.role)
      ? "/admin/dashboard"
      : session?.user?.role === "buyer"
        ? "/buyer/dashboard"
        : "/worker/dashboard";

  return (
    <div className="bg-transparent sticky z-50 top-0 backdrop-blur-xl border-b border-primary/5">
      <nav className="max-w-7xl mx-auto w-full z-50 flex justify-between backdrop-blur-xl items-center px-6 md:px-8 h-20">
        <div className="flex items-center gap-10">
          <Link href="/" className="flex items-center">
            <Logo size={34} />
          </Link>
          
          <div className="hidden lg:flex gap-6 items-center">
            <Link
              href="/how-it-works"
              className="text-primary/70 hover:text-primary text-sm font-medium transition-all"
            >
              {t("howItWorks")}
            </Link>
            <Link
              href="/tasks"
              className="text-primary/70 hover:text-primary text-sm font-medium transition-all"
            >
              {t("browseTasks")}
            </Link>
            <Link
              href="/leaderboard"
              className="text-primary/70 hover:text-primary text-sm font-medium transition-all"
            >
              {t("leaderboard")}
            </Link>
            <Link
              href="/blog"
              className="text-primary/70 hover:text-primary text-sm font-medium transition-all"
            >
              {t("blog")}
            </Link>
            <Link
              href="/faq"
              className="text-primary/70 hover:text-primary text-sm font-medium transition-all"
            >
              {t("faq")}
            </Link>
            <Link
              href="/contact"
              className="text-primary/70 hover:text-primary text-sm font-medium transition-all"
            >
              {t("contact")}
            </Link>
          </div>
        </div>

        
        <div className="hidden lg:flex items-center gap-3">
          <LanguageSwitcher />
          <DarkModeToggle />
          {session ? (
            <>
              <NotificationBell />
              <div className="relative">
                <button
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-primary/5 transition-all"
                >
                  {session.user.image ? (
                    <img
                      src={session.user.image}
                      alt=""
                      className="w-8 h-8 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-white text-sm font-bold">
                      {session.user.name?.[0]?.toUpperCase()}
                    </div>
                  )}
                  <span className="text-sm font-medium text-primary">
                    {session.user.name}
                  </span>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-primary/5 py-2 z-50">
                    <div className="px-4 py-2 border-b border-primary/5">
                      {session.user.role === "demo_admin" ? (
                        <Badge status="demo_admin" />
                      ) : (
                        <p className="text-xs text-primary/70 font-medium uppercase tracking-wider">
                          {roleLabel(session.user.role)}
                        </p>
                      )}
                      <p className="text-sm font-semibold text-primary truncate">
                        {session.user.email}
                      </p>
                    </div>
                    <Link
                      href={dashboardHref}
                      className="block px-4 py-2 text-sm text-primary hover:bg-primary/5"
                      onClick={() => setMenuOpen(false)}
                    >
                      {t("dashboard")}
                    </Link>
                    <Link
                      href={
                        session.user.role === "worker"
                          ? "/worker/profile"
                          : session.user.role === "buyer"
                            ? "/buyer/profile"
                            : "/admin/dashboard"
                      }
                      className="block px-4 py-2 text-sm text-primary hover:bg-primary/5"
                      onClick={() => setMenuOpen(false)}
                    >
                      {t("myProfile")}
                    </Link>
                    {session.user.role === "worker" && (
                      <Link
                        href="/worker/settings"
                        className="block px-4 py-2 text-sm text-primary hover:bg-primary/5"
                        onClick={() => setMenuOpen(false)}
                      >
                        {t("settings")}
                      </Link>
                    )}
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        signOut({ callbackUrl: "/" });
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      {t("signOut")}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="px-5 py-2 text-sm font-semibold text-primary hover:bg-primary/5 rounded-lg transition-all"
              >
                {t("logIn")}
              </Link>
              <Link
                href="/register"
                className="px-5 py-2 text-sm font-semibold bg-primary text-white rounded-lg shadow-lg shadow-primary/20 hover:scale-95 transition-all"
              >
                {t("signUp")}
              </Link>
            </>
          )}
        </div>

        
        <div className="flex lg:hidden items-center gap-1 text-primary">
          {session && <NotificationBell />}
          <LanguageSwitcher />
          <DarkModeToggle />
          <HamburgerIcon checked={mobileOpen} onChange={setMobileOpen} />
        </div>
      </nav>

      
      <AnimatePresence>
        {mobileOpen && (
          <m.div
            key="mobile-menu"
            className="lg:hidden fixed inset-x-0 top-20 h-[calc(100dvh-5rem)] z-50 bg-white flex flex-col px-6 pt-6 pb-10 overflow-y-auto"
            initial={{ y: "-100%", opacity: 0 }}
            animate={{
              y: 0,
              opacity: 1,
              transition: {
                type: "spring" as const,
                stiffness: 320,
                damping: 32,
              },
            }}
            exit={{
              y: "-100%",
              opacity: 0,
              transition: { duration: 0.5, ease: [0.4, 0, 0.2, 1] },
            }}
          >
            <nav className="flex flex-col gap-1">
              {navLinks.map(({ href, key }, i) => (
                <m.div
                  key={href}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    type: "spring" as const,
                    stiffness: 400,
                    damping: 30,
                    delay: 0.05 + i * 0.06,
                  }}
                >
                  <Link
                    href={href}
                    className="block py-3 text-2xl font-semibold text-primary/80 hover:text-primary transition-colors"
                    onClick={() => setMobileOpen(false)}
                  >
                    {t(key)}
                  </Link>
                </m.div>
              ))}
            </nav>

            <m.div
              className="mt-auto pt-8 border-t border-primary/10"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                type: "spring" as const,
                stiffness: 300,
                damping: 28,
                delay: 0.38,
              }}
            >
              {session ? (
                <>
                  <div className="flex items-center gap-3 mb-5">
                    {session.user.image ? (
                      <img
                        src={session.user.image}
                        alt=""
                        className="w-10 h-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center text-white font-bold">
                        {session.user.name?.[0]?.toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-primary">
                        {session.user.name}
                      </p>
                      <p className="text-xs text-primary/70">
                        {session.user.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Link
                      href={dashboardHref}
                      className="py-2 text-sm font-medium text-primary hover:text-primary/70 transition-colors"
                      onClick={() => setMobileOpen(false)}
                    >
                      {t("dashboard")}
                    </Link>
                    <Link
                      href={
                        session.user.role === "worker"
                          ? "/worker/profile"
                          : session.user.role === "buyer"
                            ? "/buyer/profile"
                            : "/admin/dashboard"
                      }
                      className="py-2 text-sm font-medium text-primary hover:text-primary/70 transition-colors"
                      onClick={() => setMobileOpen(false)}
                    >
                      {t("myProfile")}
                    </Link>
                    {session.user.role === "worker" && (
                      <Link
                        href="/worker/settings"
                        className="py-2 text-sm font-medium text-primary hover:text-primary/70 transition-colors"
                        onClick={() => setMobileOpen(false)}
                      >
                        {t("settings")}
                      </Link>
                    )}
                    <button
                      onClick={() => {
                        setMobileOpen(false);
                        signOut({ callbackUrl: "/" });
                      }}
                      className="mt-2 py-2 text-sm font-medium text-red-700 text-left"
                    >
                      {t("signOut")}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3">
                  <Link
                    href="/login"
                    className="py-3 text-center text-sm font-semibold text-primary border border-primary/20 rounded-xl hover:bg-primary/5 transition-all"
                    onClick={() => setMobileOpen(false)}
                  >
                    {t("logIn")}
                  </Link>
                  <Link
                    href="/register"
                    className="py-3 text-center text-sm font-semibold bg-primary text-white rounded-xl shadow-lg shadow-primary/20 transition-all"
                    onClick={() => setMobileOpen(false)}
                  >
                    {t("signUp")}
                  </Link>
                </div>
              )}
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
