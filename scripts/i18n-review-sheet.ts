/**
 * Builds the Bangla review kit in docs/i18n-review/ from messages/*.json and content/help.
 *
 *   npm run i18n:review
 *
 * Output (all generated; do not edit by hand, edit the CSV Bangla column and send it back):
 *   ui-strings.md / ui-strings.csv        every UI string outside `emails`, grouped by namespace
 *   email-strings.md / email-strings.csv  the `emails.*` keys (email templates)
 *   help/<article>.md                     one file per help article, English and Bangla side by side
 *   legal-drafts.md                       the DRAFT Bangla Terms and Privacy pages
 *   README.md                             how to review and send fixes, with counts
 */
import fs from "node:fs";
import path from "node:path";
import { getTermsContent } from "../src/lib/legal/terms-content";
import { getPrivacyContent } from "../src/lib/legal/privacy-content";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs", "i18n-review");

type Row = { key: string; en: string; bn: string; untranslated: boolean };
type Group = { ns: string; rows: Row[]; chars: number; untranslated: number };

function flatten(o: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else out[prefix] = String(o);
  return out;
}

const hasLetters = (s: string) => /\p{L}/u.test(s);

function readMessages() {
  const en = flatten(JSON.parse(fs.readFileSync(path.join(ROOT, "messages/en.json"), "utf8")));
  const bn = flatten(JSON.parse(fs.readFileSync(path.join(ROOT, "messages/bn.json"), "utf8")));
  return { en, bn };
}

/** Group rows by top-level namespace. Namespaces with the most user-visible text come first; admin screens last. */
export function buildGroups(en: Record<string, string>, bn: Record<string, string>, pick: (ns: string) => boolean): Group[] {
  const map = new Map<string, Group>();
  for (const key of Object.keys(en)) {
    const ns = key.split(".")[0];
    if (!pick(ns)) continue;
    const e = en[key];
    const b = bn[key] ?? "";
    const untranslated = hasLetters(e) && e.trim() === b.trim();
    const g = map.get(ns) ?? { ns, rows: [], chars: 0, untranslated: 0 };
    g.rows.push({ key, en: e, bn: b, untranslated });
    g.chars += e.length;
    if (untranslated) g.untranslated++;
    map.set(ns, g);
  }
  const isAdmin = (ns: string) => ns.startsWith("admin");
  return [...map.values()].sort((a, b) => Number(isAdmin(a.ns)) - Number(isAdmin(b.ns)) || b.chars - a.chars || a.ns.localeCompare(b.ns));
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");
const csvCell = (s: string) => `"${s.replace(/"/g, '""')}"`;

export function toCsv(groups: Group[]): string {
  const lines = ["key,English,Bangla,notes"];
  for (const g of groups) for (const r of g.rows) lines.push([r.key, r.en, r.bn, ""].map(csvCell).join(","));
  // UTF-8 BOM so Excel opens Bangla correctly.
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export function toMarkdown(title: string, intro: string, groups: Group[]): string {
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  const untr = groups.reduce((n, g) => n + g.untranslated, 0);
  const out = [`# ${title}`, "", intro, "", `${total} strings, ${untr} marked ⚠ where the Bangla is identical to the English (untranslated, or a name that stays the same).`, "", "## Contents", ""];
  for (const g of groups) out.push(`- [${g.ns}](#${g.ns.toLowerCase()}) — ${g.rows.length} strings${g.untranslated ? `, ${g.untranslated} ⚠` : ""}`);
  out.push("");
  for (const g of groups) {
    out.push(`## ${g.ns}`, "", `${g.rows.length} strings, ${g.chars} characters of English${g.untranslated ? `, ${g.untranslated} ⚠ untranslated` : ""}.`, "", "| Key | English | Bangla |", "| --- | --- | --- |");
    for (const r of g.rows) out.push(`| \`${r.key}\` | ${cell(r.en)} | ${r.untranslated ? "⚠ " : ""}${cell(r.bn)} |`);
    out.push("");
  }
  return out.join("\n");
}

function blocks(md: string): string[] {
  return md.trim().split(/\r?\n\s*\r?\n/);
}

function helpSheets(): { slug: string; blocks: number; matched: boolean; same: number }[] {
  const dir = path.join(ROOT, "content/help");
  const outDir = path.join(OUT, "help");
  fs.mkdirSync(outDir, { recursive: true });
  const res: { slug: string; blocks: number; matched: boolean; same: number }[] = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".md")).sort()) {
    const slug = f.replace(/\.md$/, "");
    const bnPath = path.join(dir, "bn", f);
    const enB = blocks(fs.readFileSync(path.join(dir, f), "utf8"));
    const bnB = fs.existsSync(bnPath) ? blocks(fs.readFileSync(bnPath, "utf8")) : [];
    const n = Math.max(enB.length, bnB.length);
    const matched = enB.length === bnB.length;
    let same = 0;
    const out = [
      `# Help article: ${slug}`,
      "",
      `Source: \`content/help/${f}\` (English) and \`content/help/bn/${f}\` (Bangla). To fix the Bangla, edit the Bangla column below (or send the corrected text) and keep the same paragraph order.`,
      "",
      matched ? `${n} paragraphs, English and Bangla line up one to one.` : `⚠ The English has ${enB.length} paragraphs and the Bangla ${bnB.length}; they do not line up one to one.`,
      "",
      "| # | English | Bangla |",
      "| --- | --- | --- |",
    ];
    for (let i = 0; i < n; i++) {
      const e = enB[i] ?? "";
      const b = bnB[i] ?? "";
      const flag = e && e === b && hasLetters(e);
      if (flag) same++;
      out.push(`| ${i + 1} | ${cell(e)} | ${flag ? "⚠ " : ""}${cell(b)} |`);
    }
    out.push("");
    fs.writeFileSync(path.join(outDir, `${slug}.md`), out.join("\n"));
    res.push({ slug, blocks: n, matched, same });
  }
  return res;
}

