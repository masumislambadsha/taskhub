/**
 * Runs `load` at most once per `ms` in this process and shares the answer, for numbers on public pages: a visitor who
 * reloads must not load the database. A failed `load` is not kept, so the next caller tries again.
 */
export function oncePer<T>(ms: number, load: () => Promise<T>) {
  let cached: { at: number; value: Promise<T> } | null = null;
  return {
    get(now = Date.now()): Promise<T> {
      if (!cached || now - cached.at >= ms) {
        const value = load();
        cached = { at: now, value };
        value.catch(() => {
          if (cached?.value === value) cached = null;
        });
      }
      return cached.value;
    },
    /** For tests. */
    reset() {
      cached = null;
    },
  };
}
