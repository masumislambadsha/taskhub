"use client";

import { MdAddAPhoto, MdArrowBack, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { useState, Suspense } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema, RegisterFormData } from "@/lib/validators/auth";
import Link from "next/link";
import toast from "react-hot-toast";
import axios from "axios";
import { useApiError } from "@/lib/use-api-error";
import { useValidationText } from "@/lib/use-validation-text";
import { useTranslations } from "next-intl";
import NamedIcon from "@/components/ui/NamedIcon";

const GoogleIcon = () => (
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
);

const Divider = ({ label = "or" }: { label?: string }) => (
  <div className="relative my-5">
    <div className="absolute inset-0 flex items-center">
      <div className="w-full border-t border-primary/10" />
    </div>
    <div className="relative flex justify-center">
      <span className="bg-white px-3 text-xs text-primary/70">{label}</span>
    </div>
  </div>
);

function RegisterForm() {
  const t = useTranslations("auth.register");
  const errorText = useApiError();
  const v = useValidationText();
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState(params.get("role") ? 2 : 1);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: (params.get("role") as "worker" | "buyer") || "worker",
    },
  });

  const role = watch("role");

  async function handleGoogle() {
    await signIn("google", { callbackUrl: "/worker/dashboard" });
  }

  async function onSubmit(data: RegisterFormData) {
    setLoading(true);
    try {
      // A referral code from an invitation link (?ref=CODE). An unknown code is ignored by the server.
      const ref = params.get("ref") ?? undefined;
      await axios.post("/api/v1/auth/register", { ...data, ...(ref ? { ref } : {}) });
      const res = await signIn("credentials", {
        email: data.email,
        password: data.password,
        redirect: false,
      });
      if (res?.error) {
        // Sign-up answers the same for a new and a taken address, so a failed sign-in here means the address already had
        // an account with another password (its owner has been emailed). Say only what is true for both.
        toast.success(t("checkEmail"));
        router.push("/login");
        return;
      }
      toast.success(t("welcome"));
      router.push(
        data.role === "buyer" ? "/buyer/dashboard" : "/worker/dashboard",
      );
    } catch (err: unknown) {
      toast.error(axios.isAxiosError(err) ? errorText(err) : t("failed"));
    } finally {
      setLoading(false);
    }
  }

  if (step === 1) {
    return (
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-xl border border-primary/5 p-8">
          <h1 className="font-headline text-2xl font-bold text-primary mb-2">
            {t("join")}
          </h1>
          <p className="text-primary/70 text-sm mb-8">
            {t("howUse")}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            {(["worker", "buyer"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setValue("role", r);
                  setStep(2);
                }}
                className={`p-6 rounded-xl border-2 text-center transition-all flex items-center justify-center flex-col ${role === r ? "border-secondary bg-secondary/5" : "border-primary/10 hover:border-secondary/50"}`}
              >
                <NamedIcon name={r === "worker" ? "engineering" : "business_center"} className="text-secondary text-xl" />
                <div className="font-bold text-primary">{t(r)}</div>
                <div className="text-xs text-primary/70 mt-1">
                  {r === "worker" ? t("workerDesc") : t("buyerDesc")}
                </div>
              </button>
            ))}
          </div>

          <Divider label={t("orSignUpWith")} />

          <button
            type="button"
            onClick={handleGoogle}
            className="w-full flex items-center justify-center gap-3 border border-primary/20 py-3 rounded-lg font-medium text-primary hover:bg-primary/5 transition-colors"
          >
            <GoogleIcon />
            {t("google")}
          </button>

          <p className="text-center text-sm text-primary/70 mt-5">
            {t("haveAccount")}{" "}
            <Link
              href="/login"
              className="text-secondary font-semibold hover:underline"
            >
              {t("signIn")}
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-2xl shadow-xl border border-primary/5 p-4 sm:p-8">
        <button
          type="button"
          onClick={() => setStep(1)}
          className="flex items-center gap-1 text-sm text-primary/70 hover:text-primary mb-6"
        >
          <MdArrowBack className="text-xl" /> {t("back")}
        </button>
        <h1 className="font-headline text-2xl font-bold text-primary mb-1">
          {t("create")}
        </h1>
        <p className="text-primary/70 text-sm mb-6">
          {t("signingUpAs")}{" "}
          <span className="font-semibold text-secondary">
            {t(role === "buyer" ? "buyer" : "worker")}
          </span>
        </p>

        <button
          type="button"
          onClick={handleGoogle}
          className="w-full flex items-center justify-center gap-3 border border-primary/20 py-3 rounded-lg font-medium text-primary hover:bg-primary/5 transition-colors mb-2"
        >
          <GoogleIcon />
          {t("google")}
        </button>

        <Divider label={t("orFill")} />

        <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label htmlFor="register-photo-url" className="block text-sm font-medium text-primary mb-2">
              {t("photo")} <span className="text-primary/70">({t("optional")})</span>
            </label>
            <div className="flex items-center gap-4">
              <div className="relative w-20 h-20 rounded-full border-2 border-dashed border-primary/20 bg-background flex items-center justify-center overflow-hidden shrink-0">
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview}
                    alt={t("preview")}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <MdAddAPhoto className="text-primary/30 text-3xl" />
                )}
              </div>
              <p className="flex-1 text-xs text-primary/70">
                {t("photoHint")}
              </p>
            </div>
            <input
              id="register-photo-url"
              {...register("photoUrl")}
              type="url"
              className="mt-2 w-full px-4 py-2.5 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary text-sm"
              placeholder="https://..."
              onChange={(e) => {
                register("photoUrl").onChange(e);
                setPreview(e.target.value || null);
              }}
            />
          </div>

          <div>
            <label htmlFor="register-name" className="block text-sm font-medium text-primary mb-1.5">
              {t("fullName")}
            </label>
            <input
              id="register-name"
              {...register("name")}
              className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              placeholder={t("namePlaceholder")}
            />
            {errors.name && (
              <p className="text-red-700 text-xs mt-1">{v(errors.name.message)}</p>
            )}
          </div>

          <div>
            <label htmlFor="register-email" className="block text-sm font-medium text-primary mb-1.5">
              {t("email")}
            </label>
            <input
              id="register-email"
              {...register("email")}
              type="email"
              className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary"
              placeholder="you@example.com"
            />
            {errors.email && (
              <p className="text-red-700 text-xs mt-1">
                {v(errors.email.message)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="register-password" className="block text-sm font-medium text-primary mb-1.5">
              {t("password")}
            </label>
            <div className="relative">
              <input
                id="register-password"
                {...register("password")}
                type={showPassword ? "text" : "password"}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary pr-12"
                placeholder={t("passwordPlaceholder")}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-primary/70 hover:text-secondary transition-colors"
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

          <div>
            <label htmlFor="register-confirm-password" className="block text-sm font-medium text-primary mb-1.5">
              {t("confirmPassword")}
            </label>
            <div className="relative">
              <input
                id="register-confirm-password"
                {...register("confirmPassword")}
                type={showConfirmPassword ? "text" : "password"}
                className="w-full px-4 py-3 rounded-lg border border-primary/20 bg-background focus:outline-none focus:ring-2 focus:ring-secondary text-primary pr-12"
                placeholder={t("repeatPlaceholder")}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-primary/70 hover:text-secondary transition-colors"
              >
                {showConfirmPassword ? (
                  <MdVisibilityOff className="text-xl" />
                ) : (
                  <MdVisibility className="text-xl" />
                )}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-red-700 text-xs mt-1">
                {v(errors.confirmPassword.message)}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60 mt-2"
          >
            {loading ? t("creating") : t("createAccount")}
          </button>
        </form>

        <p className="text-center text-sm text-primary/70 mt-5">
          {t("haveAccount")}{" "}
          <Link
            href="/login"
            className="text-secondary font-semibold hover:underline"
          >
            {t("signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
