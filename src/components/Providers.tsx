"use client";

import { SessionProvider } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider as ReduxProvider } from "react-redux";
import { store } from "@/store";
import { Toaster } from "react-hot-toast";
import { useEffect, useState } from "react";
import axios from "axios";
import { registerServiceWorker } from "@/lib/push-client";
import { installRetry } from "@/lib/client-retry";
import { LazyMotion, MotionConfig } from "framer-motion";
import SmoothScroll from "./SmoothScroll";

// The `m` components used across the app only animate once this chunk has arrived, after the first paint.
const loadMotionFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  // The service worker (offline page, push) is only installed in production builds.
  // Short retries for reads and for writes that carry an Idempotency-Key (see src/lib/client-retry.ts).
  useEffect(() => installRetry(axios), []);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") void registerServiceWorker();
    // The device ID used to live in local storage; it is now an httpOnly cookie the server sets.
    try {
      window.localStorage.removeItem("taskhub-device-id");
    } catch {
      // storage blocked: nothing to remove
    }
  }, []);

  return (
    <SessionProvider>
      <ReduxProvider store={store}>
        <QueryClientProvider client={queryClient}>
          <LazyMotion features={loadMotionFeatures}>
            <MotionConfig reducedMotion="user">
              <SmoothScroll>{children}</SmoothScroll>
            </MotionConfig>
          </LazyMotion>
          <Toaster
            position="bottom-center"
            toastOptions={{
              style: {
                background: "#004030",
                color: "#FFF9E5",
                borderRadius: "8px",
              },
              success: {
                iconTheme: { primary: "#4A9782", secondary: "#FFF9E5" },
              },
            }}
          />
        </QueryClientProvider>
      </ReduxProvider>
    </SessionProvider>
  );
}
