/**
 * Limits for pictures and documents that people send. No server code here: the browser reads them too.
 */

/**
 * The most a file may weigh when it reaches the server. Vercel refuses a request of more than 4.5 MB before our code
 * runs (https://vercel.com/docs/functions/limitations), and the person would read nothing but "something went wrong".
 * Photos are made smaller in the browser first (`upload-image.ts`), so in practice only a PDF or an animation meets it.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/**
 * The most a stored picture may weigh. The copied-screenshot check and the AI check download it again and stop at this
 * size, so nothing heavier may be stored: it would never be checked.
 */
export const MAX_STORED_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * The most pixels a picture may have once it is unpacked, all pictures of an animation together. A file of a few
 * kilobytes can hold an enormous picture, and unpacking that would take all the memory of the server.
 */
export const MAX_IMAGE_PIXELS = 50_000_000;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** For `<input type="file" accept>`. With these types named, an iPhone turns its own HEIC photos into JPEG by itself. */
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",");
