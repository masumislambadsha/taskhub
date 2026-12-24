import axios from "axios";
import { PROFILE_PHOTO_PIXELS, uploadImage } from "./upload-image";

/**
 * Saves a person's own profile: first the new photo, if there is one, then the texts. Returns the address of the new
 * photo, or null. Errors go to the page as they are, and `useApiError` says what went wrong.
 */
export async function saveProfile(texts: { name?: string | null; about?: string }, photo: File | null): Promise<string | null> {
  const image = photo ? await uploadImage(photo, PROFILE_PHOTO_PIXELS) : null;
  await axios.patch("/api/v1/user/profile", { ...texts, ...(image && { image }) });
  return image;
}