function legalSheet(): { terms: number; privacy: number } {
  const t = getTermsContent("bn");
  const p = getPrivacyContent("bn");
  const te = getTermsContent("en");
  const pe = getPrivacyContent("en");
  const out = [
    "# DRAFT — Bangla Terms of Service and Privacy Policy",
    "",
    "> **DRAFT. Needs legal review AND native-speaker review before it is treated as final.** The pages are live behind the locale switch (Bangla shows a yellow DRAFT banner at the top). The English text is the source of truth; this is a plain translation, not legal advice. Please also decide whether the banner sentence \"the English version governs in law\" is what you want to say.",
    "",
    "Source files: `src/lib/legal/terms-content.ts` and `src/lib/legal/privacy-content.ts` (the `bn` objects).",
    "",
    "## Terms of Service",
    "",
    "| Part | English | Bangla (DRAFT) |",
    "| --- | --- | --- |",
    `| Title | ${cell(te.titleTop + " " + te.titleBottom)} | ${cell(t.titleTop + " " + t.titleBottom)} |`,
    `| Intro | ${cell(te.intro)} | ${cell(t.intro)} |`,
    `| Summary | ${cell(te.summary)} | ${cell(t.summary)} |`,
  ];
  te.highlights.forEach((h, i) => out.push(`| Highlight ${i + 1} | ${cell(h.label + " — " + h.sub)} | ${cell(t.highlights[i].label + " — " + t.highlights[i].sub)} |`));
  te.sections.forEach((s, i) => out.push(`| §${s.number} ${cell(s.title)} | ${cell(s.content)} | **${cell(t.sections[i].title)}**<br>${cell(t.sections[i].content)} |`));
  out.push("", "## Privacy Policy", "", "| Part | English | Bangla (DRAFT) |", "| --- | --- | --- |");
  out.push(`| Title | ${cell(pe.titleTop + " " + pe.titleBottom)} | ${cell(p.titleTop + " " + p.titleBottom)} |`);
  out.push(`| Intro | ${cell(pe.intro)} | ${cell(p.intro)} |`);
  out.push(`| Short version | ${cell(pe.short)} | ${cell(p.short)} |`);
  pe.principles.forEach((x, i) => out.push(`| Principle ${i + 1} | ${cell(x.title + " — " + x.desc)} | ${cell(p.principles[i].title + " — " + p.principles[i].desc)} |`));
  pe.sections.forEach((s, i) => {
    const b = p.sections[i];
    const eText = [s.content, ...s.bullets.map((x) => "• " + x)].join("<br>");
    const bText = [b.content, ...b.bullets.map((x) => "• " + x)].join("<br>");
    out.push(`| §${s.number} ${cell(s.title)} (${cell(s.badge)}) | ${cell(eText)} | **${cell(b.title)}** (${cell(b.badge)})<br>${cell(bText)} |`);
  });
  out.push("");
  fs.writeFileSync(path.join(OUT, "legal-drafts.md"), out.join("\n"));
  return { terms: te.sections.length, privacy: pe.sections.length };
}

