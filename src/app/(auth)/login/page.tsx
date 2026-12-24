"use client";

import { useState, Suspense } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { isAdminRole } from "@/lib/roles";
import { loginSchema, LoginFormData } from "@/lib/validators/auth";
import Link from "next/link";
import toast from "react-hot-toast";
import { useTranslations } from "next-intl";
import { useValidationText } from "@/lib/use-validation-text";
import { MdVisibility, MdVisibilityOff, MdPerson } from "react-icons/md";

const DEMO_ACCOUNTS = [
  { role: "worker", email: "worker@taskhub.com", password: "121212" },
  { role: "buyer", email: "buyer@taskhub.com", password: "121212" },
  { role: "admin", email: "admin@taskhub.com", password: "121212" },
];

function LoginForm() {
  const t = useTranslations("auth.login");
  const v = useValidationText();
  const params = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  async function performLogin(data: LoginFormData) {
    setLoading(true);
    try {
      const res = await signIn("credentials", { ...data, redirect: false });
      if (res?.error) {
        // A blocked sign-in carries the wait in its code, as "rate_limited:<seconds>".
        const wait = /^rate_limited:(\d+)$/.exec(res.code ?? "")?.[1];
        if (wait) {
          const minutes = Math.max(1, Math.ceil(Number(wait) / 60));
          toast.error(t("rateLimited", { minutes }));
        } else {
          toast.error(t("invalid"));
        }
      } else {
        const me = await fetch("/api/auth/me").then((r) => r.json());
        const role = me?.role;
        const dest =
          isAdminRole(role)
            ? "/admin/dashboard"
            : role === "buyer"
              ? "/buyer/dashboard"
              : "/worker/dashboard";
        // Full navigation on purpose, so the new session cookie applies to every request.
        // eslint-disable-next-line react-hooks/immutability
        window.location.href = dest;
      }
    } catch {
      toast.error(t("generic"));
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit(data: LoginFormData) {
    await performLogin(data);
  }

  async function handleDemoLogin(account: (typeof DEMO_ACCOUNTS)[number]) {
    setValue("email", account.email);
    setValue("password", account.password);
    await performLogin(account);
  }

  async function handleGoogle() {
    await signIn("google", { callbackUrl: "/api/auth/me?redirect=1" });
  }

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-2xl shadow-xl border border-primary/5 p-4 sm:p-8">
        <h1 className="font-headline text-2xl font-bold text-primary mb-2">
          {t("title")}
        </h1>
        <p className="text-primary/70 text-sm mb-8">
          {t("subtitle")}
        </p>

        {params.get("error") && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
            {t("authFailed")}
          </div>
        )}

        <div className="mb-6">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-primary/70 mb-3">
            <MdPerson className="text-base" />
            {t("demo")}
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.role}
                type="button"
                onClick={() => handleDemoLogin(account)}
                disabled={loading}
                className="flex-1 text-xs font-semibold bg-background border border-primary/10 rounded-lg px-3 py-2.5 text-primary hover:border-secondary hover:bg-secondary/5 transition-colors disabled:opacity-60"
              >
                {t(`demo_${account.role}`)}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-primary/70 mt-2">
            {t("demoHint")}
          </p>
        </div>

        <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-primary mb-1.5">
              {t("email")}
            </label>
            <input
              id="login-email"
              {...register("email")}
              type="email"
              className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              placeholder={t("emailPlaceholder")}
            />
            {errors.email && (
              <p className="text-red-700 text-xs mt-1">
                {v(errors.email.message)}
              </p>
            )}
          </div>
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="login-password" className="block text-sm font-medium text-primary">
                {t("password")}
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-secondary font-semibold hover:underline"
              >
                {t("forgot")}
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                {...register("password")}
                type={showPassword ? "text" : "password"}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary pr-12"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-primary/70 hover:text-secondary transition-colors"
                aria-label={showPassword ? t("hide") : t("show")}
              >
                {showPassword ? (
                  <MdVisibilityOff className="text-xl" />
                ) : (
                  <MdVisibility className="text-xl" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-red-700 text-xs mt-1">
                {v(errors.password.message)}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60"
          >
            {loading ? t("signingIn") : t("signIn")}
          </button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-primary/10" />
          </div>
          <div className="relative flex justify-center">
            <span className="bg-white px-3 text-xs text-primary/70">or</span>
          </div>
        </div>

        <button
          onClick={handleGoogle}
          className="w-full flex items-center justify-center gap-3 border border-primary/20 py-3 rounded-lg font-medium text-primary hover:bg-primary/5 transition-colors"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          {t("google")}
        </button>

        <p className="text-center text-sm text-primary/70 mt-6">
          {t("noAccount")}{" "}
          <Link
            href="/register"
            className="text-secondary font-semibold hover:underline"
          >
            {t("signUp")}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
