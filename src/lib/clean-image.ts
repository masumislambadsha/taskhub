import sharp from "sharp";
import { MAX_IMAGE_PIXELS, MAX_STORED_IMAGE_BYTES, type ImageType } from "./upload-limits";

/** The picture type the first bytes of a file show, or `null` if it is not a picture we accept. */
export function imageTypeOf(b: Uint8Array): ImageType | null {
  const has = (at: number, ...bytes: number[]) => bytes.every((v, i) => b[at + i] === v);
  if (has(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (has(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

export type CleanImage =
  | { ok: true; data: Buffer; type: ImageType }
  /** `type`: not a picture we accept. `unreadable`: it says it is one, but it cannot be opened. `too_big`: too many pixels. */
  | { ok: false; reason: "type" | "unreadable" | "too_big" };

/** Tried one after the other when the picture is too heavy to store: fewer pixels, then a lower quality. */
const LIGHTER = [
  { pixels: 8_000_000, quality: 85 },
  { pixels: 4_000_000, quality: 75 },
];

/**
 * Opens a picture and writes it again, so that only the picture itself is left. What goes with the old file: where and
 * when it was taken (GPS, camera, dates), and anything hidden behind the picture. The type and the movement of an
 * animation stay, and a photo taken with the phone on its side stands upright.
 */
export async function cleanImage(input: Buffer): Promise<CleanImage> {
  const type = imageTypeOf(input);
  if (!type) return { ok: false, reason: "type" };
  const animated = type === "image/gif" || type === "image/webp";
  try {
    // Reads only the head of the file, so an enormous picture is refused before anything is unpacked.
    const head = await sharp(input, { animated, limitInputPixels: false }).metadata();
    if (head.width * head.height > MAX_IMAGE_PIXELS) return { ok: false, reason: "too_big" };

    const picture = sharp(input, { animated, failOn: "none", limitInputPixels: MAX_IMAGE_PIXELS }).autoOrient();
    const data = await {
      "image/jpeg": () => picture.jpeg({ quality: 90 }),
      "image/png": () => picture.png(),
      "image/webp": () => picture.webp({ quality: 90 }),
      "image/gif": () => picture.gif(),
    }[type]().toBuffer();
    if (data.length <= MAX_STORED_IMAGE_BYTES) return { ok: true, data, type };
    if ((head.pages ?? 1) > 1) return { ok: false, reason: "too_big" };

    for (const { pixels, quality } of LIGHTER) {
      // The longest side, for the wanted number of pixels in the same shape. It is the same for a photo that gets turned.
      const longest = Math.ceil(Math.max(head.width, head.height) * Math.min(1, Math.sqrt(pixels / (head.width * head.height))));
      const lighter = await sharp(input, { failOn: "none", limitInputPixels: MAX_IMAGE_PIXELS })
        .autoOrient()
        .resize({ width: longest, height: longest, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality })
        .toBuffer();
      if (lighter.length <= MAX_STORED_IMAGE_BYTES) return { ok: true, data: lighter, type: "image/jpeg" };
    }
    return { ok: false, reason: "too_big" };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}
