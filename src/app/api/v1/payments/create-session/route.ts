import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import Payment, { IPaymentDoc } from "@/models/Payment";
import { getStripe } from "@/lib/stripe";
import { COIN_PACKAGES } from "@/lib/constants";
import { createBkashPayment } from "@/lib/bkash";
import { initSSLCommerz } from "@/lib/sslcommerz";
import { withRequestLogging } from "@/lib/with-request-logging";
import { withIdempotency } from "@/lib/idempotency";
import { apiError } from "@/lib/api-errors";
import { requireVerifiedEmail } from "@/lib/email-verification";
import { logger } from "@/lib/logger";

export const POST = withRequestLogging("/api/v1/payments/create-session", async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") {
    return apiError("UNAUTHORIZED", 401);
  }
  await connectDB();
  const unverified = await requireVerifiedEmail(session.user.id);
  if (unverified) return unverified;

  return withIdempotency(req, session.user.id, async () => {
    const { packageId, gateway } = await req.json();
    const pkg = COIN_PACKAGES.find((p) => p.id === packageId);
    if (!pkg)
      return apiError("INVALID_PACKAGE", 400);

    await connectDB();

    if (gateway === "stripe") {
      const payment = (await Payment.create({
        userId: session.user.id,
        userEmail: session.user.email ?? "",
        gateway: "stripe",
        coinsPurchased: pkg.coins,
        amount: pkg.price,
        currency: "usd",
        status: "pending",
      })) as IPaymentDoc;

      const stripeSession = await getStripe().checkout.sessions.create({
        allowed_payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: { name: `${pkg.coins} TaskHub Coins` },
              unit_amount: pkg.price * 100,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${process.env.NEXTAUTH_URL}/buyer/coins?success=1&paymentId=${payment._id}`,
        cancel_url: `${process.env.NEXTAUTH_URL}/buyer/coins?cancelled=1`,
        metadata: { paymentId: payment._id.toString(), userId: session.user.id },
      });

      await Payment.findByIdAndUpdate(payment._id, {
        stripeSessionId: stripeSession.id,
      });
      return NextResponse.json({ url: stripeSession.url });
    }

  
    if (gateway === "bkash") {
      const payment = await Payment.create({
        userId: session.user.id,
        userEmail: session.user.email ?? "",
        gateway: "bkash",
        coinsPurchased: pkg.coins,
        amount: pkg.price,
        currency: "bdt",
        status: "pending",
      });

      const amountBDT = (pkg.price * 110).toFixed(2);

      try {
        const { url, paymentID } = await createBkashPayment(
          amountBDT,
          payment._id.toString(),
        );
        await Payment.findByIdAndUpdate(payment._id, {
          bkashPaymentId: paymentID,
        });
        return NextResponse.json({ url });
      } catch (err: unknown) {
        await Payment.findByIdAndDelete(payment._id);
        // The gateway's own words are for the log; the buyer gets something they can act on.
        logger.error({ gateway: "bkash", err }, "payment could not be started");
        return apiError("PAYMENT_START_FAILED", 500);
      }
    }

  
    if (gateway === "sslcommerz") {
      const payment = await Payment.create({
        userId: session.user.id,
        userEmail: session.user.email ?? "",
        gateway: "sslcommerz",
        coinsPurchased: pkg.coins,
        amount: pkg.price,
        currency: "bdt",
        status: "pending",
      });

      const amountBDT = (pkg.price * 110).toFixed(2);

      try {
        const gatewayUrl = await initSSLCommerz(
          amountBDT,
          payment._id.toString(),
          session.user.name ?? "Customer",
          session.user.email ?? "",
        );
        return NextResponse.json({ url: gatewayUrl });
      } catch (err: unknown) {
        await Payment.findByIdAndDelete(payment._id);
        // The gateway's own words are for the log; the buyer gets something they can act on.
        logger.error({ gateway: "sslcommerz", err }, "payment could not be started");
        return apiError("PAYMENT_START_FAILED", 500);
      }
    }

    return apiError("INVALID_GATEWAY", 400);
  });
});
