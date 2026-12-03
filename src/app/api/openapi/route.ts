import { NextResponse } from "next/server";
import { buildOpenApi } from "@/lib/openapi/build";

export const dynamic = "force-static";

/** The OpenAPI 3.1 document for the public API. */
export async function GET() {
  return NextResponse.json(buildOpenApi(), { headers: { "Cache-Control": "public, max-age=300" } });
}
