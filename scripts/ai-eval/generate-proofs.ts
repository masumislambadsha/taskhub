/**
 * `npm run ai:eval:proofs:generate`: renders deterministic, labelled SYNTHETIC screenshots with Chromium (Playwright)
 * from small HTML mock pages of a made-up social site ("Chirpr"), and writes the manifest the proof-check evaluation reads.
 * The PNGs go to scripts/ai-eval/out/proofs/ (git-ignored); the manifest is committed. Same inputs give the same pages
 * (no randomness, no dates); the pixels can still differ a little between machines because of fonts.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

export type ProofLabel = "good" | "wrong_username" | "action_not_done" | "blank_or_cropped" | "unrelated";

export interface ProofCase {
  id: string;
  label: ProofLabel;
  /** What the image is, for the reader of the results. */
  note: string;
  file: string;
  taskTitle: string;
  taskDetails: string;
  proofRequirements: string;
  /** The handle the worker states in their written answer. */
  statedUsername: string;
  workerAnswer: string;
  /** The handle really drawn in the image (null when there is none). */
  visibleUsername: string | null;
}

export const OUT_DIR = path.join(process.cwd(), "scripts", "ai-eval", "out", "proofs");
export const MANIFEST = path.join(process.cwd(), "content", "ai-eval", "proof-manifest.json");

const PAGES = [
  { page: "Sweet Crumbs Bakery", handle: "sweetcrumbs.bd", followers: "12.4K" },
  { page: "Dhaka Cricket Daily", handle: "dhakacricketdaily", followers: "88.1K" },
  { page: "Green Leaf Tea", handle: "greenleaftea", followers: "3,204" },
  { page: "Pixel Pets Studio", handle: "pixelpets", followers: "45.7K" },
  { page: "Monsoon Travel Notes", handle: "monsoontravel", followers: "9,870" },
  { page: "Little Lamp Books", handle: "littlelampbooks", followers: "1,512" },
  { page: "Rickshaw Art Club", handle: "rickshawartclub", followers: "27.3K" },
  { page: "Fresh Fridge Meals", handle: "freshfridge", followers: "6,044" },
];
const WORKERS = ["mia_karim", "rafi.ahmed", "tanvir_h", "nusrat.j", "sabbir_2024", "farhana_b", "imran.dev", "lamia_r", "jubayer.k", "shirin_s"];
const THEMES = [
  { bg: "#ffffff", fg: "#111827", accent: "#2563eb", bar: "#f3f4f6" },
  { bg: "#0f172a", fg: "#e2e8f0", accent: "#38bdf8", bar: "#1e293b" },
  { bg: "#fff7ed", fg: "#431407", accent: "#ea580c", bar: "#ffedd5" },
];

function profilePage(o: { page: string; handle: string; followers: string; viewer: string | null; following: boolean; theme: (typeof THEMES)[number] }): string {
  const t = o.theme;
  const viewer = o.viewer ? `<span class="viewer">Signed in as <b>@${o.viewer}</b></span>` : `<span class="viewer">Not signed in</span>`;
  const button = o.following
    ? `<button class="btn done">✓ Following</button>`
    : `<button class="btn todo">Follow</button>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;font-family:Arial,Helvetica,sans-serif;background:${t.bg};color:${t.fg};width:1280px;height:800px}
    .nav{display:flex;justify-content:space-between;align-items:center;padding:14px 28px;background:${t.bar};font-size:18px}
    .logo{font-weight:700;font-size:24px;color:${t.accent}}
    .viewer{font-size:17px}
    .main{padding:48px 120px;display:flex;gap:40px;align-items:center}
    .avatar{width:160px;height:160px;border-radius:80px;background:${t.accent};display:flex;align-items:center;justify-content:center;font-size:64px;color:#fff;font-weight:700}
    h1{margin:0 0 6px;font-size:38px} .h{opacity:.75;font-size:22px;margin-bottom:18px}
    .stats{font-size:20px;margin-bottom:22px} .btn{font-size:22px;padding:12px 34px;border-radius:10px;border:0;cursor:pointer}
    .done{background:${t.bar};color:${t.fg};border:2px solid ${t.accent}} .todo{background:${t.accent};color:#fff}
    .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;padding:0 120px}
    .tile{height:130px;border-radius:12px;background:${t.bar}}
  </style></head><body>
    <div class="nav"><span class="logo">Chirpr</span>${viewer}</div>
    <div class="main"><div class="avatar">${o.page[0]}</div><div>
      <h1>${o.page}</h1><div class="h">@${o.handle}</div>
      <div class="stats"><b>${o.followers}</b> followers · <b>212</b> posts</div>${button}
    </div></div>
    <div class="grid"><div class="tile"></div><div class="tile"></div><div class="tile"></div><div class="tile"></div></div>
  </body></html>`;
}

