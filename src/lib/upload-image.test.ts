import axios from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fitInto, shrinkImage, uploadApplicationDocument, uploadImage } from "./upload-image";
import { MAX_UPLOAD_BYTES } from "./upload-limits";

const file = (type: string, bytes = 1000, name = "holiday.jpg") => new File([new Uint8Array(bytes)], name, { type });

/** A browser that opens every picture as `width` × `height` and packs `bytesPerPixel` at full quality. */
function browser(width: number, height: number, bytesPerPixel = 0.3) {
  const drawn: Array<{ width: number; height: number; quality: number }> = [];
  const close = vi.fn();
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width, height, close })));
  vi.stubGlobal("document", {
    createElement: () => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn() }),
        toBlob(done: (b: Blob) => void, type: string, quality: number) {
          drawn.push({ width: canvas.width, height: canvas.height, quality });
          done(new Blob([new Uint8Array(Math.round(canvas.width * canvas.height * bytesPerPixel * quality))], { type }));
        },
      };
      return canvas;
    },
  });
  return { drawn, close };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fitInto", () => {
  it("counts the area, so a long screenshot keeps enough width to be read", () => {
    expect(fitInto(1080, 7400, 8_000_000)).toEqual({ width: 1080, height: 7400 });
    const long = fitInto(1080, 20_000, 8_000_000);
    expect(long.width).toBeGreaterThan(650);
    expect(long.width * long.height).toBeLessThanOrEqual(8_000_000);
  });

  it("never makes a picture bigger, and never makes one with no width", () => {
    expect(fitInto(300, 200, 8_000_000)).toEqual({ width: 300, height: 200 });
    expect(fitInto(1, 40_000_000, 1000).width).toBe(1);
  });
});

describe("shrinkImage", () => {
  it("leaves a picture alone that is small already", async () => {
    const { drawn, close } = browser(1080, 2400);
    const screenshot = file("image/png");
    expect(await shrinkImage(screenshot)).toBe(screenshot);
    expect(drawn).toEqual([]);
    expect(close).toHaveBeenCalled();
  });

  it("makes a phone photo smaller, without the name of the person's file", async () => {
    browser(4000, 3000);
    const small = await shrinkImage(file("image/jpeg", 6_000_000));
    expect(small.type).toBe("image/jpeg");
    expect(small.size).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);
    expect(small.name).toBe("picture.jpg");
  });

  it("lowers the quality, then the size, until the picture is light enough", async () => {
    const { drawn } = browser(4000, 3000, 0.8);
    const small = await shrinkImage(file("image/jpeg", 12_000_000));
    expect(small.size).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);
    expect(drawn.map((d) => d.quality)).toEqual([0.9, 0.75, 0.75]);
    expect(drawn[2].width).toBeLessThan(drawn[1].width);
  });

  it("turns a picture of another type into a JPEG when this browser can open it (an iPhone's HEIC in Safari)", async () => {
    browser(1200, 900);
    expect((await shrinkImage(file("image/heic", 1000, "IMG_1.HEIC"))).type).toBe("image/jpeg");
  });

  it("does not touch an animation, nor a file that this browser cannot open", async () => {
    const { drawn } = browser(5000, 5000);
    const gif = file("image/gif");
    expect(await shrinkImage(gif)).toBe(gif);
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("cannot decode"))));
    const pdf = file("application/pdf");
    expect(await shrinkImage(pdf)).toBe(pdf);
    expect(drawn).toEqual([]);
  });
});

describe("sending", () => {
  it("sends a profile photo small, and gives back its address", async () => {
    const { drawn } = browser(4000, 3000);
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: { url: "https://i.ibb.co/a/picture.jpeg" } });
    expect(await uploadImage(file("image/jpeg"), 1_000_000)).toBe("https://i.ibb.co/a/picture.jpeg");
    expect(drawn[0].width * drawn[0].height).toBeLessThanOrEqual(1_000_000);
    const [url, form] = post.mock.calls[0] as [string, FormData];
    expect(url).toBe("/api/v1/uploads/imgbb");
    expect((form.get("image") as File).name).toBe("picture.jpg");
  });

  it("says that a file is too big before it is sent", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("cannot decode"))));
    const post = vi.spyOn(axios, "post");
    await expect(uploadImage(file("image/gif", MAX_UPLOAD_BYTES + 1))).rejects.toMatchObject({ code: "IMAGE_TOO_LARGE" });
    await expect(uploadApplicationDocument("id", file("application/pdf", MAX_UPLOAD_BYTES + 1))).rejects.toMatchObject({ code: "FILE_TOO_LARGE" });
    expect(post).not.toHaveBeenCalled();
  });
});
