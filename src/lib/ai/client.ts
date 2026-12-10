import Anthropic from "@anthropic-ai/sdk";
import { createGroqClient } from "./providers/groq";

/** What every AI feature takes as its injectable `client`. */
export type AiClient = Pick<Anthropic, "messages">;
export type AiProvider = "anthropic" | "groq";

/** `AI_PROVIDER=groq` selects the Groq adapter (for evaluation on a free tier). Anything else is Anthropic, the default. */
export function aiProvider(env: NodeJS.ProcessEnv = process.env): AiProvider {
  return env.AI_PROVIDER?.trim().toLowerCase() === "groq" ? "groq" : "anthropic";
}

/** The environment variable that must hold the provider's key. */
export function aiKeyEnv(env: NodeJS.ProcessEnv = process.env): "GROQ_API_KEY" | "ANTHROPIC_API_KEY" {
  return aiProvider(env) === "groq" ? "GROQ_API_KEY" : "ANTHROPIC_API_KEY";
}

/** The AI features are "on" only when AI_MODEL and the selected provider's key are both set. */
export function aiEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.AI_MODEL && env[aiKeyEnv(env)]);
}

let shared: { provider: AiProvider; client: AiClient } | null = null;

/** The shared client for the selected provider, or null when its key is not set. */
export function defaultAiClient(): AiClient | null {
  const provider = aiProvider();
  if (!process.env[aiKeyEnv()]) return null;
  if (shared?.provider !== provider) shared = { provider, client: provider === "groq" ? createGroqClient() : new Anthropic() };
  return shared.client;
}
