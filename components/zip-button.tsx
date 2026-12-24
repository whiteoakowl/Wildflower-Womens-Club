'use client';
import { useRef, useState } from 'react';
import { FolderDown } from 'lucide-react';
import { zip } from '@/lib/zip';
export type PackFile = { url: string; name: string };
/** Gathers several downloads into one ZIP file on the member's own device. */
export function ZipButton({ files, name, children, className = 'btn btn-quiet btn-sm' }: { files: PackFile[]; name: string; children: string; className?: string }) {
  const [at, setAt] = useState(0), [busy, setBusy] = useState(false), [note, setNote] = useState(''), stop = useRef(false);
  async function run() {
    setBusy(true); setNote(''); setAt(0); stop.current = false; const got: { name: string; data: Uint8Array }[] = [], missed: string[] = [];
    for (const [i, f] of files.entries()) { if (stop.current) break; setAt(i + 1); try { const r = await fetch(f.url); if (!r.ok || r.redirected && r.headers.get('content-type')?.includes('text/html')) throw 0; got.push({ name: f.name, data: new Uint8Array(await r.arrayBuffer()) }); } catch { missed.push(f.name); } }
    if (!stop.current) {
      if (got.length) { const a = document.createElement('a'); a.href = URL.createObjectURL(zip(got)); a.download = `${name}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); }
      setNote(!got.length ? 'We could not make that pack. Please check your connection and try again.' : missed.length ? `Saved, but ${missed.length} of ${files.length} did not load: ${missed.slice(0, 3).join(', ')}. Try again to get everything.` : 'Saved to your downloads.');
    } setBusy(false);
  }
  return <span className="inline-flex flex-wrap items-center gap-2"><button type="button" onClick={run} disabled={busy} className={className}><FolderDown size={17} aria-hidden />{busy ? `Gathering ${at} of ${files.length}` : children}</button>{busy && <button type="button" className="link" onClick={() => { stop.current = true; }}>Stop</button>}<span role="status" className="text-soft">{note}</span></span>;
}
