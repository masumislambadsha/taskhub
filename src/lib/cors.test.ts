import { describe, expect, it } from "vitest";
import { allowedOrigins, corsHeaders, isOpenCorsPath } from "./cors";

const env = {
  NEXT_PUBLIC_APP_URL: "https://taskhub.example.com/",
  NEXTAUTH_URL: "https://taskhub.example.com",
  CORS_ALLOWED_ORIGINS: "https://app.partner.test, not a url ,http://localhost:8081",
};

describe("CORS", () => {
  it("opens only the token and public routes to every origin", () => {
    for (const p of ["/api/mcp", "/api/openapi", "/api/health", "/api/v1/external/tasks", "/api/v1/external/submissions/abc"]) {
      expect(isOpenCorsPath(p), p).toBe(true);
      expect(corsHeaders(p, "https://evil.test", env)["Access-Control-Allow-Origin"]).toBe("*");
    }
    for (const p of ["/api/v1/wallet", "/api/v1/auth/login", "/api/v1/externalx", "/api/health-secret", "/api/v1/admin/users"]) {
      expect(isOpenCorsPath(p), p).toBe(false);
    }
  });

  it("builds the allow-list from the site's own URL and CORS_ALLOWED_ORIGINS, dropping junk", () => {
    expect(allowedOrigins(env)).toEqual(["https://taskhub.example.com", "https://app.partner.test", "http://localhost:8081"]);
    expect(allowedOrigins({})).toEqual([]);
  });

  it("echoes a listed origin (never *) on private routes, with Vary: Origin", () => {
    const h = corsHeaders("/api/v1/wallet", "https://app.partner.test", env);
    expect(h["Access-Control-Allow-Origin"]).toBe("https://app.partner.test");
    expect(h.Vary).toBe("Origin");
  });

  it("gives an unlisted origin, or none, no allow-origin header on private routes", () => {
    for (const origin of ["https://evil.test", "https://taskhub.example.com.evil.test", "null", null]) {
      const h = corsHeaders("/api/v1/wallet", origin, env);
      expect(h["Access-Control-Allow-Origin"]).toBeUndefined();
      expect(h.Vary).toBe("Origin");
    }
  });

  it("never allows credentials", () => {
    expect(corsHeaders("/api/mcp", "https://x.test", env)["Access-Control-Allow-Credentials"]).toBeUndefined();
    expect(corsHeaders("/api/v1/wallet", "https://app.partner.test", env)["Access-Control-Allow-Credentials"]).toBeUndefined();
  });
});
