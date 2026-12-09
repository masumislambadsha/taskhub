// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/**
 * The backup and restore scripts run against stand-in `mongodump`, `mongorestore` and `aws` programs that record how
 * they were called. This checks the script logic (naming, size check, retention, safety checks); it does not prove
 * that real mongodump or a real bucket accepts it.
 */
const root = process.cwd();
let dir: string;
let calls: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "backup-test-"));
  calls = path.join(dir, "calls.log");
  fs.mkdirSync(path.join(dir, "bin"));
  const stub = (name: string, body: string) => {
    fs.writeFileSync(path.join(dir, "bin", name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
  };
  // mongodump writes `$DUMP_BYTES` bytes to the --archive path and records the config file's content.
  stub("mongodump", `echo "mongodump $*" >> "${calls}"
for a in "$@"; do case "$a" in --archive=*) out="\${a#--archive=}";; --config=*) cfg="\${a#--config=}";; esac; done
cat "$cfg" >> "${calls}.cfg"; stat -c %a "$cfg" >> "${calls}.perm"
head -c "\${DUMP_BYTES:-5000}" /dev/zero > "$out"`);
  stub("mongorestore", `echo "mongorestore $*" >> "${calls}"
for a in "$@"; do case "$a" in --config=*) cfg="\${a#--config=}";; esac; done
cat "$cfg" >> "${calls}.restorecfg"
if [ -n "\${RESTORE_ZERO:-}" ]; then echo "2026-01-01T00:00:00.000+0000	0 document(s) restored successfully. 0 document(s) failed to restore."; fi`);
  // `aws ... s3 ls` prints $LISTING; cp and rm are recorded.
  stub("aws", `echo "aws $*" >> "${calls}"
case " $* " in
  *" ls "*) printf '%s' "\${LISTING:-}" ;;
  *" cp "*) last="\${@: -1}"; if [ -n "\${COPY_SRC_BYTES:-}" ]; then head -c "$COPY_SRC_BYTES" /dev/zero > "$last"; fi ;;
esac
exit 0`);
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const env = (extra: Record<string, string> = {}) => ({
  ...process.env,
  PATH: `${path.join(dir, "bin")}:${process.env.PATH}`,
  MONGODB_URI: "mongodb+srv://user:SECRETPASS@cluster.example.test/taskhub",
  BACKUP_BUCKET: "s3://bucket/taskhub/",
  ...extra,
});
const run = (script: string, args: string[], e: NodeJS.ProcessEnv) => spawnSync("bash", [path.join(root, "scripts", script), ...args], { env: e, encoding: "utf8" });
const log = () => (fs.existsSync(calls) ? fs.readFileSync(calls, "utf8") : "");

const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86400_000);
  return d.toISOString().slice(0, 10).replaceAll("-", "");
};
const listing = (offsets: number[]) => offsets.map((o) => `2026-01-01 00:00:00      5000 taskhub-${day(o)}T021700Z.archive.gz`).concat("2026-01-01 00:00:00      12 notes.txt").join("\n");

describe("backup-mongo.sh", () => {
  it("dumps, uploads under a dated name, and keeps the URI off the command line", () => {
    const r = run("backup-mongo.sh", [], env());
    expect(r.status, r.stderr).toBe(0);
    const out = log();
    expect(out).toMatch(/aws s3 cp --only-show-errors \/\S+\/taskhub-\d{8}T\d{6}Z\.archive\.gz s3:\/\/bucket\/taskhub\/taskhub-\d{8}T\d{6}Z\.archive\.gz/);
    expect(out).not.toContain("SECRETPASS"); // not in any command line
    expect(r.stdout + r.stderr).not.toContain("SECRETPASS");
    expect(fs.readFileSync(`${calls}.cfg`, "utf8")).toContain("SECRETPASS"); // it reaches mongodump through the config file
    expect(fs.readFileSync(`${calls}.perm`, "utf8").trim()).toBe("600");
  });

  it("uses the custom endpoint for R2 or B2 on every storage call", () => {
    run("backup-mongo.sh", [], env({ BACKUP_S3_ENDPOINT: "https://acct.r2.example.test", LISTING: listing([-1]) }));
    const awsLines = log().split("\n").filter((l) => l.startsWith("aws "));
    expect(awsLines.length).toBeGreaterThanOrEqual(2);
    expect(awsLines.every((l) => l.includes("--endpoint-url https://acct.r2.example.test"))).toBe(true);
  });

  it("deletes only backups older than the retention window, never other files, and only after uploading", () => {
    const r = run("backup-mongo.sh", [], env({ LISTING: listing([-1, -13, -15, -40]), BACKUP_KEEP_DAYS: "14" }));
    expect(r.status, r.stderr).toBe(0);
    const lines = log().split("\n");
    const rm = lines.filter((l) => l.includes(" rm "));
    expect(rm).toHaveLength(2);
    expect(rm.join("\n")).toContain(`taskhub-${day(-15)}T021700Z`);
    expect(rm.join("\n")).toContain(`taskhub-${day(-40)}T021700Z`);
    expect(rm.join("\n")).not.toContain("notes.txt");
    expect(rm.join("\n")).not.toContain(`taskhub-${day(-13)}`);
    expect(lines.findIndex((l) => l.includes(" cp "))).toBeLessThan(lines.findIndex((l) => l.includes(" rm ")));
  });

  it("refuses to upload or delete anything when the dump is empty", () => {
    const r = run("backup-mongo.sh", [], env({ DUMP_BYTES: "10", LISTING: listing([-40]) }));
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/refusing to upload/);
    expect(log()).not.toMatch(/aws s3 cp|aws .* rm /);
  });

  it("stops before dumping when a setting is missing or the retention is not a number", () => {
    expect(run("backup-mongo.sh", [], { ...env(), MONGODB_URI: "" }).status).not.toBe(0);
    expect(run("backup-mongo.sh", [], { ...env(), BACKUP_BUCKET: "" }).status).not.toBe(0);
    expect(run("backup-mongo.sh", [], env({ BACKUP_KEEP_DAYS: "abc" })).status).toBe(2);
    expect(log()).not.toContain("mongodump");
  });
});

