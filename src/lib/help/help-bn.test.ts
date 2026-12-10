// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { chunkArticle, titleOf } from "./chunk";
import { HELP_DIR } from "./ingest";
import { OVERVIEW_HEADING, langOfText } from "./lang";
import { anchorOf, banglaDigits, loadArticle } from "./render";

const BN_DIR = path.join(HELP_DIR, "bn");
const mdFiles = async (dir: string) => (await readdir(dir)).filter((f) => f.endsWith(".md")).sort();
const headings = (md: string) => [...md.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]);
/** Every number written in an article, in Latin digits and without thousands commas, in order of size. */
const numbers = (md: string) =>
  [...banglaToLatin(md).replace(/(\d),(\d)/g, "$1$2").matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
const banglaToLatin = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

describe("Bangla help articles", () => {
  it("every Bangla file has an English twin with the same slug (and every English article has a Bangla one)", async () => {
    const en = await mdFiles(HELP_DIR);
    const bn = await mdFiles(BN_DIR);
    expect(bn.filter((f) => !en.includes(f))).toEqual([]);
    expect(en.filter((f) => !bn.includes(f))).toEqual([]);
    expect(bn.length).toBeGreaterThan(0);
  });

  it("each translation has the same sections and the same numbers as the English article", async () => {
    for (const f of await mdFiles(BN_DIR)) {
      const en = await readFile(path.join(HELP_DIR, f), "utf8");
      const bn = await readFile(path.join(BN_DIR, f), "utf8");
      expect(headings(bn), `${f} sections`).toHaveLength(headings(en).length);
      expect(numbers(bn), `${f} numbers`).toEqual(numbers(en));
      expect((bn.match(/^(-|\d+\.)\s/gm) ?? []).length, `${f} list items`).toBe((en.match(/^(-|\d+\.)\s/gm) ?? []).length);
      expect(langOfText(titleOf(bn, "")), `${f} title is Bangla`).toBe("bn");
    }
  });

  it("the chunker splits a Bangla article by its headings and keeps the text whole", async () => {
    const md = await readFile(path.join(BN_DIR, "withdrawals.md"), "utf8");
    const chunks = chunkArticle(md, OVERVIEW_HEADING.bn);
    expect(chunks.map((c) => c.heading)).toEqual(headings(md));
    expect(chunks.every((c) => langOfText(c.text) === "bn")).toBe(true);
    expect(chunks.find((c) => c.heading === "অনুরোধের সীমা")?.text).toContain("3টি");
    // Text before the first heading gets the Bangla "overview" name.
    expect(chunkArticle("# শিরোনাম\nভূমিকা।\n## ক\nখ।\n", OVERVIEW_HEADING.bn)[0]).toEqual({ heading: "সংক্ষেপে", text: "ভূমিকা।" });
    // A long Bangla section is cut with the same overlap as English.
    const long = `# শ\n## বড়\n${Array.from({ length: 1000 }, (_, i) => `শব্দ${i}`).join(" ")}`;
    expect(chunkArticle(long).map((c) => c.text.split(" ").length)).toEqual([450, 450, 180]);
  });

  it("Bangla headings make non-empty, distinct anchors that citation links can use", async () => {
    for (const f of await mdFiles(BN_DIR)) {
      const ids = headings(await readFile(path.join(BN_DIR, f), "utf8")).map(anchorOf);
      expect(ids.every(Boolean), f).toBe(true);
      expect(new Set(ids).size, f).toBe(ids.length);
    }
    expect(anchorOf("Minimum and limits")).toBe("minimum-and-limits");
    expect(anchorOf("অনুরোধের সীমা")).toBe("অনুরোধের-সীমা");
  });

  it("the page shows the article in the visitor's language and falls back to English when there is no translation", async () => {
    const bn = await loadArticle("coins", "bn");
    expect(bn?.lang).toBe("bn");
    expect(bn?.title).toBe("কয়েন ও দাম");
    const en = await loadArticle("coins", "en");
    expect(en?.lang).toBe("en");
    expect(en?.title).toBe("Coins and prices");

    const dir = await mkdtemp(path.join(os.tmpdir(), "help-fallback-"));
    try {
      await mkdir(path.join(dir, "bn"));
      await writeFile(path.join(dir, "only-english.md"), "# Only English\n## S\nText.\n");
      await writeFile(path.join(dir, "both.md"), "# Both\n## S\nText.\n");
      await writeFile(path.join(dir, "bn", "both.md"), "# দুটোই\n## ক\nলেখা।\n");
      expect(await loadArticle("only-english", "bn", dir)).toMatchObject({ lang: "en", title: "Only English" });
      expect(await loadArticle("both", "bn", dir)).toMatchObject({ lang: "bn", title: "দুটোই" });
      expect(await loadArticle("both", "en", dir)).toMatchObject({ lang: "en", title: "Both" });
      expect(await loadArticle("missing", "bn", dir)).toBeNull();
      expect(await loadArticle("../etc/passwd", "bn", dir)).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("shows digits as Bangla digits without touching the stored text", () => {
    expect(banglaDigits("200 কয়েন, $10")).toBe("২০০ কয়েন, $১০");
  });
});
