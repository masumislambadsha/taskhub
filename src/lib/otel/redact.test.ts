// @vitest-environment node
import { describe, expect, it } from "vitest";
import { redactQueryString, redactUrl, redactingProcessor, scrubSpanAttributes } from "./redact";

describe("span attribute scrubbing", () => {
  it("redacts token, code and search text in a URL, keeping the rest", () => {
    expect(redactUrl("https://app.test/verify-email?token=SECRET&lang=en")).toBe("https://app.test/verify-email?token=[redacted]&lang=en");
    expect(redactUrl("/api/auth/callback/google?code=4%2FABC&state=xyz")).toBe("/api/auth/callback/google?code=[redacted]&state=[redacted]");
    expect(redactUrl("/api/v1/tasks/search?q=my%20secret%20plan&limit=5")).toBe("/api/v1/tasks/search?q=[redacted]&limit=5");
    expect(redactUrl("/reset-password?TOKEN=abc#frag")).toBe("/reset-password?TOKEN=[redacted]");
    expect(redactUrl("/plain/path")).toBe("/plain/path");
  });
  it("redacts a bare query string and names that contain token or secret", () => {
    expect(redactQueryString("?a=1&reset_token=x&client_secret=y")).toBe("?a=1&reset_token=[redacted]&client_secret=[redacted]");
    expect(redactQueryString("page=2&flag")).toBe("page=2&flag");
  });
  it("scrubs http.url, url.full, http.target and url.query on a span, and sensitive headers", () => {
    const attrs: Record<string, unknown> = {
      "http.url": "https://app.test/verify-email?token=SECRET",
      "url.full": "https://app.test/x?code=SECRET",
      "http.target": "/api/v1/tasks/search?q=hello",
      "url.query": "token=SECRET&a=1",
      "http.request.header.authorization": "Bearer SECRET",
      "http.method": "GET",
      "http.status_code": 200,
    };
    scrubSpanAttributes(attrs);
    expect(JSON.stringify(attrs)).not.toContain("SECRET");
    expect(JSON.stringify(attrs)).not.toContain("hello");
    expect(attrs["http.method"]).toBe("GET");
    expect(attrs["http.status_code"]).toBe(200);
    expect(attrs["url.query"]).toBe("token=[redacted]&a=1");
  });
  it("the processor scrubs before the inner processor sees the span", () => {
    const seen: string[] = [];
    const inner = { onStart() {}, onEnd: (s: { attributes: Record<string, unknown> }) => void seen.push(String(s.attributes["http.url"])), forceFlush: async () => {}, shutdown: async () => {} };
    redactingProcessor(inner).onEnd({ attributes: { "http.url": "https://app.test/r?token=SECRET" } });
    expect(seen).toEqual(["https://app.test/r?token=[redacted]"]);
  });
});
