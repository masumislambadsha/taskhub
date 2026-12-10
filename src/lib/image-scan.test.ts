import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");

/** The image scan itself only runs in CI (Trivy is not available offline); these checks keep its settings from drifting. */
describe("container image scan in CI", () => {
  const ci = read(".github/workflows/ci.yml");
  const job = ci.slice(ci.indexOf("  image-scan:"), ci.indexOf("# ── Production"));

  it("uses the official Trivy action, pinned to a full version tag", () => {
    expect(job).toMatch(/uses: aquasecurity\/trivy-action@v\d+\.\d+\.\d+\s/);
    expect(job).not.toMatch(/trivy-action@(master|main|latest|v\d+\s)/);
  });

  it("scans all three images (web, worker, realtime) in a matrix, built the way the docker job builds them", () => {
    expect(job).toContain("matrix:");
    expect(job).toContain("fail-fast: false");
    for (const name of ["web", "worker", "realtime"]) expect(job).toContain(`- name: ${name}`);
    // The same context, target and cache scope as the `docker` job, so its layer cache is reused.
    const docker = ci.slice(ci.indexOf("  docker:"), ci.indexOf("  image-scan:"));
    expect(docker).toMatch(/context: \.\n\s+target: web/);
    expect(docker).toMatch(/context: \.\n\s+target: worker/);
    expect(docker).toMatch(/context: \.\/server\n/);
    expect(job).toMatch(/- name: web\n\s+context: \.\n\s+target: web\n\s+cache_scope: root/);
    expect(job).toMatch(/- name: worker\n\s+context: \.\n\s+target: worker\n\s+cache_scope: root/);
    expect(job).toMatch(/- name: realtime\n\s+context: \.\/server\n\s+target: ""\n\s+cache_scope: realtime/);
    expect(job).toContain("image-ref: taskhub-${{ matrix.name }}:scan");
  });

  it("fails the build on fixable HIGH and CRITICAL findings", () => {
    expect(job).toContain("load: true");
    expect(job).toMatch(/severity: HIGH,CRITICAL/);
    expect(job).toMatch(/ignore-unfixed: true/);
    expect(job).toMatch(/exit-code: "1"/);
  });

  it("reads the allow-list file, and every entry in it has a reason and an expiry date", () => {
    const file = job.match(/trivyignores: (\S+)/)![1];
    const text = read(file);
    expect(text).toMatch(/^vulnerabilities:/m);
    const entries = text.split(/^ {2}- id: /m).slice(1);
    for (const e of entries) {
      expect(e, e).toMatch(/^\S+/);
      expect(e, e).toMatch(/statement: .{30,}/);
      const expiry = e.match(/expired_at: (\d{4}-\d{2}-\d{2})/);
      expect(expiry, `entry without expired_at: ${e}`).not.toBeNull();
      expect(new Date(expiry![1]).getTime(), `expired entry: ${e}`).toBeGreaterThan(Date.now());
    }
  });
});
