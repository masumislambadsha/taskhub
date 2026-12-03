import { Suspense } from "react";
import MessagesUI from "@/components/messages/MessagesUI";

export default function BuyerMessagesPage() {
  return (
    <Suspense>
      <MessagesUI role="buyer" />
    </Suspense>
  );
}
