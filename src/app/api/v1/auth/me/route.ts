import { NextRequest, NextResponse } from "next/server";
import { decode } from "next-auth/jwt";
import { apiError } from "@/lib/api-errors";

function getJwtSalt(): string {
  const url = process.env.NEXTAUTH_URL || "http://localhost:3000";
  return url.startsWith("https://") ? "__Secure-authjs.session-token" : "authjs.session-token";
}

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return apiError("UNAUTHORIZED", 401);
    }

    const token = authHeader.slice(7);

    const decoded = await decode({
      token,
      salt: getJwtSalt(),
      secret: process.env.NEXTAUTH_SECRET!,
    });
    if (!decoded || !decoded.id) {
      return apiError("INVALID_TOKEN", 401);
    }

    return NextResponse.json({
      id: decoded.id,
      name: decoded.name,
      email: decoded.email,
      role: decoded.role,
      coins: decoded.coins,
      picture: decoded.picture,
    });
  } catch (error) {
    console.error("Token decode error:", error);
    return apiError("INVALID_TOKEN", 401);
  }
}
