"use client";

import { useEffect } from "react";

type SetFilter = (value: string) => void;

/** The filters of the list that is on the screen now. */
const filters = new Map<string, SetFilter>();

/**
 * The setter of a filter on the page that is open. Undefined until the page is there: the address changes first, while
 * the loading screen is still up, and a filter set at that moment would be lost.
 */
export const openFilter = (name: string): SetFilter | undefined => filters.get(name);

/** A page with list filters lists its setters here; the navigator sets them by name, never by touching the page's state directly. */
export function useNavigatorFilters(setters: Record<string, SetFilter>) {
  useEffect(() => {
    const own = Object.entries(setters);
    for (const [name, set] of own) filters.set(name, set);
    return () => {
      for (const [name, set] of own) if (filters.get(name) === set) filters.delete(name);
    };
    // The setters are stable state setters; listing them once per page is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
