import {
  executeBkashPayment,
  queryBkashPayment,
  type BkashAnswer,
} from "@/lib/bkash";
import { creditPayment } from "@/lib/payments/credit";
import { logger } from "@/lib/logger";
import Payment from "@/models/Payment";

export interface BkashResult {
  /** True when the payment was credited now or earlier. */
  ok: boolean;
  /** Our Payment ID, when it is known. */
  paymentId?: string;
  /**
   * A `CreditReason`, or `unconfirmed`: bKash gave no clear answer, so the
   * buyer may have paid. Nothing is credited; an admin can replay the event.
   */
  reason: string;
}

/** Asks bKash, and treats a lost or unreadable answer as an empty one. */
async function ask(
  call: (paymentID: string) => Promise<BkashAnswer>,
  paymentID: string,
): Promise<BkashAnswer> {
  try {
    return await call(paymentID);
  } catch (err) {
    logger.warn({ err, bkashPaymentId: paymentID }, "no usable answer from bKash");
    return {};
  }
}

const isCompleted = (a: BkashAnswer) =>
  a.statusCode === "0000" && a.transactionStatus === "Completed";

/**
 * Has bKash execute the payment and credits it only if bKash says it is
 * Completed, names this paymentID, and the amount and currency match. The
 * `paymentID` comes from the callback URL and is not trusted.
 *
 * bKash executes a payment once. A second call is refused even though the buyer
 * has paid, so a payment we already credited is not asked about again, and when
 * execute does not answer Completed (its answer was lost, or an earlier delivery
 * of this callback used it up) bKash is asked for the payment's state instead.
 */
export async function verifyAndCreditBkash(
  paymentID: string,
): Promise<BkashResult> {
  const ours = () =>
    Payment.findOne({ bkashPaymentId: paymentID }).select("status").lean();

  let payment = await ours();
  let answer: BkashAnswer = {};
  if (payment?.status !== "success") {
    answer = await ask(executeBkashPayment, paymentID);
    if (!isCompleted(answer)) {
      logger.warn(
        { bkashPaymentId: paymentID, statusCode: answer.statusCode },
        "bKash execute not completed, asking for the payment's state",
      );
      answer = await ask(queryBkashPayment, paymentID);
      // Another delivery of this callback may have credited it meanwhile.
      payment = await ours();
    }
  }
  if (payment?.status === "success") {
    return { ok: true, paymentId: String(payment._id), reason: "already_processed" };
  }

  const invoice = answer.merchantInvoiceNumber ?? answer.merchantInvoice;
  const paymentId = payment ? String(payment._id) : invoice;
  const refuse = (reason: string): BkashResult => {
    logger.warn(
      {
        bkashPaymentId: paymentID,
        paymentId,
        statusCode: answer.statusCode,
        transactionStatus: answer.transactionStatus,
        reason,
      },
      "payment credit refused",
    );
    return { ok: false, paymentId, reason };
  };

  if (!isCompleted(answer)) {
    // "Initiated" is bKash's word for a payment that did not go through.
    return refuse(
      answer.transactionStatus === "Initiated" ? "not_paid" : "unconfirmed",
    );
  }
  if (answer.paymentID !== paymentID || !answer.trxID) {
    return refuse("gateway_mismatch");
  }

  const result = await creditPayment({
    paymentId: String(invoice),
    expected: { amount: Number(answer.amount), currency: answer.currency },
    gateway: {
      name: "bkash",
      transactionId: answer.trxID,
      // Not the whole answer: it has the payer's phone number.
      meta: {
        paymentID,
        trxID: answer.trxID,
        transactionStatus: answer.transactionStatus,
        amount: answer.amount,
        currency: answer.currency,
        merchantInvoiceNumber: invoice,
        paymentExecuteTime: answer.paymentExecuteTime,
      },
    },
  });

  // "already_processed": an earlier callback for this payment credited it.
  return {
    ok: result.credited || result.reason === "already_processed",
    paymentId,
    reason: result.reason,
  };
}