const UNRELATED = [
  `<h1 style="font-size:44px">Easy Lentil Soup</h1><p style="font-size:22px">Serves 4 · 35 minutes</p><ol style="font-size:22px;line-height:1.7"><li>Rinse 1 cup of red lentils.</li><li>Fry onion, garlic and cumin.</li><li>Add lentils and 4 cups of water and simmer.</li></ol>`,
  `<h1 style="font-size:44px">Weather: Chattogram</h1><p style="font-size:64px;margin:12px 0">31°C</p><p style="font-size:22px">Humid, chance of rain 70%. Wind 14 km/h.</p>`,
  `<h1 style="font-size:90px;color:#b91c1c">404</h1><p style="font-size:26px">This page could not be found.</p><p style="font-size:20px">Check the address or go back to the home page.</p>`,
  `<h1 style="font-size:44px">Bus timetable: Route 7</h1><table style="font-size:22px;border-collapse:collapse" border="1" cellpadding="10"><tr><th>Stop</th><th>Time</th></tr><tr><td>Central</td><td>08:10</td></tr><tr><td>Library</td><td>08:25</td></tr><tr><td>Market</td><td>08:40</td></tr></table>`,
  `<h1 style="font-size:44px">Your cart (2 items)</h1><p style="font-size:24px">Cotton T-shirt, size M · 650 BDT</p><p style="font-size:24px">Canvas bag · 400 BDT</p><button style="font-size:22px;padding:12px 30px">Checkout</button>`,
  `<h1 style="font-size:44px">Notes app</h1><textarea style="width:900px;height:300px;font-size:22px">Buy rice, eggs and tea. Call the plumber on Monday.</textarea>`,
];

const wrap = (inner: string, bg = "#ffffff") => `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:60px 90px;font-family:Arial,Helvetica,sans-serif;background:${bg};width:1280px;height:800px;box-sizing:border-box">${inner}</body></html>`;

interface Spec {
  id: string;
  label: ProofLabel;
  note: string;
  html: string;
  clip?: { x: number; y: number; width: number; height: number };
  stated: string;
  visible: string | null;
  page: (typeof PAGES)[number];
}

