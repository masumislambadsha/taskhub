import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import ApiKey from "@/models/ApiKey";
import User from "@/models/User";
import WebhookEndpoint from "@/models/WebhookEndpoint";

const DAY_MS = 86_400_000;

/**
 * Deletes the API keys and webhooks of the shared demo accounts a day after they were made. Everybody can sign in as
 * the demo buyer, and what one visitor leaves there would go on working and take up the few places (5 of each).
 */
export async function clearDemoKeys(now = new Date()): Promise<{ keys: number; webhooks: number }> {
  const userId = await User.find({ email: { $in: DEMO_ACCOUNTS.map((a) => a.email) } }).distinct("_id");
  if (userId.length === 0) return { keys: 0, webhooks: 0 };
  const old = { userId: { $in: userId }, createdAt: { $lt: new Date(now.getTime() - DAY_MS) } };
  const [keys, webhooks] = await Promise.all([ApiKey.deleteMany(old), WebhookEndpoint.deleteMany(old)]);
  return { keys: keys.deletedCount, webhooks: webhooks.deletedCount };
}
