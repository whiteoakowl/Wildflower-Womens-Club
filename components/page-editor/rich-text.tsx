'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Run } from '@/lib/page-doc';
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const html = (runs: Run[]) => { let h = runs.map((r) => { let x = esc(r.t).replace(/\n/g, '<br>'); if (r.b) x = `<b>${x}</b>`; if (r.i) x = `<i>${x}</i>`; if (r.u) x = `<u>${x}</u>`; return r.a ? `<a href="${esc(r.a)}">${x}</a>` : x; }).join(''); if (h.endsWith('<br>')) h += '<br>'; return h; };
/** Reads what was typed back into plain runs of text. Anything a paste or a keyboard adds beyond these four styles is left behind. */
function read(root: HTMLElement): Run[] {
  const out: Run[] = [], put = (t: string, s: Omit<Run, 't'>) => { const l = out[out.length - 1]; if (l && !l.b === !s.b && !l.i === !s.i && !l.u === !s.u && l.a === s.a) l.t += t; else out.push({ t, ...(s.b ? { b: true } : {}), ...(s.i ? { i: true } : {}), ...(s.u ? { u: true } : {}), ...(s.a ? { a: s.a } : {}) }); };
  const walk = (n: Node, s: Omit<Run, 't'>) => { for (const c of Array.from(n.childNodes)) {
    if (c.nodeType === 3) { if (c.nodeValue) put(c.nodeValue.replace(/\u00a0/g, ' '), s); continue; } if (!(c instanceof HTMLElement)) continue; const tag = c.tagName, w = c.style.fontWeight;
    if (tag === 'BR') { put('\n', s); continue; } if ((tag === 'DIV' || tag === 'P') && out.length && !out[out.length - 1].t.endsWith('\n')) put('\n', s);
    walk(c, { b: s.b || tag === 'B' || tag === 'STRONG' || Number(w) >= 600 || w === 'bold', i: s.i || tag === 'I' || tag === 'EM' || c.style.fontStyle === 'italic', u: s.u || tag === 'U', a: tag === 'A' ? c.getAttribute('href') ?? undefined : s.a }); } };
  walk(root, {}); const l = out[out.length - 1]; if (l?.t.endsWith('\n')) { l.t = l.t.slice(0, -1); if (!l.t) out.pop(); } return out; // the browser keeps one extra line break at the end
}
export function RichText({ runs, onChange, onEnter, onEmptyBackspace, className = '', label, placeholder, focus, plain }: { runs: Run[]; onChange: (r: Run[]) => void; onEnter?: () => void; onEmptyBackspace?: () => void; className?: string; label: string; placeholder?: string; focus?: boolean; plain?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), last = useRef<Run[] | null>(null), on = useRef({ onChange, onEnter, onEmptyBackspace }); useEffect(() => { on.current = { onChange, onEnter, onEmptyBackspace }; });
  const same = (a: Run[], b: Run[]) => a === b || JSON.stringify(a) === JSON.stringify(b);
  useLayoutEffect(() => { if (!last.current || !same(last.current, runs)) { ref.current!.innerHTML = html(runs); last.current = runs; } }, [runs]);
  useEffect(() => { if (!focus) return; const el = ref.current!; el.focus(); const s = getSelection(); s?.selectAllChildren(el); s?.collapseToEnd(); }, [focus]);
  useEffect(() => {
    const el = ref.current!, emit = () => { const r = read(el); if (!r.length && el.innerHTML) el.innerHTML = ''; last.current = r; on.current.onChange(r); };
    const before = (e: InputEvent) => { if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') { if (on.current.onEnter) { e.preventDefault(); on.current.onEnter(); } else if (e.inputType === 'insertParagraph') { e.preventDefault(); if (!plain) document.execCommand('insertLineBreak'); } } else if (e.inputType === 'deleteContentBackward' && !el.textContent && on.current.onEmptyBackspace) { e.preventDefault(); on.current.onEmptyBackspace(); } else if (plain && e.inputType.startsWith('format')) e.preventDefault(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Backspace' && !el.textContent && on.current.onEmptyBackspace) { e.preventDefault(); on.current.onEmptyBackspace(); } };
    const paste = (e: ClipboardEvent) => { e.preventDefault(); const t = e.clipboardData?.getData('text/plain') ?? ''; document.execCommand('insertText', false, plain || on.current.onEnter ? t.replace(/\s*\n\s*/g, ' ') : t.replace(/\r/g, '')); }, drop = (e: DragEvent) => e.preventDefault();
    el.addEventListener('input', emit); el.addEventListener('beforeinput', before as any); el.addEventListener('keydown', key); el.addEventListener('paste', paste); el.addEventListener('drop', drop); return () => { el.removeEventListener('input', emit); el.removeEventListener('beforeinput', before as any); el.removeEventListener('keydown', key); el.removeEventListener('paste', paste); el.removeEventListener('drop', drop); };
  }, [plain]);
  return <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-multiline={!plain} aria-label={label} data-rich={plain ? 'plain' : 'full'} data-hint={placeholder} spellCheck className={`rich min-h-[1.5em] min-w-0 rounded-sm break-words outline-none ${className}`} />;
}
