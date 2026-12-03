// Creates a task through the TaskHub API and prints every signed webhook it receives.
//
//   TASKHUB_URL=https://your-taskhub.example TASKHUB_KEY=th_live_... TASKHUB_WEBHOOK_SECRET=whsec_... \
//     node docs/examples/quickstart.mjs
//
// The key needs the tasks:write scope. The webhook endpoint (added on the Developers screen, or with
// POST /api/v1/webhooks) must be a public https URL that reaches this script, for example through a tunnel.
import { randomUUID } from "node:crypto";
import http from "node:http";
import { verifyTaskHubSignature } from "./verify-signature.mjs";

const { TASKHUB_URL, TASKHUB_KEY, TASKHUB_WEBHOOK_SECRET } = process.env;
if (!TASKHUB_URL || !TASKHUB_KEY || !TASKHUB_WEBHOOK_SECRET) throw new Error("Set TASKHUB_URL, TASKHUB_KEY and TASKHUB_WEBHOOK_SECRET");

// 1. Receive webhooks. Read the raw body first: the signature is over exactly these bytes.
http
  .createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!verifyTaskHubSignature(TASKHUB_WEBHOOK_SECRET, String(req.headers["taskhub-signature"]), raw)) {
        res.writeHead(400).end("bad signature");
        return;
      }
      const event = JSON.parse(raw);
      console.log(`webhook ${event.type}:`, event.data);
      res.writeHead(200).end("ok"); // any 2xx counts; anything else is retried with backoff
    });
  })
  .listen(8080, () => console.log("listening for webhooks on :8080"));

// 2. Create a task. The Idempotency-Key makes a retry safe: the same key returns the same task and charges once.
const res = await fetch(`${TASKHUB_URL}/api/v1/external/tasks`, {
  method: "POST",
  headers: { authorization: `Bearer ${TASKHUB_KEY}`, "content-type": "application/json", "idempotency-key": randomUUID() },
  body: JSON.stringify({
    title: "Subscribe to my channel",
    details: "Open the link, press subscribe and send a screenshot as proof.",
    category: "Social Media",
    requiredWorkers: 3,
    payableAmount: 10,
    completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
    submissionInfo: "A screenshot showing the Subscribed button.",
  }),
});
const body = await res.json();
if (!res.ok) throw new Error(`${res.status} ${body.code}: ${body.detail ?? body.title}`); // RFC 9457 problem details
console.log("created task", body.id);
