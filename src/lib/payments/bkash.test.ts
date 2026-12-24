import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import Payment from "@/models/Payment";
import PaymentEvent from "@/models/PaymentEvent";
import {
  coinsOf,
  createPayment,
  createUser,
  jsonResponse,
  startTestDb,
} from "@/lib/payments/test-utils";

vi.hoisted(() => {
  process.env.NEXTAUTH_URL = "https://app.test";
  process.env.BKASH_BASE_URL = "https://bkash.test";
});
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));

import { GET as callback } from "@/app/api/bkash/callback/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
let executeResponse: Record<string, unknown>;
/** What bKash's Query Payment answers. The default is what the real sandbox said about a payment it had completed. */
let queryResponse: Record<string, unknown> | string;
let executeCalls: number;
/** Set to make the first execute go through at bKash while its answer never reaches us. */
let loseExecuteAnswer: boolean;

beforeAll(async () => {
  db = await startTestDb("taskhub_bkash_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  queryResponse = { statusCode: "2033", statusMessage: "Transaction Not Found" };
  loseExecuteAnswer = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).endsWith("/token/grant")) return jsonResponse({ id_token: "tok" });
      if (String(url).endsWith("/execute")) {
        executeCalls += 1;
        // As the real sandbox answers a second execute (24 December 2026).
        if (executeCalls > 1) return jsonResponse({ statusCode: "2062", statusMessage: "The payment has already been completed" });
        if (loseExecuteAnswer) throw new DOMException("The operation timed out.", "TimeoutError");
        return jsonResponse(executeResponse);
      }
      if (String(url).endsWith("/payment/status")) return typeof queryResponse === "string" ? new Response(queryResponse) : jsonResponse(queryResponse);
      throw new Error(`unexpected fetch ${url}`);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

/** A new payment at bKash that has not been executed yet, and what execute will answer. */
function exec(invoice: unknown, over: Record<string, unknown> = {}) {
  executeCalls = 0;
  executeResponse = {
    statusCode: "0000",
    transactionStatus: "Completed",
    paymentID: "BKP1",
    trxID: "TRX-1",
    amount: "1100.00",
    currency: "BDT",
    merchantInvoiceNumber: String(invoice),
    paymentExecuteTime: "2026-12-24T09:38:16:285 GMT+0600",
    customerMsisdn: PAYER,
    payerAccount: PAYER,
    ...over,
  };
}
/** The same payment as Query Payment describes it once it is completed: the invoice has another name there. */
function completedInQuery(invoice: unknown, over: Record<string, unknown> = {}) {
  queryResponse = { statusCode: "0000", statusMessage: "Successful", paymentID: "BKP1", trxID: "TRX-1", transactionStatus: "Completed", verificationStatus: "Complete", amount: "1100.00", currency: "BDT", merchantInvoice: String(invoice), payerAccount: PAYER, ...over };
}
const PAYER = "payer-phone-number";
const call = (paymentID = "BKP1", status = "success") =>
  callback(new NextRequest(`https://app.test/api/bkash/callback?paymentID=${paymentID}&status=${status}`), undefined);

describe("bKash callback", () => {
  it("credits a completed payment with the right amount once", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", price: 10, bkashPaymentId: "BKP1" });
    exec(payment._id);
    const res = await call();
    expect(res.headers.get("location")).toContain("success=1");
    await Promise.all([call(), call()]);
    expect(await coinsOf(user._id)).toBe(150);
    expect((await Payment.findById(payment._id))?.gatewayTransactionId).toBe("TRX-1");
  });

  it("tells a buyer who paid the same thing when the callback arrives again, without asking bKash again", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    exec(payment._id);
    const paid = `https://app.test/buyer/coins?success=1&paymentId=${payment._id}`;
    expect((await call()).headers.get("location")).toBe(paid);
    expect((await call()).headers.get("location")).toBe(paid);
    expect(executeCalls).toBe(1);
    expect(await coinsOf(user._id)).toBe(150);
    expect(await PaymentEvent.findOne({ eventId: "BKP1" }).lean()).toMatchObject({ ok: true, outcome: "already_processed", deliveries: 2 });
  });

  it("credits a payment whose execute answer was lost, from what Query Payment says", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    exec(payment._id);
    loseExecuteAnswer = true;
    completedInQuery(payment._id);
    expect((await call()).headers.get("location")).toContain("success=1");
    expect(await coinsOf(user._id)).toBe(150);
    expect((await Payment.findById(payment._id))?.gatewayTransactionId).toBe("TRX-1");
  });

  it("does not call a payment cancelled when bKash gives no clear answer, and credits it once a later delivery gets one", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    exec(payment._id);
    loseExecuteAnswer = true;
    // The page this leads to asks for the payment's status and says it is still being confirmed.
    expect((await call()).headers.get("location")).toBe(`https://app.test/buyer/coins?success=1&paymentId=${payment._id}`);
    expect(await coinsOf(user._id)).toBe(0);
    expect((await Payment.findById(payment._id))?.status).toBe("pending");
    expect(await PaymentEvent.findOne({ eventId: "BKP1" }).lean()).toMatchObject({ ok: false, outcome: "unconfirmed", paymentId: String(payment._id) });

    completedInQuery(payment._id);
    await call();
    expect(await coinsOf(user._id)).toBe(150);
  });

  it("survives bKash's system error, whose body is not valid JSON", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    exec(payment._id, { statusCode: "2056", statusMessage: "Invalid Payment State" });
    queryResponse = '{\n "statusCode": "4016",\n "statusMessage": "A system error occurred! Please try again \n\n"\n}';
    expect((await call()).status).toBe(307);
    expect(await coinsOf(user._id)).toBe(0);
  });

  it("takes a refusal from execute as the last word: nobody was charged", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    // What the real sandbox answers to the same amount from the same wallet twice in a row (24 December 2026). Query
    // Payment then only says "System Error.", which must not turn the refusal into "still being confirmed".
    exec(payment._id, { statusCode: "2029", statusMessage: "Duplicate for All Transactions", transactionStatus: undefined });
    queryResponse = { statusCode: "9999", statusMessage: "System Error." };
    expect((await call()).headers.get("location")).toBe("https://app.test/buyer/coins?cancelled=1");
    expect(await coinsOf(user._id)).toBe(0);
    expect((await PaymentEvent.findOne({ eventId: "BKP1" }).lean())?.outcome).toBe("not_paid");
  });

  it("does not take a system error from execute for a refusal", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    exec(payment._id, { statusCode: "9999", statusMessage: "System Error.", transactionStatus: undefined });
    completedInQuery(payment._id);
    expect((await call()).headers.get("location")).toContain("success=1");
    expect(await coinsOf(user._id)).toBe(150);
  });

  it("says cancelled when bKash says the payment did not go through", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    exec(payment._id, { statusCode: "2056", statusMessage: "Invalid Payment State", transactionStatus: undefined });
    completedInQuery(payment._id, { transactionStatus: "Initiated", trxID: undefined });
    expect((await call()).headers.get("location")).toBe("https://app.test/buyer/coins?cancelled=1");
    expect(await coinsOf(user._id)).toBe(0);
  });

  it("checks the amount in a Query Payment answer too", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", price: 35, coins: 1000, bkashPaymentId: "BKP1" });
    exec(payment._id);
    loseExecuteAnswer = true;
    completedInQuery(payment._id, { amount: "110.00" });
    expect((await call()).headers.get("location")).toContain("cancelled=1");
    expect(await coinsOf(user._id)).toBe(0);
  });

  it("does not store the payer's phone number", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", bkashPaymentId: "BKP1" });
    exec(payment._id);
    await call();
    const saved = await Payment.findById(payment._id).lean();
    expect(saved?.meta).toMatchObject({ trxID: "TRX-1", amount: "1100.00" });
    expect(JSON.stringify(saved)).not.toContain(PAYER);
  });

  it("refuses a lower amount", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash", price: 35, coins: 1000 });
    exec(payment._id, { amount: "110.00" });
    const res = await call();
    expect(res.headers.get("location")).toContain("cancelled=1");
    expect(await coinsOf(user._id)).toBe(0);
  });

  it("refuses a wrong currency, an incomplete transaction and a mismatched paymentID", async () => {
    const user = await createUser(0);
    const payment = await createPayment(user._id, { gateway: "bkash" });
    exec(payment._id, { currency: "USD" });
    await call();
    exec(payment._id, { transactionStatus: "Initiated" });
    await call();
    exec(payment._id, { paymentID: "SOMETHING-ELSE" });
    await call();
    exec(payment._id, { trxID: "" });
    await call();
    expect(await coinsOf(user._id)).toBe(0);
  });

  it("refuses an invoice number that is not one of our payments, or is another gateway's", async () => {
    const user = await createUser(0);
    exec(new mongoose.Types.ObjectId());
    await call();
    exec("not-an-id");
    await call();
    const ssl = await createPayment(user._id, { gateway: "sslcommerz" });
    exec(ssl._id);
    await call();
    expect(await coinsOf(user._id)).toBe(0);
  });

  it("refuses a trxID that already credited another payment", async () => {
    const user = await createUser(0);
    const a = await createPayment(user._id, { gateway: "bkash" });
    const b = await createPayment(user._id, { gateway: "bkash" });
    exec(a._id);
    await call();
    exec(b._id);
    await call();
    expect(await coinsOf(user._id)).toBe(150);
    expect((await Payment.findById(b._id))?.status).toBe("pending");
  });
});
