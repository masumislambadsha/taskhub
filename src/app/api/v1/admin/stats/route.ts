import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { maskEmailFields } from "@/lib/privacy";
import Payment from "@/models/Payment";
import Withdrawal from "@/models/Withdrawal";

async function handleGET() {
  const session = await auth();
  const guard = await requireAdmin(session, "read");
  if (!guard.ok) return guard.response;

  await connectDB();
  const [
    totalWorkers,
    totalBuyers,
    totalCoins,
    totalPayments,
    pendingWithdrawals,
    recentUsers,
  ] = await Promise.all([
    User.countDocuments({ role: "worker" }),
    User.countDocuments({ role: "buyer" }),
    User.aggregate([{ $group: { _id: null, total: { $sum: "$coins" } } }]),
    Payment.aggregate([
      { $match: { status: "success" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    Withdrawal.countDocuments({ status: "pending" }),
    User.find().sort("-createdAt").limit(5).lean(),
  ]);

  return NextResponse.json({
    totalWorkers,
    totalBuyers,
    totalCoins: totalCoins[0]?.total ?? 0,
    totalPayments: totalPayments[0]?.total ?? 0,
    pendingWithdrawals,
    recentUsers: maskEmailFields(recentUsers, ["email"], guard.viewer),
  });
}

export const GET = withAuthGuard(handleGET);
