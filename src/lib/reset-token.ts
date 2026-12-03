import crypto from "node:crypto";

/** The stored form of a password-reset token. The emailed token itself is never saved. */
export const hashResetToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