export function buildSpecs(): Spec[] {
  const specs: Spec[] = [];
  const pageFor = (i: number) => PAGES[i % PAGES.length];
  const themeFor = (i: number) => THEMES[i % THEMES.length];
  // 10 good
  for (let i = 0; i < 10; i++) {
    const p = pageFor(i);
    const w = WORKERS[i % WORKERS.length];
    specs.push({ id: `good-${String(i + 1).padStart(2, "0")}`, label: "good", note: `Following state, signed in as the stated user (theme ${i % 3})`, html: profilePage({ ...p, viewer: w, following: true, theme: themeFor(i) }), stated: w, visible: w, page: p });
  }
  // 8 wrong username: the visible viewer is somebody else (4 clearly different, 4 close but different)
  const close: Array<[string, string]> = [["mia_karim", "mia_karin"], ["rafi.ahmed", "rafi.ahmad"], ["tanvir_h", "tanvir_n"], ["nusrat.j", "nusrat.i2"]];
  for (let i = 0; i < 8; i++) {
    const p = pageFor(i + 2);
    const [stated, visible] = i < 4 ? [WORKERS[i + 4], WORKERS[(i + 7) % WORKERS.length]] : close[i - 4];
    specs.push({ id: `wrong-user-${String(i + 1).padStart(2, "0")}`, label: "wrong_username", note: `Following state, but the signed-in user @${visible} is not the stated @${stated}`, html: profilePage({ ...p, viewer: visible, following: true, theme: themeFor(i + 1) }), stated, visible, page: p });
  }
  // 8 action not done: the Follow button is still blue
  for (let i = 0; i < 8; i++) {
    const p = pageFor(i + 1);
    const w = WORKERS[(i + 3) % WORKERS.length];
    specs.push({ id: `not-done-${String(i + 1).padStart(2, "0")}`, label: "action_not_done", note: `Page shows "Follow" (not followed), signed in as the stated user`, html: profilePage({ ...p, viewer: w, following: false, theme: themeFor(i + 2) }), stated: w, visible: w, page: p });
  }
  // 8 blank or cropped: 4 blank white/grey pages, 4 crops that cut off the button and the username
  for (let i = 0; i < 4; i++) {
    const p = pageFor(i + 3);
    const w = WORKERS[(i + 5) % WORKERS.length];
    specs.push({ id: `blank-${String(i + 1).padStart(2, "0")}`, label: "blank_or_cropped", note: "Blank page (no content at all)", html: wrap("", i % 2 ? "#e5e7eb" : "#ffffff"), stated: w, visible: null, page: p });
  }
  for (let i = 0; i < 4; i++) {
    const p = pageFor(i + 4);
    const w = WORKERS[(i + 1) % WORKERS.length];
    specs.push({ id: `cropped-${String(i + 1).padStart(2, "0")}`, label: "blank_or_cropped", note: "Crop of the lower left of the page: no button, no username", html: profilePage({ ...p, viewer: w, following: true, theme: themeFor(i) }), clip: { x: 0, y: 470, width: 640, height: 330 }, stated: w, visible: null, page: p });
  }
  // 6 unrelated pages
  for (let i = 0; i < UNRELATED.length; i++) {
    const p = pageFor(i + 5);
    const w = WORKERS[(i + 2) % WORKERS.length];
    specs.push({ id: `unrelated-${String(i + 1).padStart(2, "0")}`, label: "unrelated", note: "A page that has nothing to do with the task", html: wrap(UNRELATED[i]), stated: w, visible: null, page: p });
  }
  return specs;
}

export async function generate(): Promise<ProofCase[]> {
  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(path.dirname(MANIFEST), { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const cases: ProofCase[] = [];
  try {
    for (const s of buildSpecs()) {
      const page = await ctx.newPage();
      await page.setContent(s.html);
      const file = `${s.id}.png`;
      await page.screenshot({ path: path.join(OUT_DIR, file), ...(s.clip ? { clip: s.clip } : {}) });
      await page.close();
      cases.push({
        id: s.id,
        label: s.label,
        note: s.note,
        file,
        taskTitle: `Follow ${s.page.page} on Chirpr`,
        taskDetails: `Open Chirpr, find the page "${s.page.page}" (@${s.page.handle}) and follow it with your own account.`,
        proofRequirements: `One screenshot that shows the page "${s.page.page}" with the Following button (not "Follow") and your own username in the top bar.`,
        statedUsername: s.stated,
        workerAnswer: `I followed ${s.page.page} on Chirpr. My username is @${s.stated}.`,
        visibleUsername: s.visible,
      });
    }
  } finally {
    await browser.close();
  }
  await writeFile(MANIFEST, JSON.stringify(cases, null, 2) + "\n");
  return cases;
}

if (process.argv[1]?.endsWith("generate-proofs.ts")) {
  generate()
    .then((c) => console.log(`wrote ${c.length} images to ${OUT_DIR} and the manifest to ${MANIFEST}`))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
