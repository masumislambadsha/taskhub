export interface Chunk {
  heading: string;
  text: string;
}

const WORDS_MAX = 450;
const OVERLAP = 40;

/** The article's title (its "# " line), or the slug when there is none. */
export function titleOf(markdown: string, fallback: string): string {
  return /^#\s+(.+)$/m.exec(markdown)?.[1].trim() ?? fallback;
}

/**
 * Splits an article by its "## " headings. A section longer than about 450 words is
 * cut into pieces of that size with 40 words of overlap, so an answer that sits at a
 * boundary is still whole in one chunk. Text before the first heading becomes an
 * "Overview" chunk (`overview` renames it, for an article in another language). Works on any language: it only
 * looks at the "#" lines and splits the words on spaces.
 */
export function chunkArticle(markdown: string, overview = "Overview"): Chunk[] {
  const body = markdown.replace(/^#\s+.+$/m, "").trim();
  const sections: Chunk[] = [];
  let heading = overview;
  let buf: string[] = [];
  const flush = () => {
    const text = buf.join("\n").trim();
    if (text) sections.push({ heading, text });
    buf = [];
  };
  for (const line of body.split("\n")) {
    const h = /^##\s+(.+)$/.exec(line);
    if (h) {
      flush();
      heading = h[1].trim();
    } else buf.push(line);
  }
  flush();

  return sections.flatMap((s) => {
    const words = s.text.split(/\s+/);
    if (words.length <= WORDS_MAX) return [s];
    const out: Chunk[] = [];
    for (let i = 0; i < words.length; i += WORDS_MAX - OVERLAP) {
      out.push({ heading: s.heading, text: words.slice(i, i + WORDS_MAX).join(" ") });
      if (i + WORDS_MAX >= words.length) break;
    }
    return out;
  });
}
