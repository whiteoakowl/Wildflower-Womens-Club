'use client';
import { useEffect, useRef } from 'react';
/** A date field that starts on the member's own today, not the server's. */
export function Today({ name, value }: { name: string; value?: string }) {
  const ref = useRef<HTMLInputElement>(null), local = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  useEffect(() => { const el = ref.current!; el.max = local(); if (!value && !el.value) el.value = local(); }, [value]);
  return <input ref={ref} type="date" name={name} className="input" defaultValue={value ?? ''} required />;
}
