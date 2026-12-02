import { readFile } from "node:fs/promises";
import path from "node:path";
import { HELP_DIR } from "./ingest";

export interface ArticleBlock {
  kind: "h2" | "p" | "li";
  text: string;
  id?: string;
}

/** The anchor used by citation links: the heading in lower case with dashes. Must match answer.ts. */
export function anchorOf(heading: string): string {
  return heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/** A tiny markdown reader for our own articles: a title, "## " headings, paragraphs and list items. */
export async function loadArticle(slug: string): Promise<{ title: string; blocks: ArticleBlock[] } | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  let md: string;
  try {
    md = await readFile(path.join(HELP_DIR, `${slug}.md`), "utf8");
  } catch {
    return null;
  }
  const title = /^#\s+(.+)$/m.exec(md)?.[1].trim() ?? slug;
  const blocks: ArticleBlock[] = [];
  for (const line of md.split("\n")) {
    const t = line.trim();
    if (!t || /^#\s/.test(t)) continue;
    const h = /^##\s+(.+)$/.exec(t);
    if (h) blocks.push({ kind: "h2", text: h[1], id: anchorOf(h[1]) });
    else if (/^(-|\d+\.)\s+/.test(t)) blocks.push({ kind: "li", text: t.replace(/^(-|\d+\.)\s+/, "") });
    else blocks.push({ kind: "p", text: t });
  }
  return { title, blocks };
}
