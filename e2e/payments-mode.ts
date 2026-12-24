/**
 * Which bKash and SSLCommerz the e2e run talks to. The default is the fakes that run.ts starts. `E2E_REAL_BKASH=1` and
 * `E2E_REAL_SSLCOMMERZ=1` (each on its own) use that gateway's real SANDBOX instead, where test wallets and cards move
 * no money. Only the two sandbox hosts are ever accepted: a live host, or any other address, stops the run before
 * anything starts. The values come from the environment, or from dotenv lines in `PAYMENTS_SANDBOX_ENV` (the nightly
 * workflow passes its one repository secret that way). No error message here repeats a value.
 */
import { parseEnv } from "node:util";

type Env = Record<string, string | undefined>;

/** `app`: what the app is started with. `buyer`: what the test types on the gateway's page. */
export type GatewayMode = { real: false } | { real: true; app: Record<string, string>; buyer: Record<string, string> };

export interface PaymentsMode {
  bkash: GatewayMode;
  sslcommerz: GatewayMode;
  /** Every value that must never be printed, longest first. The sandbox addresses are public and not among them. */
  secrets: string[];
}

interface Gateway {
  flag: string;
  urlName: string;
  host: string;
  app: string[];
  buyer: Record<string, RegExp>;
}

const BKASH: Gateway = {
  flag: "E2E_REAL_BKASH",
  urlName: "BKASH_BASE_URL",
  host: "tokenized.sandbox.bka.sh",
  app: ["BKASH_USERNAME", "BKASH_PASSWORD", "BKASH_APP_KEY", "BKASH_APP_SECRET"],
  // One wallet or several: they are shared by every bKash developer, so one can be locked or empty on any day.
  buyer: { BKASH_TEST_WALLETS: /^01\d{9}(\s*,\s*01\d{9})*$/, BKASH_TEST_OTP: /^\d{6}$/, BKASH_TEST_PIN: /^\d{4,6}$/ },
};

const SSLCOMMERZ: Gateway = {
  flag: "E2E_REAL_SSLCOMMERZ",
  urlName: "SSLCOMMERZ_BASE_URL",
  host: "sandbox.sslcommerz.com",
  app: ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD"],
  buyer: { SSLCOMMERZ_TEST_CARD: /^\d(?: ?\d){12,18}$/, SSLCOMMERZ_TEST_CVV: /^\d{3,4}$/ },
};

/** The sites the buyer pays on. The specs check them before typing anything. */
export const SANDBOX_PAGES = { bkash: "https://sandbox.payment.bkash.com", sslcommerz: "https://sandbox.sslcommerz.com" };

function sandboxUrl(g: Gateway, raw: string): string {
  let url: URL | undefined;
  try {
    url = new URL(raw);
  } catch {
    // refused below
  }
  if (!url || url.protocol !== "https:" || url.host !== g.host || url.username || url.password || url.search || url.hash) {
    throw new Error(`${g.flag}=1 needs ${g.urlName} to be an https address on ${g.host}. Live hosts and every other address are refused.`);
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

function gatewayMode(g: Gateway, env: Env): GatewayMode {
  if (env[g.flag] !== "1") return { real: false };
  const value = (name: string) => (env[name] ?? "").trim();
  const app: Record<string, string> = { [g.urlName]: sandboxUrl(g, value(g.urlName)) };
  const buyer: Record<string, string> = {};
  const missing = [...g.app, ...Object.keys(g.buyer)].filter((name) => !value(name));
  if (missing.length) throw new Error(`${g.flag}=1 needs ${missing.join(", ")} (see docs/e2e.md).`);
  for (const name of g.app) app[name] = value(name);
  for (const [name, shape] of Object.entries(g.buyer)) {
    if (!shape.test(value(name))) throw new Error(`${name} does not have the expected form (see docs/e2e.md).`);
    buyer[name] = value(name);
  }
  return { real: true, app, buyer };
}

export function paymentsMode(processEnv: Env): PaymentsMode {
  const env: Env = { ...processEnv, ...parseEnv(processEnv.PAYMENTS_SANDBOX_ENV ?? "") };
  const bkash = gatewayMode(BKASH, env);
  const sslcommerz = gatewayMode(SSLCOMMERZ, env);
  const secrets = [bkash, sslcommerz]
    .flatMap((m) => (m.real ? Object.entries({ ...m.app, ...m.buyer }) : []))
    .filter(([name]) => !name.endsWith("_BASE_URL"))
    .flatMap(([, v]) => [v, v.replaceAll(" ", ""), ...v.split(",").map((part) => part.trim())]);
  return { bkash, sslcommerz, secrets: [...new Set(secrets)].sort((a, b) => b.length - a.length) };
}

/** GitHub Actions commands that make the runner print `***` for these values from here on. */
export function maskCommands(secrets: string[]): string[] {
  return secrets.map((s) => `::add-mask::${s.replaceAll("%", "%25")}`);
}

/**
 * Text from a gateway's page in a form that can be published. The values are cut out, and so is every other digit,
 * because the pages show parts of the wallet or card number themselves.
 */
export function redact(text: string, secrets: string[]): string {
  return secrets.reduce((t, s) => t.replaceAll(s, "<secret>"), text).replace(/\d/g, "#");
}
