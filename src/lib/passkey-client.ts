import axios from "axios";
import { startAuthentication } from "@simplewebauthn/browser";

/** The two-factor step with a passkey. Throws when the person cancels or the server refuses. */
export async function verifyWithPasskey(): Promise<void> {
  const { data: optionsJSON } = await axios.post("/api/v1/admin/mfa/passkeys/challenge");
  const response = await startAuthentication({ optionsJSON });
  await axios.post("/api/v1/admin/mfa/passkeys/verify", { response });
}
