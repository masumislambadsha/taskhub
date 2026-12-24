import { NextRequest } from "next/server";
import { returnToApp } from "@/lib/sslcommerz";

// Only redirect: this browser POST is unauthenticated, so only the validated
// success and IPN path may change a payment.
export async function POST(req: NextRequest) {
  return returnToApp("status=cancelled");
}
