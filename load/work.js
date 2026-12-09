// k6 "work" scenario: workers submit proof and buyers approve it, so every iteration
// moves coins through the ledger (transactions on MongoDB).
//   npm run load:work-setup     (creates accounts and tasks, writes load/.work-sessions.json)
//   k6 run -e SESSIONS=/load/.work-sessions.json /load/work.js
// One scenario, one VU per person: VUs 1..BUYERS are buyers (each approves only their own tasks' pending
// submissions, so two VUs never fight over the same one) and the rest are workers, each with their own session
// cookie, who submit to the tasks in turn. A worker can submit once per task and 30 times per hour, so a worker
// VU stops after SUBMITS submissions and then idles until DURATION ends.
import http from "k6/http";
import { check, sleep } from "k6";
import { SharedArray } from "k6/data";

const BASE = __ENV.BASE_URL || "http://nginx";
const FILE = __ENV.SESSIONS || "/load/.work-sessions.json";
const SUBMITS = Number(__ENV.SUBMITS || 25);
const raw = new SharedArray("sessions", () => [JSON.parse(open(FILE))]);
const S = raw[0];
const WORKERS = Math.min(Number(__ENV.WORKER_VUS || S.workers.length), S.workers.length);
const BUYERS = S.buyers.length;
const THINK = Number(__ENV.THINK || 2); // seconds between a worker's submissions (random 0.5x to 1.5x)

export const options = {
  scenarios: {
    work: { executor: "constant-vus", vus: BUYERS + WORKERS, duration: __ENV.DURATION || "2m" },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{name:submit}": ["p(95)<500"],
    "http_req_duration{name:approve}": ["p(95)<500"],
    "http_req_duration{name:pending-list}": ["max>=0"],
  },
};

const headers = (p, extra) => Object.assign({ "Content-Type": "application/json", Cookie: p.cookie }, extra || {});
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
// LOGFAIL=1 prints one line per failed request ("FAIL <epoch ms> <name> <status>", status 0 = no answer), so a
// chaos run can line the failures up with the moment a container was stopped.
const failed = (name, r, ok) => {
  if (__ENV.LOGFAIL && r.status !== ok) console.log(`FAIL ${Date.now()} ${name} ${r.status}`);
};

export default function () {
  if (__VU <= BUYERS) return approve(S.buyers[__VU - 1]);
  return submit(S.workers[__VU - BUYERS - 1]);
}

function submit(w) {
  if (__ITER >= SUBMITS) {
    sleep(5);
    return;
  }
  const taskId = S.taskIds[(__ITER + __VU) % S.taskIds.length];
  const res = http.post(
    `${BASE}/api/v1/submissions`,
    JSON.stringify({ taskId, details: "Load test submission details", proofLinks: [`https://example.com/proof/${uid()}`] }),
    { headers: headers(w, { "Idempotency-Key": uid() }), tags: { name: "submit" }, responseCallback: http.expectedStatuses(201) },
  );
  check(res, { "submit 201": (r) => r.status === 201 });
  failed("submit", res, 201);
  if (res.status !== 201 && __ENV.DEBUG) console.log(`submit ${taskId} -> ${res.status} ${res.body}`);
  sleep(THINK * (0.5 + Math.random()));
}

function approve(b) {
  const list = http.get(`${BASE}/api/v1/submissions?status=pending&limit=10`, { headers: headers(b), tags: { name: "pending-list" } });
  check(list, { "list 200": (r) => r.status === 200 });
  failed("pending-list", list, 200);
  const subs = list.status === 200 ? list.json("submissions") || [] : [];
  for (const s of subs) {
    const r = http.patch(`${BASE}/api/v1/submissions/${s._id}/status`, JSON.stringify({ action: "approve" }), {
      headers: headers(b, { "Idempotency-Key": uid() }),
      tags: { name: "approve" },
    });
    check(r, { "approve 200": (x) => x.status === 200 });
    failed("approve", r, 200);
    if (r.status !== 200 && __ENV.DEBUG) console.log(`approve ${s._id} -> ${r.status} ${r.body}`);
  }
  sleep(subs.length ? 0.5 : 2);
}
