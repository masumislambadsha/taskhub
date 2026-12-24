"use client";

import axios from "axios";
import { useLocale, useTranslations } from "next-intl";
import toast from "react-hot-toast";
import type { Locale } from "@/i18n/config";
import type { WebhookEvent } from "@/lib/developer-options";
import { formatNumber } from "@/lib/format";

export interface Endpoint {
  _id: string;
  url: string;
  events: WebhookEvent[];
}

export interface Delivery {
  _id: string;
  endpointId: string;
  event: WebhookEvent | "ping";
  status: "pending" | "delivered" | "failed";
  attempts: number;
  lastStatus?: number;
  lastError?: string;
  createdAt: string;
}

export const ENDPOINTS = ["webhooks"];
export const DELIVERIES = ["webhook-deliveries"];

export const loadEndpoints = () => axios.get<{ endpoints: Endpoint[] }>("/api/v1/webhooks").then((r) => r.data.endpoints);
export const loadDeliveries = () => axios.get<{ deliveries: Delivery[] }>("/api/v1/webhook-deliveries?limit=20").then((r) => r.data.deliveries);

/** Commands are the same in both languages. */
export const curlCommand = (key: string, list: "tasks" | "submissions") => `curl ${location.origin}/api/v1/external/${list} -H "Authorization: Bearer ${key}"`;
export const mcpCommand = (key: string) => `claude mcp add --transport http taskhub ${location.origin}/api/mcp --header "Authorization: Bearer ${key}"`;

/** A key in the messages cannot hold a dot. */
export const eventKey = (event: string) => event.replace(".", "_");

/** An HTTP status code is a name, not an amount: no thousands separator, but the digits of the language. */
export const useStatusCode = () => {
  const locale = useLocale() as Locale;
  return (code: number) => formatNumber(code, locale, { useGrouping: false });
};

/** Says how a test or a repeated message ended. */
export function useOutcome() {
  const t = useTranslations("buyerDeveloper.log");
  const code = useStatusCode();
  return ({ status, lastStatus }: Pick<Delivery, "status" | "lastStatus">) => {
    if (status === "delivered") toast.success(t("arrived", { code: code(lastStatus ?? 200) }));
    else if (status === "pending") toast(t("onTheWay"));
    else toast.error(lastStatus ? t("refused", { code: code(lastStatus) }) : t("noAnswer"));
  };
}
