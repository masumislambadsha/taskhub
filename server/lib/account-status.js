const mongoose = require("mongoose");

/**
 * Whether an account is suspended, read from the same `users` collection the web app writes.
 * Answers are cached for a few seconds so a busy socket does not query on every event.
 * When the database is not connected the answer is "not suspended": the events that matter need
 * the database anyway, and refusing everyone during an outage would be worse.
 */
function createAccountStatus({ ttlMs = 10_000, now = Date.now } = {}) {
  const cache = new Map(); // userId -> { suspended, at }

  async function isSuspended(userId, { fresh = false } = {}) {
    const hit = cache.get(userId);
    if (!fresh && hit && now() - hit.at < ttlMs) return hit.suspended;
    if (mongoose.connection.readyState !== 1) return false;
    try {
      const user = await mongoose.connection.db
        .collection("users")
        .findOne({ _id: new mongoose.Types.ObjectId(userId) }, { projection: { status: 1 } });
      const suspended = user?.status === "suspended";
      cache.set(userId, { suspended, at: now() });
      if (cache.size > 5000) cache.delete(cache.keys().next().value);
      return suspended;
    } catch {
      return false;
    }
  }

  return { isSuspended };
}

module.exports = { createAccountStatus };
