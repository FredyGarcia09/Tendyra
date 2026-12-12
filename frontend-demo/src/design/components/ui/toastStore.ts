export type ToastTone = "info" | "success" | "error";

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

let items: ToastItem[] = [];
let sequence = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getToasts(): ToastItem[] {
  return items;
}

export function dismissToast(id: number): void {
  items = items.filter((item) => item.id !== id);
  emit();
}

function push(message: string, tone: ToastTone, ms: number): void {
  const id = ++sequence;
  items = [...items, { id, message, tone }].slice(-4);
  emit();
  window.setTimeout(() => dismissToast(id), ms);
}

export const toast = {
  info: (message: string) => push(message, "info", 3800),
  success: (message: string) => push(message, "success", 3800),
  error: (message: string) => push(message, "error", 6000),
};
