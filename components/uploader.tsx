'use client';
import { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { browserDb } from '@/lib/supabase/client';
type Item = { path: string; name: string; type: string; preview?: string };

/** Re-encodes photos in the browser. This shrinks them and removes embedded location data. */
async function clean(file: File, pixels = 2000): Promise<{ blob: Blob; type: string; ext: string }> {
  if (file.type === 'application/pdf') return { blob: file, type: file.type, ext: 'pdf' };
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('We could not read that image. Please use a JPG or PNG.'); });
  const k = Math.min(1, pixels / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return { blob: await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('We could not process that image.'))), 'image/jpeg', 0.88)), type: 'image/jpeg', ext: 'jpg' };
}
export function Uploader({ bucket, folder, name, label = 'Add photos', max = 1, pdf, meta, initial = [], raw, pixels, onDone }: { bucket: string; folder: string; name: string; label?: string; max?: number; pdf?: boolean; meta?: boolean; initial?: Item[]; raw?: boolean; pixels?: number; /** For editors that keep the pictures themselves. */ onDone?: (item: Item) => void }) {
  const [items, setItems] = useState<Item[]>(initial), [busy, setBusy] = useState(false), [error, setError] = useState(''), input = useRef<HTMLInputElement>(null);
  async function add(list: FileList | null) {
    if (!list?.length) return; setBusy(true); setError('');
    const next = max === 1 ? [] : [...items];
    try {
      for (const file of Array.from(list)) {
        if (next.length >= max) { setError(`You can add up to ${max}.`); break; }
        const keep = raw && file.type !== 'application/pdf'; const f = keep ? { blob: file as Blob, type: file.type, ext: file.name.split('.').pop()!.toLowerCase() } : await clean(file, pixels);
        if (f.blob.size > (bucket === 'documents' ? 50 : 10) * 1048576) throw new Error('That file is too large.');
        const path = `${folder}/${crypto.randomUUID()}.${f.ext}`;
        const { error: e } = await browserDb().storage.from(bucket).upload(path, f.blob, { contentType: f.type }); if (e) throw new Error(/row-level|Unauthorized/i.test(e.message) ? 'You do not have permission to upload here.' : 'That upload did not go through. Please try again.');
        next.push({ path, name: file.name, type: f.type, preview: f.type === 'application/pdf' ? undefined : URL.createObjectURL(f.blob) });
      }
      if (onDone) next.forEach(onDone); else setItems(next);
    } catch (e) { setError((e as Error).message); setItems(next.length ? next : items); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  return <div className="grid gap-2">
    {items.map((i) => <input key={i.path} type="hidden" name={name} value={meta ? JSON.stringify({ path: i.path, name: i.name, type: i.type }) : i.path} />)}
    {items.length > 0 && <ul className="flex flex-wrap gap-2">{items.map((i) => <li key={i.path} className="relative">{i.preview ? <img src={i.preview} alt={i.name} className="h-24 w-24 rounded-lg border border-line object-cover" /> : <span className="grid h-24 w-32 place-items-center rounded-lg border border-line bg-linen p-2 text-center text-[.9rem] break-all">{i.name.slice(0, 40)}</span>}<button type="button" onClick={() => setItems(items.filter((x) => x !== i))} aria-label={`Remove ${i.name}`} className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full border border-line bg-paper"><X size={15} /></button></li>)}</ul>}
    <label className={`btn btn-quiet w-fit focus-within:border-plum ${busy ? 'opacity-60' : ''}`}><ImagePlus size={19} aria-hidden />{busy ? 'Uploading' : label}<input ref={input} type="file" className="sr-only" multiple={max > 1} disabled={busy} accept={pdf ? (bucket === 'documents' ? 'application/pdf' : 'image/*,application/pdf') : 'image/*'} onChange={(e) => add(e.target.files)} /></label>
    {error && <p role="alert" className="text-[#9b2c2c]">{error}</p>}</div>;
}
