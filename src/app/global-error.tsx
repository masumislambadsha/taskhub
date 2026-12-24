"use client";

import { useEffect } from "react";
import { captureLazily } from "@/lib/sentry-lazy";

const button = { padding: "10px 20px", borderRadius: 8, border: "1px solid #ccc", cursor: "pointer" };

/**
 * Renders when the root layout itself fails and replaces the whole document, so there is no translation and no style
 * to rely on: it says the same in English and in Bangla. `retry` asks the server again.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    // Reported once the Sentry SDK has loaded; nothing happens when Sentry is not configured.
    captureLazily(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          textAlign: "center",
          padding: 24,
        }}
      >
        <h1 style={{ fontSize: 28, margin: 0 }}>Something went wrong</h1>
        <p style={{ margin: 0 }}>The page could not be shown. Please try again.</p>
        <p lang="bn" style={{ margin: 0 }}>
          পেজটি দেখানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।
        </p>
        <button onClick={retry} style={button}>
          Try again · <span lang="bn">আবার চেষ্টা করুন</span>
        </button>
        {error.digest && <p style={{ margin: 0, fontSize: 12 }}>{error.digest}</p>}
      </body>
    </html>
  );
}
