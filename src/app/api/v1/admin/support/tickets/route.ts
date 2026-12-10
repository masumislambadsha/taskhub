import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { listTickets } from "@/lib/admin-support";

/** Support tickets, newest first (`?status=open|closed&page=`). The demo admin reads them with emails masked. */
async function handleGET(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;
  await connectDB();
  return NextResponse.json(await listTickets(new URL(req.url).searchParams, guard.viewer));
}

export const GET = withAuthGuard(handleGET);
