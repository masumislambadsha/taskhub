/**
 * The accounts behind the demo buttons on the login page. Their passwords are printed there on purpose, so everybody
 * shares them: what one visitor changes or types, the next one finds.
 */
export const DEMO_ACCOUNTS = [
  { role: "worker", email: "worker@taskhub.com", password: "121212" },
  { role: "buyer", email: "buyer@taskhub.com", password: "121212" },
  { role: "admin", email: "admin@taskhub.com", password: "121212" },
] as const;

/** Every account made by `npm run demo:seed` has an address here. */
export const DEMO_EMAIL_DOMAIN = "demo.taskhub.local";

export function isSharedDemoEmail(email: string | null | undefined): boolean {
  const e = email?.trim().toLowerCase() ?? "";
  return DEMO_ACCOUNTS.some((a) => a.email === e) || e.endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}
