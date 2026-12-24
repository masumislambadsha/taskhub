import JobState, { type IJobStateDoc } from "@/models/JobState";

/**
 * Takes a lease in MongoDB: one atomic update that only succeeds when nobody holds it and, with `everyMs`, when that much
 * time has passed since it was last taken. Of any number of processes that ask at the same moment, one gets it. It ends
 * by itself after `leaseMs`, so a process that dies does not keep it.
 */
export async function takeLease(
  id: string,
  owner: string,
  now: Date,
  opts: { leaseMs: number; everyMs?: number },
): Promise<{ state: IJobStateDoc } | { nextRunAt?: Date }> {
  // The usual answer is "not yet", and a read is enough for that.
  const current = await JobState.findById(id).lean();
  if (current && (current.nextRunAt > now || current.leaseUntil > now)) return { nextRunAt: current.nextRunAt };
  try {
    const state = await JobState.findOneAndUpdate(
      { _id: id, nextRunAt: { $lte: now }, leaseUntil: { $lte: now } },
      { $set: { leaseOwner: owner, leaseUntil: new Date(now.getTime() + opts.leaseMs), nextRunAt: new Date(now.getTime() + (opts.everyMs ?? 0)), lastStartedAt: now } },
      { upsert: true, returnDocument: "after" },
    ).lean<IJobStateDoc>();
    return state ? { state } : {};
  } catch (err) {
    // Somebody else took it in this moment: the filter no longer matches, and the upsert ran into the document's ID.
    if ((err as { code?: number }).code === 11000) return {};
    throw err;
  }
}

/** Gives the lease back, unless it ran out and somebody else has it now. */
export async function returnLease(id: string, owner: string): Promise<void> {
  await JobState.updateOne({ _id: id, leaseOwner: owner }, { $set: { leaseUntil: new Date(), lastFinishedAt: new Date() }, $unset: { leaseOwner: "" } });
}
