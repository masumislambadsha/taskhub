import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { weeklyFor } from "@/lib/dashboard-cards";

/**
 * This week's top 10 (Monday to Sunday, Dhaka time) and, for a signed-in worker, their own rank.
 * Only level Regular and above appear, and coins from linked buyers do not count.
 */
async function handleGET() {
  await connectDB();
  const session = await auth();
  return NextResponse.json(await weeklyFor(session?.user?.role === "worker" ? session.user.id : undefined));
}

export const GET = withAuthGuard(handleGET);
