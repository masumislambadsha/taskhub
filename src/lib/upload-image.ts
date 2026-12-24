import axios from "axios";
import type { ErrorCode } from "./error-codes";
import { IMAGE_TYPES, MAX_UPLOAD_BYTES } from "./upload-limits";

/**
 * Pictures on their way from the browser to our server. A photo of a phone weighs 3 to 15 MB and the live site takes
 * 4 MB, so big ones are made smaller here first. That also saves the person's mobile data.
 */

/** Sharper than any screen shows it, and a long screenshot of 1080 × 7400 still fits. */
const PICTURE_PIXELS = 8_000_000;
/** Plenty for the small round photo of a profile. */
export const PROFILE_PHOTO_PIXELS = 1_000_000;

/** Tried one after the other until the picture is light enough: the share of the wanted pixels, and the quality. */
const TRIES = [
  { share: 1, quality: 0.9 },
  { share: 1, quality: 0.75 },
  { share: 0.5, quality: 0.75 },
  { share: 0.25, quality: 0.7 },
];

/** An upload that fails before it is sent. `useApiError` reads its code like an answer of the server. */
export class UploadError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

/**
 * The size with at most `pixels` pixels and the same shape. It counts the area and not the longest side: a long
 * screenshot has to keep its width, or nobody could read its text.
 */
export function fitInto(width: number, height: number, pixels: number): { width: number; height: number } {
  const scale = Math.min(1, Math.sqrt(pixels / (width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

function toJpeg(picture: ImageBitmap, size: { width: number; height: number }, quality: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const pen = canvas.getContext("2d");
  if (!pen) return Promise.resolve(null);
  // JPEG has no see-through parts: without this they would turn black.
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, size.width, size.height);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(picture, 0, 0, size.width, size.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/**
 * The picture, small enough to send. It comes back as it is when it is small already, when it is a GIF (a canvas would
 * keep only the first picture of the animation) and when this browser cannot open it: then the server says what is wrong.
 */
export async function shrinkImage(file: File, pixels = PICTURE_PIXELS): Promise<File> {
  if (file.type === "image/gif") return file;
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return file;
  try {
    const sendable = (IMAGE_TYPES as readonly string[]).includes(file.type) && file.size <= MAX_UPLOAD_BYTES;
    if (sendable && picture.width * picture.height <= pixels) return file;
    for (const { share, quality } of TRIES) {
      const smaller = await toJpeg(picture, fitInto(picture.width, picture.height, pixels * share), quality);
      if (smaller && smaller.size <= MAX_UPLOAD_BYTES) return new File([smaller], "picture.jpg", { type: "image/jpeg" });
    }
    return file;
  } finally {
    picture.close();
  }
}

/** Sends a picture to our server, which cleans and stores it. Returns its public address. */
export async function uploadImage(file: File, pixels?: number): Promise<string> {
  const picture = await shrinkImage(file, pixels);
  if (picture.size > MAX_UPLOAD_BYTES) throw new UploadError("IMAGE_TOO_LARGE");
  const form = new FormData();
  form.append("image", picture);
  const { data } = await axios.post<{ url: string }>("/api/v1/uploads/imgbb", form);
  return data.url;
}

/** Sends the ID document (a photo or a PDF) or the selfie of a worker's application to private storage. */
export async function uploadApplicationDocument(kind: "id" | "selfie", file: File): Promise<void> {
  const document = await shrinkImage(file);
  if (document.size > MAX_UPLOAD_BYTES) throw new UploadError("FILE_TOO_LARGE");
  const form = new FormData();
  form.append("file", document);
  await axios.post(`/api/v1/worker/application/document?kind=${kind}`, form);
}
