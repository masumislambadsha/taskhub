import { logger } from "./logger";
import type { ImageType } from "./upload-limits";

const UPLOAD_URL = "https://api.imgbb.com/1/upload";

/**
 * Where pictures are sent. Test-only: `E2E_IMGBB_API_URL` points to a fake picture host on this machine for the browser
 * tests (see docs/e2e.md). Only a plain-HTTP address of this machine counts, so the key can never be sent elsewhere.
 */
export function imageHostUrl(env: NodeJS.ProcessEnv = process.env): string {
  try {
    const url = new URL(env.E2E_IMGBB_API_URL ?? "");
    const thisMachine = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    return url.protocol === "http:" && thisMachine && url.port ? url.href : UPLOAD_URL;
  } catch {
    return UPLOAD_URL;
  }
}

/** Stores a picture at imgbb and returns its public address, or `null` when that failed (the reason is in the log). */
export async function storeImage(data: Buffer, type: ImageType): Promise<string | null> {
  const key = process.env.IMGBB_API_KEY;
  if (!key) {
    logger.error("IMGBB_API_KEY is not set");
    return null;
  }
  // The key goes in the request body, not the URL, so it never shows up in logs. The name of the person's own file
  // would become part of the public address, so the picture gets a neutral one.
  const body = new FormData();
  body.append("key", key);
  body.append("image", new Blob([new Uint8Array(data)], { type }), `picture.${type.split("/")[1]}`);
  try {
    const res = await fetch(imageHostUrl(), { method: "POST", body, signal: AbortSignal.timeout(30_000) });
    const url = res.ok ? (await res.json())?.data?.url : undefined;
    if (typeof url === "string") return url;
    logger.error({ status: res.status }, "imgbb refused a picture");
  } catch (err) {
    logger.error({ err }, "imgbb upload request failed");
  }
  return null;
}
