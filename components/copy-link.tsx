'use client';
import { useState } from 'react';
export function CopyLink({ url }: { url: string }) {
  const [done, set] = useState(false);
  return <div className="mt-3 flex max-w-xl gap-2"><input className="input" readOnly value={url} aria-label="Link" onFocus={(e) => e.target.select()} /><button type="button" className="btn btn-forest flex-none" onClick={async () => { await navigator.clipboard.writeText(url); set(true); setTimeout(() => set(false), 2000); }}>{done ? 'Copied' : 'Copy link'}</button></div>;
}
