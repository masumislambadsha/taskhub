// Categories are stored in English (they are filter values); only their display is translated.
const CATEGORIES: Record<string, string> = {
  "Social Media": "social",
  "Video & Audio": "video",
  "Writing & Reviews": "writing",
  "App Testing": "app",
  Research: "research",
  "Data Entry": "data",
  Other: "other",
};

/** Message key of a category's translated name, or undefined for one we do not know (buyer-defined). */
export function categoryKey(name: string): string | undefined {
  return CATEGORIES[name];
}

/** The translated name of a category; one we do not know is shown as the buyer wrote it. `t` reads the `taskForm` messages. */
export function categoryName(t: (key: string) => string, name: string): string {
  const key = categoryKey(name);
  return key ? t(`categories.${key}`) : name;
}