function readme(c: {
  ui: { strings: number; untranslated: number; ns: number };
  em: { strings: number; untranslated: number };
  help: { slug: string; blocks: number; matched: boolean; same: number }[];
  legal: { terms: number; privacy: number };
}): string {
  const helpTotal = c.help.reduce((n, h) => n + h.blocks, 0);
  return `# Bangla review kit

Generated by \`npm run i18n:review\` (script: \`scripts/i18n-review-sheet.ts\`). Do not edit these files by hand; the next run overwrites them. Re-run the command after any message change to refresh them.

## What is here

| File | What it holds | Size |
| --- | --- | --- |
| \`ui-strings.md\` / \`ui-strings.csv\` | Every screen string (buttons, labels, errors, notifications), grouped by area | ${c.ui.strings} strings in ${c.ui.ns} groups, ${c.ui.untranslated} ⚠ untranslated |
| \`email-strings.md\` / \`email-strings.csv\` | The \`emails.*\` keys: password reset, withdrawal, and the other email templates | ${c.em.strings} strings, ${c.em.untranslated} ⚠ untranslated |
| \`help/<article>.md\` | The help-centre articles, English and Bangla paragraph by paragraph | ${c.help.length} files, ${helpTotal} paragraphs |
| \`legal-drafts.md\` | DRAFT Bangla Terms of Service (${c.legal.terms} sections) and Privacy Policy (${c.legal.privacy} sections) | needs legal + native review |

Groups are ordered with the most user-visible text first (public pages, the worker and buyer screens, sign-in), and the admin screens last, because admins are staff.

## How to read the sheets

- **⚠** in the Markdown means the Bangla is identical to the English. Most are still to translate; a few are fine to leave (brand names, \`bKash\`, \`Stripe\`, units). Tell me which.
- Text in curly braces such as \`{count}\`, \`{name}\` or \`{coins}\` is filled in by the app. **Keep it exactly as written** and only move it to where it reads naturally in Bangla. Some strings use ICU plural forms, for example \`{count, plural, one {# task} other {# tasks}}\`: keep the structure (\`plural\`, \`one\`, \`other\`, \`#\`) and translate only the words.
- Tags such as \`<b>…</b>\`, \`<link>…</link>\` or \`<n>…</n>\` mark bold text, links or numbers; keep them around the same words.
- Check, in this order of importance: money and coins (wrong numbers or rates are the worst mistake), words buyers and workers see every day (task, submission, withdrawal, escrow), error messages, then tone.

## How to send fixes

**Easiest: edit the CSV.**

1. Open \`ui-strings.csv\` (or \`email-strings.csv\`) in Google Sheets or Excel. The file is UTF-8 with a BOM, so Bangla shows correctly. In Google Sheets use File → Import → Upload, separator "comma".
2. Change only the **Bangla** column. Do not change the **key** or **English** columns. Use the **notes** column for anything you want to tell me (for example "keep as is", "not sure", "tone too formal").
3. Send me the file (or only the rows you changed). Keep the key in every row; I match fixes by key.
4. I apply the changes to \`messages/bn.json\`, run the tests (they check that every key exists in both languages, that placeholders match and that Bangla is not a copy of English) and open a pull request for you to look at.

**Help articles:** edit the Bangla column in \`help/<article>.md\`, or send the corrected paragraphs with their number. Keep the same number and order of paragraphs. Prices and rates in the article (for example 10 coins = $1, minimum withdrawal 200 coins) must stay the same as in English.

**Terms and Privacy:** read \`legal-drafts.md\`. They are drafts that I wrote as a plain translation. Please mark each section "ok", "fix: <text>" or "ask a lawyer". They are already visible at /terms and /privacy when the site language is Bangla, with a yellow DRAFT banner. Until you and a lawyer have signed off, keep that banner.

## Notes

- The legal drafts use Bangla numerals (০১, ১০ কয়েন) and the brand as টাস্কহাব, as in the rest of the Bangla UI. Tell me if you prefer 1, 2, 3 or "TaskHub".
- Source of truth: \`messages/en.json\`, \`messages/bn.json\`, \`content/help/\`, \`content/help/bn/\`, \`src/lib/legal/\`.
`;
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { en, bn } = readMessages();
  const ui = buildGroups(en, bn, (ns) => ns !== "emails");
  const em = buildGroups(en, bn, (ns) => ns === "emails");
  fs.writeFileSync(path.join(OUT, "ui-strings.csv"), toCsv(ui));
  fs.writeFileSync(path.join(OUT, "ui-strings.md"), toMarkdown("UI strings: English and Bangla", "Every on-screen string except email templates. Groups with the most user-visible text come first. See [README](README.md) for how to review and send fixes.", ui));
  fs.writeFileSync(path.join(OUT, "email-strings.csv"), toCsv(em));
  fs.writeFileSync(path.join(OUT, "email-strings.md"), toMarkdown("Email templates: English and Bangla", "The `emails.*` keys. See [README](README.md) for how to review and send fixes.", em));
  const help = helpSheets();
  const legal = legalSheet();
  const count = (gs: Group[]) => ({ strings: gs.reduce((n, g) => n + g.rows.length, 0), untranslated: gs.reduce((n, g) => n + g.untranslated, 0) });
  fs.writeFileSync(path.join(OUT, "README.md"), readme({ ui: { ...count(ui), ns: ui.length }, em: count(em), help, legal }));
  const u = count(ui);
  const e = count(em);
  console.log(`ui-strings: ${u.strings} strings in ${ui.length} groups, ${u.untranslated} untranslated`);
  console.log(`email-strings: ${e.strings} strings, ${e.untranslated} untranslated`);
  console.log(`help: ${help.length} files, ${help.reduce((n, h) => n + h.blocks, 0)} paragraphs, ${help.filter((h) => !h.matched).length} not aligned`);
  console.log(`legal drafts: terms ${legal.terms} sections, privacy ${legal.privacy} sections`);
}

if (process.argv[1] && /i18n-review-sheet\.ts$/.test(process.argv[1])) main();
