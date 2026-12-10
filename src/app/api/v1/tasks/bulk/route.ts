import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { CSV_TEMPLATE, MAX_BULK_ROWS, createBulkTasks, previewBulk } from "@/lib/bulk-tasks";
import { scheduleEmbedTask } from "@/lib/queue/auto-approve-queue";

/** The CSV template to fill in. */
async function handleGET() {
  return new NextResponse(CSV_TEMPLATE, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="taskhub-bulk-template.csv"' },
  });
}

const bodySchema = z.object({
  csv: z.string().min(1).max(2_000_000),
  /** `preview` checks the file and costs nothing; `confirm` posts it, all or nothing. */
  mode: z.enum(["preview", "confirm"]),
  /** Sent with `confirm`: one value per confirmation, so a double click posts once. */
  batchId: z.string().min(8).max(80).optional(),
});

async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "VALIDATION_FAILED" }, { status: 400 });

  if (parsed.data.mode === "preview") {
    return NextResponse.json({ ...previewBulk(parsed.data.csv), maxRows: MAX_BULK_ROWS });
  }
  if (!parsed.data.batchId) return NextResponse.json({ error: "VALIDATION_FAILED" }, { status: 400 });

  await connectDB();
  const result = await createBulkTasks({
    buyerId: session.user.id,
    buyerName: session.user.name || "Unknown",
    buyerEmail: session.user.email || "",
    csv: parsed.data.csv,
    batchId: `${session.user.id}:${parsed.data.batchId}`,
  });
  if (!result.ok && result.reason === "invalid") return NextResponse.json({ error: "BATCH_INVALID", preview: result.preview }, { status: 422 });
  if (!result.ok) return NextResponse.json({ error: "INSUFFICIENT_COINS", totalCost: result.totalCost }, { status: 400 });
  await Promise.all(result.taskIds.map((id) => scheduleEmbedTask(id)));
  return NextResponse.json({ created: result.taskIds.length, taskIds: result.taskIds, totalCost: result.totalCost }, { status: 201 });
}

export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);
