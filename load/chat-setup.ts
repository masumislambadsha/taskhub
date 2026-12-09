/**
 * Setup for the chat scenario (`load/chat.yml`): `npm run load:chat-setup`. Run it right before the
 * Artillery run, after `npm run load:work-setup`.
 *
 * Writes load/chat-users.csv (git-ignored) with one row per simulated worker: a fresh realtime token (they
 * last 10 minutes, so make them just before the run), a conversation ID between that worker and the buyer who
 * owns one of the setup's tasks (a conversation needs no record of its own, only a real task and its buyer),
 * the task ID, and the buyer's ID.
 *   BASE_URL      a web instance reached directly, as for load:work-setup (default http://localhost:3000)
 *   WORK_OUT      the sessions file written by load:work-setup (default load/.work-sessions.json)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { getConversationId } from "@/lib/conversation";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const IN = process.env.WORK_OUT || "load/.work-sessions.json";
const OUT = process.env.CHAT_OUT || "load/chat-users.csv";

interface Person {
  id: string;
  cookie: string;
  ip: string;
}
const data = JSON.parse(readFileSync(IN, "utf8")) as { workers: Person[]; buyers: Person[]; taskIds: string[]; taskBuyer: Record<string, number> };

async function main() {
  const rows: string[] = [];
  let i = 0;
  for (const w of data.workers) {
    const taskId = data.taskIds[i % data.taskIds.length];
    const buyer = data.buyers[data.taskBuyer[taskId]];
    i++;
    const res = await fetch(`${BASE}/api/v1/socket-token`, { headers: { cookie: w.cookie, "x-real-ip": w.ip } });
    if (!res.ok) throw new Error(`socket-token: ${res.status} ${await res.text()}`);
    const { token } = (await res.json()) as { token: string };
    rows.push([token, getConversationId(taskId, w.id, buyer.id), taskId, buyer.id].join(","));
  }
  writeFileSync(OUT, rows.join("\n") + "\n");
  console.log(`Wrote ${OUT}: ${rows.length} rows.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
