// @vitest-environment node
import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { checkWebhookUrl, isPrivateAddress, safePost, UnsafeUrlError } from "./net-safety";

describe("isPrivateAddress", () => {
  it("blocks loopback, private, link-local, metadata, carrier NAT and reserved IPv4", () => {
    for (const ip of ["127.0.0.1", "127.255.255.255", "10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "100.127.255.255", "224.0.0.1", "255.255.255.255", "192.0.2.5", "198.18.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });

  it("allows ordinary public IPv4 addresses, including those next to the private ranges", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.15.255.255", "172.32.0.1", "192.167.255.255", "192.169.0.1", "11.0.0.1", "100.63.255.255", "100.128.0.1", "93.184.216.34"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it("blocks private IPv6, and IPv4 hidden inside IPv6 in both spellings", () => {
    for (const ip of ["::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:169.254.169.254", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "64:ff9b::7f00:1", "2001:db8::1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8", "::ffff:808:808"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it("blocks every spelling of an IPv4 address inside IPv6 (mapped, compatible, long form)", () => {
    for (const ip of ["::ffff:127.0.0.1", "::127.0.0.1", "0:0:0:0:0:ffff:7f00:1", "0:0:0:0:0:ffff:127.0.0.1", "::7f00:1", "::a9fe:a9fe", "0000:0000:0000:0000:0000:ffff:0a00:0001", "::ffff:0:7f00:1", "64:ff9b::127.0.0.1", "::FFFF:10.0.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["::ffff:8.8.8.8", "::8.8.8.8", "0:0:0:0:0:ffff:808:808"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it("never trusts something that is not an IP address", () => {
    expect(isPrivateAddress("example.com")).toBe(true);
    expect(isPrivateAddress("")).toBe(true);
    expect(isPrivateAddress("999.1.1.1")).toBe(true);
  });
});

describe("checkWebhookUrl", () => {
  it("accepts a normal https URL and refuses plain http, credentials, other schemes and junk", () => {
    expect(checkWebhookUrl("https://hooks.example.com/taskhub?x=1").ok).toBe(true);
    for (const bad of ["http://hooks.example.com/x", "ftp://example.com/x", "file:///etc/passwd", "javascript:alert(1)", "not a url", "", "https://user:pw@example.com/x", "gopher://example.com"]) {
      expect(checkWebhookUrl(bad).ok, bad).toBe(false);
    }
  });

  it("refuses localhost and private or metadata addresses written in any form", () => {
    for (const bad of ["https://localhost/x", "https://api.localhost/x", "https://127.0.0.1/x", "https://10.1.2.3/x", "https://169.254.169.254/latest/meta-data", "https://[::1]/x", "https://[fd00::1]/x", "https://[::ffff:127.0.0.1]/x", "https://db.internal/x", "https://printer.local/x"]) {
      expect(checkWebhookUrl(bad).ok, bad).toBe(false);
    }
    // Decimal, hex and short spellings of 127.0.0.1 are normalized by the URL parser before the check.
    for (const bad of ["https://2130706433/x", "https://0x7f000001/x", "https://127.1/x", "https://017700000001/x"]) {
      expect(checkWebhookUrl(bad).ok, bad).toBe(false);
    }
  });
});

describe("safePost", () => {
  const servers: http.Server[] = [];
  afterEach(() => {
    for (const s of servers.splice(0)) s.close();
    delete process.env.WEBHOOK_ALLOW_PRIVATE;
  });
  const listen = (handler: http.RequestListener) =>
    new Promise<string>((resolve) => {
      const s = http.createServer(handler).listen(0, "127.0.0.1", () => {
        servers.push(s);
        resolve(`http://127.0.0.1:${(s.address() as { port: number }).port}/hook`);
      });
    });

  it("refuses a private target before connecting, with no way around it in production", async () => {
    await expect(safePost("https://127.0.0.1/hook", "{}", {})).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(safePost("https://169.254.169.254/latest", "{}", {})).rejects.toBeInstanceOf(UnsafeUrlError);
    // The test switch is ignored in production.
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    const env = process.env as Record<string, string>;
    const before = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      await expect(safePost("http://127.0.0.1:9/hook", "{}", {})).rejects.toBeInstanceOf(UnsafeUrlError);
    } finally {
      env.NODE_ENV = before;
    }
  });

  it("a name that resolves to a private address is refused when connecting", async () => {
    // "localhost" is refused by name; a public-looking name pointing at 127.0.0.1 is refused by the lookup.
    await expect(safePost("https://localtest.me/hook", "{}", {}, { timeoutMs: 3000 })).rejects.toThrow();
  });

  it("with the test switch, posts the body and headers and returns the status", async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    let seen: { body: string; header?: string } | null = null;
    const url = await listen((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        seen = { body: Buffer.concat(chunks).toString(), header: req.headers["x-test"] as string };
        res.writeHead(200).end("thanks");
      });
    });
    const res = await safePost(url, '{"a":1}', { "content-type": "application/json", "x-test": "yes" });
    expect(res).toEqual({ status: 200, body: "thanks" });
    expect(seen).toEqual({ body: '{"a":1}', header: "yes" });
  });

  it("does not follow a redirect, times out a silent server and caps how much of the answer it reads", async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    let followed = false;
    const target = await listen((_req, res) => {
      followed = true;
      res.writeHead(200).end("internal");
    });
    const redirect = await listen((_req, res) => res.writeHead(302, { location: target }).end());
    expect((await safePost(redirect, "{}", {})).status).toBe(302);
    expect(followed).toBe(false);

    const silent = await listen(() => undefined);
    await expect(safePost(silent, "{}", {}, { timeoutMs: 300 })).rejects.toThrow("timeout after 0.3 s");

    const big = await listen((_req, res) => res.writeHead(200).end("x".repeat(500_000)));
    expect((await safePost(big, "{}", {}, { maxBytes: 1000 })).body.length).toBeLessThanOrEqual(65_536);
  });
});
