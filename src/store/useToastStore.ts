import { create } from "zustand";

export type ToastKind = "info" | "success" | "warn" | "error";

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  detail?: string;
}

interface ToastState {
  toasts: Toast[];
  push: (kind: ToastKind, message: string, detail?: string) => number;
  dismiss: (id: number) => void;
}

export const NOTICE_MS = 4200;
export const ERROR_MS = 15_000;

let nextId = 1;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (kind, message, detail) => {
    const id = nextId++;
    set((s) => ({
      toasts: [
        ...s.toasts.filter((t) => t.kind !== kind || t.message !== message),
        { id, kind, message, detail },
      ],
    }));

    setTimeout(
      () => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      kind === "error" ? ERROR_MS : NOTICE_MS,
    );
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  info: (m: string, d?: string) => useToastStore.getState().push("info", m, d),
  success: (m: string, d?: string) => useToastStore.getState().push("success", m, d),
  warn: (m: string, d?: string) => useToastStore.getState().push("warn", m, d),
  error: (m: string, d?: string) => useToastStore.getState().push("error", m, d),
};
