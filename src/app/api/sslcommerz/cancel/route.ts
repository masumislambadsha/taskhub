import { returnToApp } from "@/lib/sslcommerz";

export async function POST() {
  return returnToApp("status=cancelled");
}
