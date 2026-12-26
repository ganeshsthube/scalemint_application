type ToastKind = 'success' | 'error';

export interface AppToast {
  id: number;
  kind: ToastKind;
  message: string;
}

let nextId = 1;
let toasts: AppToast[] = [];
const listeners = new Set<() => void>();
const timers = new Map<number, number>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function showToast(kind: ToastKind, message: string) {
  const toast = { id: nextId++, kind, message };
  toasts = [...toasts.slice(-3), toast];
  emit();
  timers.set(toast.id, window.setTimeout(() => dismissToast(toast.id), 6000));
}

export function dismissToast(id: number) {
  const timer = timers.get(id);
  if (timer) window.clearTimeout(timer);
  timers.delete(id);
  toasts = toasts.filter((toast) => toast.id !== id);
  emit();
}

export function subscribeToasts(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getToasts() {
  return toasts;
}

export interface MutationFeedbackMeta {
  silent?: boolean;
  successMessage?: string | ((data: unknown) => string);
  errorMessage?: string;
}

export function mutationErrorMessage(error: unknown) {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { error?: unknown; message?: unknown } } }).response;
    const message = response?.data?.error ?? response?.data?.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return 'Something went wrong. Please try again.';
}
