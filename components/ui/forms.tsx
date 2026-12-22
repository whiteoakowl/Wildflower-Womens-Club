'use client';
import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { ActionState } from '@/lib/action';
type Act = (prev: ActionState, form: FormData) => Promise<ActionState>;

export function Submit({ children, className = 'btn btn-primary', name, value, pendingText }: { children: ReactNode; className?: string; name?: string; value?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" name={name} value={value} disabled={pending} aria-busy={pending} className={className}>{pending && pendingText ? pendingText : children}</button>;
}
export function Notice({ state }: { state: ActionState }) {
  if (!state?.error && !state?.message) return null;
  return <p role={state.error ? 'alert' : 'status'} className={`rounded-[10px] border px-4 py-2.5 ${state.error ? 'border-[#e0b4ae] bg-[#fbe9e7] text-[#7d2222]' : 'border-[#bcd0a8] bg-sage text-forest-dark'}`}>{state.error ?? state.message}</p>;
}
/** A form bound to a server action, with inline errors and success messages. */
export function ActionForm({ action, children, className = 'grid gap-4', reset }: { action: Act; children: ReactNode; className?: string; reset?: boolean }) {
  const [state, run] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null), allow = useRef(false);
  useEffect(() => { if (state?.ok && reset) { allow.current = true; ref.current?.reset(); allow.current = false; } }, [state, reset]);
  // React clears a form after every submission. Refusing that keeps what was typed when the server reports an error.
  return <form ref={ref} action={run} onReset={(e) => { if (!allow.current) e.preventDefault(); }} className={className}>{children}<Notice state={state} /></form>;
}
/** One-button action, with an optional confirmation. */
export function ActionButton({ action, fields = {}, children, className = 'btn btn-quiet btn-sm', confirm, label }: { action: Act; fields?: Record<string, string>; children: ReactNode; className?: string; confirm?: string; label?: string }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={className.includes("w-full") ? "block" : "inline-block"} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={pending} aria-label={label} className={className}>{children}</button>
      {(state?.error || state?.message) && <div className="mt-2 max-w-sm text-left"><Notice state={state} /></div>}
    </form>
  );
}
