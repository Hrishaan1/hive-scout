import { useEffect, useState } from 'react';

export type ToastTone = 'ok' | 'warn' | 'info';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

let nextId = 1;
let items: ToastItem[] = [];
const subs = new Set<() => void>();
function emit() {
  subs.forEach((fn) => fn());
}

export function toast(message: string, tone: ToastTone = 'ok') {
  const item: ToastItem = { id: nextId++, message, tone };
  items = [...items.slice(-2), item];
  emit();
  window.setTimeout(() => {
    items = items.filter((t) => t.id !== item.id);
    emit();
  }, 3200);
}

export function Toaster() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    subs.add(fn);
    return () => {
      subs.delete(fn);
    };
  }, []);
  if (items.length === 0) return null;
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}
