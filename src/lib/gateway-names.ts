const NAMES: Record<string, string> = { stripe: "Stripe", bkash: "bKash", sslcommerz: "SSLCommerz" };

/** How a payment gateway writes its own name; one we do not know is shown as stored. */
export const gatewayName = (id: string) => NAMES[id] ?? id;
