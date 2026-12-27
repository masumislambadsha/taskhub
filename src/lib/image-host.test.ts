import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { imageHostUrl, storeImage } from "./image-host";

const REAL = "https://api.imgbb.com/1/upload";
const env = (url?: string) => ({ E2E_IMGBB_API_URL: url }) as unknown as NodeJS.ProcessEnv;

describe("imageHostUrl (the test-only fake picture host)", () => {
  it("is imgbb unless the variable names a plain-HTTP address of this machine", () => {
    expect(imageHostUrl(env())).toBe(REAL);
    expect(imageHostUrl(env("http://127.0.0.1:3106/1/upload"))).toBe("http://127.0.0.1:3106/1/upload");
    expect(imageHostUrl(env("http://localhost:3106/1/upload"))).toBe("http://localhost:3106/1/upload");
    for (const other of ["http://evil.example.com:80/", "https://localhost:3106/", "http://localhost/", "http://localhost.evil.example:3106/", "not a url", ""]) {
      expect(imageHostUrl(env(other)), other).toBe(REAL);
    }
  });
});

describe("storeImage", () => {
  let send: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.stubEnv("IMGBB_API_KEY", "the-key");
    send = vi.fn(async () => Response.json({ data: { url: "https://i.ibb.co/a/picture.png" } }));
    vi.stubGlobal("fetch", send);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends the picture under a neutral name, with the key in the body and not in the address", async () => {
    expect(await storeImage(Buffer.from("picture"), "image/png")).toBe("https://i.ibb.co/a/picture.png");
    const [url, init] = send.mock.calls[0] as [string, { body: FormData }];
    expect(url).toBe(REAL);
    expect(init.body.get("key")).toBe("the-key");
    const image = init.body.get("image") as File;
    expect([image.name, image.type, await image.text()]).toEqual(["picture.png", "image/png", "picture"]);
  });

  it("answers null when it is not set up, when imgbb refuses, does not answer, or answers without an address", async () => {
    const picture = Buffer.from("picture");
    send.mockResolvedValueOnce(new Response("no", { status: 400 }));
    expect(await storeImage(picture, "image/png")).toBeNull();
    send.mockRejectedValueOnce(new Error("offline"));
    expect(await storeImage(picture, "image/png")).toBeNull();
    send.mockResolvedValueOnce(Response.json({ data: {} }));
    expect(await storeImage(picture, "image/png")).toBeNull();
    send.mockResolvedValueOnce(new Response("<html>not json", { status: 200 }));
    expect(await storeImage(picture, "image/png")).toBeNull();
    vi.stubEnv("IMGBB_API_KEY", "");
    send.mockClear();
    expect(await storeImage(picture, "image/png")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
});
