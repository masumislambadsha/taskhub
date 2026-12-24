import type { Metadata } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import "./globals.css";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { rootMessages } from "@/i18n/scopes";
import "@fontsource-variable/noto-sans-bengali";
import Providers from "@/components/Providers";
import CommandBox from "@/components/navigator/CommandBox";
import CallOverlay from "@/components/calls/CallOverlay";
import { startDueJobs } from "@/lib/jobs/after-response";

/** Background work after a page counts towards the page's time limit. See JOB_MAX_DURATION_S in src/lib/jobs/runner.ts. */
export const maxDuration = 60;

const manrope = localFont({
  src: "./fonts/manrope-latin-wght-normal.woff2",
  variable: "--font-headline",
  weight: "200 800",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  variable: "--font-body",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TaskHub | Micro-Task Marketplace",
  description:
    "Post small online tasks, or earn coins by doing them. A portfolio project with held rewards, a coin ledger and three payment gateways.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
  },
  openGraph: {
    title: "TaskHub | Micro-Task Marketplace",
    description:
      "Post small online tasks, or earn coins by doing them. The reward is held until the work is approved.",
    type: "website",
    images: [{ url: "/logo.svg" }],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Without a worker process, page views are what keeps the background work going. It runs after the response.
  startDueJobs();
  const [locale, messages, requestHeaders] = await Promise.all([getLocale(), getMessages(), headers()]);
  // Set by src/proxy.ts for this request; the Content-Security-Policy only lets scripts with it run.
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  return (
    <html lang={locale} className={`${manrope.variable} ${inter.variable}`}>
      <head>
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.setAttribute("data-theme","dark");}}catch(e){}})();`,
          }}
        />
      </head>
      <body
        className="min-h-screen bg-background text-on-background antialiased"
        suppressHydrationWarning
      >
        <NextIntlClientProvider locale={locale} messages={rootMessages(messages)}>
          <Providers>
            {children}
            <CommandBox />
            <CallOverlay />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
