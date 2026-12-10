import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { isParticipant, parseConversationId } from "@/lib/conversation";
import Message from "@/models/Message";
import { apiError } from "@/lib/api-errors";

interface Props {
  params: Promise<{ conversationId: string }>;
}


async function handleGET(_req: Request, { params }: Props) {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);

  const { conversationId } = await params;
  if (!parseConversationId(conversationId)) {
    return apiError("VALIDATION_FAILED", 400, { error: "Invalid conversation ID" });
  }

  const userId = session.user.id;
  if (!isParticipant(conversationId, userId)) {
    return apiError("FORBIDDEN", 403);
  }

  await connectDB();

  // Loading the history does not mark it read: the open, visible chat tells the
  // realtime server how far it has read (conversation:read), which also lets the
  // sender see blue ticks only when the message was actually seen.
  const messages = await Message.find({ conversationId })
    .sort("createdAt")
    .lean();

  return NextResponse.json(messages);
}

export const GET = withAuthGuard(handleGET);
