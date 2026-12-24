import { NextRequest } from "next/server";
import { receivePaymentEvent } from "@/lib/payments/events";
import { returnToApp } from "@/lib/sslcommerz";
import { logger } from "@/lib/logger";
import { rejectOversizedBody } from "@/lib/body-limits";

export async function POST(req: NextRequest) {
  const tooLarge = rejectOversizedBody(req);
  if (tooLarge) return tooLarge;
  try {
    const formData = await req.formData();
    const data = Object.fromEntries(formData) as Record<string, string>;

    const { tran_id, val_id, status } = data;

    if (status !== "VALID" && status !== "VALIDATED") {
      return returnToApp("status=cancelled");
    }

    const result = await receivePaymentEvent({
      provider: "sslcommerz",
      eventId: `${tran_id}:${val_id}`,
      type: "success",
      payload: { tran_id, val_id },
    });

    // `ok` includes "already_processed": the IPN (or an earlier call) credited it first.
    if (!result.ok) {
      return returnToApp("status=cancelled");
    }

    return returnToApp(`status=success&paymentId=${tran_id}`);
  } catch (err) {
    logger.error({ err }, "SSLCommerz success error");
    return returnToApp("status=cancelled");
  }
}
