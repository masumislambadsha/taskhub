import type { NavAction } from "./registry";

/** What the browser does for each action. Kept apart from React so the order and cancelling can be tested. */
export interface Executors {
  navigate(route: string): Promise<void> | void;
  scrollToSection(sectionId: string): Promise<void> | void;
  openModal(modalId: string): Promise<void> | void;
  closeModal(): Promise<void> | void;
  focusField(field: string): Promise<void> | void;
  setFilter(name: string, value: string): Promise<void> | void;
}

export interface RunOptions {
  signal?: AbortSignal;
  /** Called before each step, for the "Doing: ..." toast. */
  onStep?(action: NavAction, index: number, total: number): void;
}

export type RunResult = { completed: number; cancelled: boolean; error?: string };

export const describeAction = (a: NavAction): string => {
  switch (a.type) {
    case "navigate": return `Going to ${a.route}`;
    case "scroll_to_section": return `Scrolling to ${a.sectionId}`;
    case "open_modal": return "Opening a dialog";
    case "close_modal": return "Closing the dialog";
    case "focus_field": return `Focusing ${a.field}`;
    case "set_filter": return `Setting ${a.name}`;
  }
};

/** Runs the steps in order, one at a time, stopping if the user cancels. A step that fails stops the rest. */
export async function runPlan(actions: NavAction[], exec: Executors, opts: RunOptions = {}): Promise<RunResult> {
  let completed = 0;
  for (const [i, a] of actions.entries()) {
    if (opts.signal?.aborted) return { completed, cancelled: true };
    opts.onStep?.(a, i, actions.length);
    if (opts.signal?.aborted) return { completed, cancelled: true };
    try {
      switch (a.type) {
        case "navigate": await exec.navigate(a.route); break;
        case "scroll_to_section": await exec.scrollToSection(a.sectionId); break;
        case "open_modal": await exec.openModal(a.modalId); break;
        case "close_modal": await exec.closeModal(); break;
        case "focus_field": await exec.focusField(a.field); break;
        case "set_filter": await exec.setFilter(a.name, a.value); break;
      }
    } catch (err) {
      return { completed, cancelled: false, error: err instanceof Error ? err.message : String(err) };
    }
    completed++;
  }
  return { completed, cancelled: Boolean(opts.signal?.aborted) && completed < actions.length };
}
