// @vitest-environment node
import { execFile } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { promisify } from "node:util";
import mongoose, { Schema, type Connection } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureIndexes } from "./db-indexes";

let mongod: MongoMemoryServer;
let conn: Connection;
const uri = (name: string) => mongod.getUri(name);
const names = async (collection: string) => Object.keys(await conn.collection(collection).indexInformation()).sort();
const collections = async (db: Connection) => (await db.db!.listCollections().toArray()).map((c) => c.name).sort();

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
});
afterAll(async () => {
  await mongod.stop();
});
beforeEach(async () => {
  conn = await mongoose.createConnection(uri("indexes"), { autoCreate: false, autoIndex: false }).asPromise();
});
afterEach(async () => {
  await conn.dropDatabase();
  await conn.close();
});

describe("ensureIndexes", () => {
  const people = () => conn.model("Person", new Schema({ email: { type: String, unique: true }, city: { type: String, index: true } }), "people");

  it("creates what is missing, once, and leaves an index of someone else alone", async () => {
    const Person = people();
    const Note = conn.model("Note", new Schema({ text: String }), "notes");
    expect(await ensureIndexes([Person, Note])).toEqual({ created: ['people {"city":1}', 'people {"email":1} (unique)'], dropped: [], failed: [] });
    expect(await collections(conn)).toEqual(["notes", "people"]);

    await Person.collection.createIndex({ madeByHand: 1 });
    expect(await ensureIndexes([Person, Note])).toEqual({ created: [], dropped: [], failed: [] });
    expect(await names("people")).toEqual(["_id_", "city_1", "email_1", "madeByHand_1"]);
  });

  it("says which index cannot be created, without repeating the value, and still creates the others", async () => {
    const Person = people();
    await Person.collection.insertMany([{ email: "rahim@example.com" }, { email: "rahim@example.com" }]);
    const report = await ensureIndexes([Person]);
    expect(report.created).toEqual(['people {"city":1}']);
    expect(report.failed).toHaveLength(1);
    expect(report.failed[0]).toMatch(/^people \{"email":1\} \(unique\): .*duplicate key/);
    expect(report.failed[0]).not.toContain("rahim");
  });

  describe("a unique index from an older version of the code", () => {
    // The field was called `token` once, and the rule about flags had no condition.
    const old = async () => {
      await conn.collection("resets").createIndex({ token: 1 }, { unique: true });
      await conn.collection("flags").createIndex({ taskId: 1 }, { unique: true });
      const Reset = conn.model("Reset", new Schema({ tokenHash: { type: String, unique: true } }), "resets");
      const Flag = conn.model("Flag", new Schema({ taskId: String }).index({ taskId: 1 }, { unique: true, partialFilterExpression: { taskId: { $exists: true } } }), "flags");
      return { Reset, Flag };
    };

    it("lets in only one document, and goes away while the collection is empty", async () => {
      const { Reset, Flag } = await old();
      await Reset.create({ tokenHash: "a" });
      await expect(Reset.create({ tokenHash: "b" })).rejects.toThrow(/duplicate key/);
      await Reset.deleteMany({});

      expect(await ensureIndexes([Reset, Flag])).toEqual({
        created: ['flags {"taskId":1} (unique)', 'resets {"tokenHash":1} (unique)'],
        dropped: ['flags {"taskId":1} (unique)', 'resets {"token":1} (unique)'],
        failed: [],
      });
      await Reset.create([{ tokenHash: "a" }, { tokenHash: "b" }]);
      await Flag.create([{}, {}, { taskId: "1" }]);
      await expect(Flag.create({ taskId: "1" })).rejects.toThrow(/duplicate key/);
    });

    it("stays and is reported when the collection has data", async () => {
      const { Reset } = await old();
      await Reset.create({ tokenHash: "a" });
      const report = await ensureIndexes([Reset]);
      expect(report.dropped).toEqual([]);
      expect(report.failed).toEqual([expect.stringMatching(/^resets \{"token":1\} \(unique\): .*has data.*drop "token_1"/)]);
      expect(await names("resets")).toEqual(["_id_", "tokenHash_1", "token_1"]);
    });
  });
});

describe("the start of a server", () => {
  /** Connects like a page does, asks one question, and returns what the database holds afterwards. */
  async function start(): Promise<string[]> {
    const fresh = new mongoose.Mongoose(); // as in a new process
    vi.resetModules();
    vi.doMock("mongoose", () => ({ default: fresh, Schema: fresh.Schema }));
    delete (globalThis as { mongoose?: unknown }).mongoose;
    vi.stubEnv("MONGODB_URI", uri("start"));
    const { connectDB } = await import("./db");
    const { default: Task } = await import("@/models/Task");
    await connectDB();
    await Task.init();
    expect(await Task.find()).toEqual([]);
    const made = await collections(fresh.connection);
    await fresh.connection.dropDatabase();
    await fresh.disconnect();
    return made;
  }
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("mongoose");
  });

  it("creates nothing on Vercel, and prepares an empty database everywhere else", async () => {
    vi.stubEnv("VERCEL", "1");
    expect(await start()).toEqual([]);
    vi.stubEnv("VERCEL", undefined);
    expect(await start()).toEqual(["tasks"]);
  });
});

describe("npm run db:indexes", () => {
  const run = (env: Record<string, string>) =>
    promisify(execFile)("node_modules/.bin/tsx", ["scripts/db-indexes.ts"], { env: { ...process.env, VERCEL: "", VERCEL_ENV: "", MONGODB_URI: uri("indexes"), ...env } }).then(
      ({ stdout }) => ({ code: 0, out: stdout }),
      (e: { code: number; stderr: string }) => ({ code: e.code, out: e.stderr }),
    );

  it("every production deployment on Vercel runs it, because the server there does not", () => {
    expect(JSON.parse(readFileSync("vercel.json", "utf8")).buildCommand).toBe("npm run db:indexes && npm run build");
  });

  it("covers every model, and a second run has nothing to do", async () => {
    const files = readdirSync("src/models").filter((f) => f.endsWith(".ts")).length;
    expect((await run({ VERCEL: "1", VERCEL_ENV: "production" })).out).toMatch(new RegExp(`${files} collections checked, [1-9]\\d+ indexes created, 0 dropped`));
    expect(await collections(conn)).toHaveLength(files);
    expect((await run({})).out).toContain(`${files} collections checked, 0 indexes created, 0 dropped.`);
  }, 60_000);

  it("leaves the database alone when Vercel builds a preview", async () => {
    expect((await run({ VERCEL: "1", VERCEL_ENV: "preview" })).out).toContain("the database stays as it is");
    expect(await collections(conn)).toEqual([]);
  }, 30_000);

  it("fails, so that the old version stays online, when an index cannot be created", async () => {
    await conn.collection("idempotencykeys").insertMany([{ userId: "a", key: "same" }, { userId: "a", key: "same" }]);
    const { code, out } = await run({});
    expect(code).toBe(1);
    expect(out).toContain("1 indexes are not as the code needs them");
  }, 30_000);
});
