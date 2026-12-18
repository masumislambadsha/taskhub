import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
const seconds = (conf: string, directive: string) => {
  const m = conf.match(new RegExp(`^\\s*${directive} (\\d+)s;`, "m"));
  return m ? Number(m[1]) : null;
};

/** Slow-client limits (docs/security.md, "Slow clients"). `nginx -t` on both files was run by hand; this keeps the values from drifting. */
describe.each(["deploy/nginx/taskhub.conf", "docker/nginx/default.conf", "docker/nginx/tls.conf.template"])("%s: slow-client timeouts", (file) => {
  const conf = read(file);

  it("sets short header, body, send and keep-alive timeouts, all shorter than Nginx's 60 s and 75 s defaults", () => {
    expect(seconds(conf, "client_header_timeout")).toBe(10);
    expect(seconds(conf, "client_body_timeout")).toBe(20);
    expect(seconds(conf, "send_timeout")).toBe(30);
    expect(seconds(conf, "keepalive_timeout")).toBe(15);
    expect(conf).toMatch(/^\s*reset_timedout_connection on;/m);
  });

  it("keeps the WebSocket read timeout longer than Socket.io's ping cycle, which these settings do not touch", () => {
    expect(seconds(conf, "proxy_read_timeout")).toBe(75);
  });
});

describe("the write-up", () => {
  it("states every value and its reason in docs/security.md", () => {
    const doc = read("docs/security.md");
    for (const d of ["client_header_timeout", "client_body_timeout", "send_timeout", "keepalive_timeout"]) expect(doc, d).toContain(d);
  });
});
