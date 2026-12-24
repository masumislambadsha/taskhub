import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanImage, imageTypeOf } from "./clean-image";
import { MAX_STORED_IMAGE_BYTES } from "./upload-limits";

const plain = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#336699" } });
/** Every pixel is different, so it cannot be packed well. */
const noise = (width: number, height: number) => sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } });

async function cleaned(input: Buffer) {
  const res = await cleanImage(input);
  if (!res.ok) throw new Error(`refused: ${res.reason}`);
  return { ...res, meta: await sharp(res.data, { animated: true }).metadata() };
}

describe("cleanImage", () => {
  it("drops where, when and with which phone a photo was taken, and turns it upright", async () => {
    // A phone writes a photo as the sensor saw it and adds "turn it by 90 degrees" to the hidden data.
    const photo = await plain(400, 200)
      .withExif({ IFD0: { Make: "PhoneMaker" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "23/1 48/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect(photo.includes("PhoneMaker")).toBe(true);
    expect((await sharp(photo).metadata()).exif).toBeDefined();

    const res = await cleaned(photo);
    expect(res.type).toBe("image/jpeg");
    expect([res.meta.width, res.meta.height]).toEqual([200, 400]);
    expect(res.meta.exif).toBeUndefined();
    expect(res.meta.orientation).toBeUndefined();
    expect(res.data.includes("PhoneMaker")).toBe(false);
  });

  it("drops what is hidden behind the picture", async () => {
    const secret = "<script>alert(1)</script>";
    const res = await cleaned(Buffer.concat([await plain(20, 20).png().toBuffer(), Buffer.from(secret)]));
    expect(res.data.includes(secret)).toBe(false);
  });

  it.each(["png", "webp", "gif", "jpeg"] as const)("keeps the type and the size of a %s", async (format) => {
    const res = await cleaned(await plain(64, 48).toFormat(format).toBuffer());
    expect(res.type).toBe(`image/${format}`);
    expect(imageTypeOf(res.data)).toBe(`image/${format}`);
    expect([res.meta.width, res.meta.height]).toEqual([64, 48]);
  });

  it.each(["gif", "webp"] as const)("keeps an animated %s moving", async (format) => {
    const [width, height, frames] = [40, 30, 3];
    const raw = await noise(width, height * frames).raw().toBuffer();
    const moving = await sharp(raw, { raw: { width, height: height * frames, channels: 3, pageHeight: height } }).toFormat(format).toBuffer();
    const res = await cleaned(moving);
    expect(res.type).toBe(`image/${format}`);
    expect(res.meta.pages).toBe(frames);
  });

  it("refuses a small file that would unpack to an enormous picture", async () => {
    const bomb = await plain(8000, 7000).png().toBuffer();
    expect(bomb.length).toBeLessThan(1_000_000);
    expect(await cleanImage(bomb)).toEqual({ ok: false, reason: "too_big" });
  });

  it("stores nothing heavier than the later checks download", async () => {
    const heavy = await noise(2000, 1500).png().toBuffer();
    expect(heavy.length).toBeGreaterThan(MAX_STORED_IMAGE_BYTES);
    const res = await cleaned(heavy);
    expect(res.type).toBe("image/jpeg");
    expect(res.data.length).toBeLessThanOrEqual(MAX_STORED_IMAGE_BYTES);
    expect([res.meta.width, res.meta.height]).toEqual([2000, 1500]);
  });

  it("tells a damaged picture from a file that is no picture", async () => {
    const damaged = Buffer.concat([(await plain(50, 50).png().toBuffer()).subarray(0, 20), Buffer.alloc(40, 7)]);
    expect(await cleanImage(damaged)).toEqual({ ok: false, reason: "unreadable" });
    expect(await cleanImage(Buffer.from("%PDF-1.7 a document"))).toEqual({ ok: false, reason: "type" });
    expect(await cleanImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toEqual({ ok: false, reason: "type" });
    expect(await cleanImage(Buffer.alloc(0))).toEqual({ ok: false, reason: "type" });
  });
});
