import Task from "@/models/Task";
import User from "@/models/User";
import { parseAccount } from "./accounts";

/** Account ID to the name of its owner (users) or the title of its task (escrows). What no longer exists is left out. */
export async function namesOf(accountIds: string[]): Promise<Map<string, string>> {
  const users = new Set<string>();
  const tasks = new Set<string>();
  for (const id of accountIds) {
    const account = parseAccount(id);
    if (account?.kind === "user") users.add(account.userId);
    if (account?.kind === "escrow") tasks.add(account.taskId);
  }
  const [people, work] = await Promise.all([
    users.size ? User.find({ _id: { $in: [...users] } }).select("name").lean() : [],
    tasks.size ? Task.find({ _id: { $in: [...tasks] } }).select("title").lean() : [],
  ]);
  return new Map([
    ...people.map((u) => [`user:${u._id}`, u.name] as const),
    ...work.map((t) => [`escrow:task:${t._id}`, t.title] as const),
  ]);
}
