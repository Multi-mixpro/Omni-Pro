import { useState } from 'react';

/** useState yang diingat di perangkat (preferensi tampilan, bukan data bisnis). */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });

  const update = (next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Penyimpanan penuh/diblokir: preferensi berlaku untuk sesi ini saja.
    }
  };

  return [value, update] as const;
}
