import { NextResponse } from "next/server";
import { topWorkers } from "@/lib/gamification/top-workers";

/** All-time ranking by coins earned from approved work. */
export async function GET() {
  const data = (await topWorkers(100)).map((w, i) => ({
    _id: w.id,
    name: w.name,
    coinsEarned: w.coins,
    approvalRate: w.approvalRate,
    rank: i + 1,
  }));
  return NextResponse.json({ data });
}
