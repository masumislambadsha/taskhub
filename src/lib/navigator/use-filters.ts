"use client";

import { useEffect } from "react";

export const FILTER_EVENT = "navigator:filter";

/** A page with list filters lists its setters here; the navigator sets them by name, never by touching the page's state directly. */
export function useNavigatorFilters(setters: Record<string, (value: string) => void>) {
  useEffect(() => {
    const onFilter = (e: Event) => {
      const { name, value } = (e as CustomEvent<{ name: string; value: string }>).detail;
      setters[name]?.(value);
    };
    window.addEventListener(FILTER_EVENT, onFilter);
    return () => window.removeEventListener(FILTER_EVENT, onFilter);
    // The setters are stable state setters; listening once per page is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
