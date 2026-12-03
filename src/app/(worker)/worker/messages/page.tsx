import { Suspense } from "react";
import MessagesUI from "@/components/messages/MessagesUI";

export default function WorkerMessagesPage() {
  return (
    <Suspense>
      <MessagesUI role="worker" />
    </Suspense>
  );
}