describe("restore-mongo.sh", () => {
  it("restores a local file into RESTORE_URI with --drop", () => {
    const file = path.join(dir, "x.archive.gz");
    fs.writeFileSync(file, Buffer.alloc(2000));
    const r = run("restore-mongo.sh", [file], env({ RESTORE_URI: "mongodb://localhost/restore_test" }));
    expect(r.status, r.stderr).toBe(0);
    expect(log()).toMatch(/mongorestore --config=\S+ --archive=\S*x\.archive\.gz --gzip --drop/);
    expect(log()).not.toContain("SECRETPASS");
    expect(r.stdout).toContain("ledger:reconcile");
  });

  it("'latest' picks the newest backup in the bucket", () => {
    const r = run("restore-mongo.sh", ["latest"], env({ RESTORE_URI: "mongodb://localhost/restore_test", LISTING: listing([-3, -1, -9]), COPY_SRC_BYTES: "3000" }));
    expect(r.status, r.stderr).toBe(0);
    expect(log()).toContain(`taskhub/taskhub-${day(-1)}T021700Z.archive.gz`);
    expect(log()).not.toContain(`taskhub-${day(-3)}T`);
  });

  it("refuses to restore into the same database as MONGODB_URI unless told it is production", () => {
    const file = path.join(dir, "x.archive.gz");
    fs.writeFileSync(file, Buffer.alloc(2000));
    const same = env({ RESTORE_URI: "mongodb+srv://user:SECRETPASS@cluster.example.test/taskhub" });
    const r = run("restore-mongo.sh", [file], same);
    expect(r.status).toBe(2);
    expect(log()).not.toContain("mongorestore");
    expect(run("restore-mongo.sh", [file], { ...same, I_KNOW_THIS_IS_PRODUCTION: "yes" }).status).toBe(0);
  });

  it("needs RESTORE_URI and a source", () => {
    expect(run("restore-mongo.sh", ["latest"], env()).status).not.toBe(0);
    expect(run("restore-mongo.sh", [], env({ RESTORE_URI: "mongodb://x/y" })).status).not.toBe(0);
    void execFileSync;
  });
});

describe("restore-mongo.sh database mapping", () => {
  const file = () => {
    const f = path.join(dir, "x.archive.gz");
    fs.writeFileSync(f, "x");
    return f;
  };

  // Found in the local restore drill: with the database name in the URI, mongorestore filtered on it, the archive
  // held `taskhub`, and 0 documents were restored with exit code 0. The name must go through --nsFrom and --nsTo.
  it("restores the archive's database into the database named in RESTORE_URI, with no database name in the URI it passes on", () => {
    const r = run("restore-mongo.sh", [file()], env({ RESTORE_URI: "mongodb://user:pw@localhost:27018/taskhub_restore_test?directConnection=true" }));
    expect(r.status, r.stderr).toBe(0);
    expect(log()).toContain("--nsFrom=taskhub.* --nsTo=taskhub_restore_test.*");
    const cfg = fs.readFileSync(`${calls}.restorecfg`, "utf8");
    expect(cfg).toContain('uri: "mongodb://user:pw@localhost:27018/?directConnection=true"');
    expect(cfg).not.toContain("taskhub_restore_test");
  });

  it("takes the archive's database name from RESTORE_SOURCE_DB", () => {
    const r = run("restore-mongo.sh", [file()], env({ RESTORE_URI: "mongodb://localhost/check", RESTORE_SOURCE_DB: "prod" }));
    expect(r.status, r.stderr).toBe(0);
    expect(log()).toContain("--nsFrom=prod.* --nsTo=check.*");
  });

  it("fails when mongorestore says it restored nothing", () => {
    const r = run("restore-mongo.sh", [file()], env({ RESTORE_URI: "mongodb://localhost/restore_test", RESTORE_ZERO: "1" }));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("restored 0 documents");
  });

  it("refuses a RESTORE_URI that names no database", () => {
    const r = run("restore-mongo.sh", [file()], env({ RESTORE_URI: "mongodb://localhost:27017" }));
    expect(r.status).toBe(2);
    expect(log()).not.toContain("mongorestore");
  });
});
