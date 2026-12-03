"use client";

import { useSyncExternalStore } from "react";
import type { ModalId } from "./registry";

/** Which informational dialog is open. Only ids in the registry can be opened by the navigator. */
let open: ModalId | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const modalStore = {
  open(id: ModalId) { open = id; emit(); },
  close() { open = null; emit(); },
  get: () => open,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

export const useOpenModal = () => useSyncExternalStore(modalStore.subscribe, modalStore.get, () => null);
