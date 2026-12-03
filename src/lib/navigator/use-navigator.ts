"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef } from "react";
import { modalStore } from "./modal-store";
import { FILTER_EVENT } from "./use-filters";
import { runPlan, type Executors, type RunOptions } from "./run-plan";
import type { ModalId, NavAction } from "./registry";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits until `check` returns something, polling; throws after the timeout so a plan stops instead of hanging. */
async function waitFor<T>(check: () => T | null | undefined | false, what: string, timeoutMs: number): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = check();
    if (v) return v;
    if (Date.now() > end) throw new Error(`${what} did not appear`);
    await sleep(100);
  }
}

/** Runs validated navigator steps in the browser: the router for pages, the DOM for sections and fields, the modal store for dialogs. */
export function useNavigator() {
  const router = useRouter();
  const abort = useRef<AbortController | null>(null);

  const exec: Executors = {
    async navigate(route) {
      if (window.location.pathname !== route) router.push(route);
      await waitFor(() => window.location.pathname === route, "the page", 8000);
      await sleep(300); // let the page mount and register its listeners
    },
    async scrollToSection(sectionId) {
      const el = await waitFor(() => document.getElementById(sectionId), "the section", 5000);
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    openModal: (id) => modalStore.open(id as ModalId),
    closeModal: () => modalStore.close(),
    async focusField(field) {
      const el = await waitFor(() => document.getElementById(`nav-field-${field}`), "the field", 5000);
      (el as HTMLElement).focus();
    },
    setFilter(name, value) {
      window.dispatchEvent(new CustomEvent(FILTER_EVENT, { detail: { name, value } }));
    },
  };

  const run = useCallback(
    (actions: NavAction[], opts: Pick<RunOptions, "onStep"> = {}) => {
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      return runPlan(actions, exec, { signal: ctl.signal, onStep: opts.onStep });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router],
  );
  const cancel = useCallback(() => abort.current?.abort(), []);
  return { run, cancel };
}
