import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/lib/auth';
import { SITE_URL, SUPABASE_URL } from '@/lib/env';
import { loadBook } from '@/lib/book';
import { slugify } from '@/lib/format';
import { signMany } from '@/lib/storage';
import { serviceDb } from '@/lib/supabase/admin';
import { db } from '@/lib/supabase/server';
import { blankCertificatePdf, bookPdf, categoryPdf, certificatePdf, challengePdf, guidePdf, patchPdf, journalPdf, recordPdf, sheetPdf } from '@/lib/pdf/documents';
import { SETS, setTitle, type SetName } from '@/lib/booklets';
import { withSheets } from '@/lib/sheets';
import { loadPassport, photoLinks, PRIORITY } from '@/lib/passport';
import { passportPdf, type Part, type Size } from '@/lib/pdf/passport';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic'; export const maxDuration = 26;

/** Reads artwork bundled with the site, uploaded artwork, or a signed link this app made. Never an outside address. */
async function load(src: string): Promise<Uint8Array | null> {
  if (/^\/(patches|art|stamps)\/[\w/-]+\.(jpg|png)$/.test(src)) { const local = await readFile(path.join(process.cwd(), 'public', src)).catch(() => null); if (local) return local; const r = await fetch(SITE_URL + src, { signal: AbortSignal.timeout(6000) }).catch(() => null); if (r?.ok && r.headers.get('content-type')?.startsWith('image/')) return new Uint8Array(await r.arrayBuffer()); return readFile(path.join(process.cwd(), 'public', src.replace('/print/', '/small/'))).catch(() => null); }
  if (src.startsWith('guide-images:')) { const { data } = await serviceDb().storage.from('guide-images').download(src.slice(13)); return data ? new Uint8Array(await data.arrayBuffer()) : null; }
  if (src.startsWith('https://') || src.startsWith('http://')) { if (!src.startsWith(SUPABASE_URL + '/storage/v1/object/')) return null; const r = await fetch(src); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; }
  if (src.startsWith('/')) return null; const { data } = await serviceDb().storage.from('badge-artwork').download(src); return data ? new Uint8Array(await data.arrayBuffer()) : null;
}
const no = (status: number, m: string) => new NextResponse(m, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
const send = (b: Uint8Array, name: string) => new NextResponse(Buffer.from(b), { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${slugify(name) || 'wilderwyn'}.pdf"`, 'cache-control': 'private, no-store' } });

export async function GET(req: NextRequest, { params }: { params: Promise<{ doc: string[] }> }) {
  const [kind, id] = (await params).doc, q = req.nextUrl.searchParams, v = await getViewer(); if (!v) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`, SITE_URL));
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return no(404, 'Not found'); const s = await db(), me = v.profile.certificate_name || v.profile.display_name, size = (['half', 'fold'].includes(q.get('size') ?? '') ? q.get('size') : 'letter') as 'letter' | 'half' | 'fold';
  if (kind === 'guide' && id) {
    const { data: b } = await s.from('badges').select('id, name, slug, description, art_path, print_art_path, category:categories!badges_category_id_fkey(name), guide:badge_guides(*)').eq('id', id).maybeSingle(), g: any = Array.isArray(b?.guide) ? b.guide[0] : b?.guide; if (!b || !g) return no(404, 'Not found');
    const asked = q.get('set') ?? (q.get('only') === 'worksheet' ? 'worksheets' : 'guide'), set: SetName = SETS.includes(asked as SetName) ? (asked as SetName) : 'worksheets', one = /^[0-9a-f-]{36}$/i.test(q.get('page') ?? ''); // the older booklets are part of the worksheets now
    if (set === 'certificate') { const { data: e } = await s.from('earned_badges').select('certificates(id)').eq('badge_id', b.id).eq('user_id', v.id).maybeSingle(), c: any = e?.certificates, mine = Array.isArray(c) ? c[0] : c; if (mine) return NextResponse.redirect(new URL(`/api/pdf/certificate/${mine.id}`, SITE_URL)); }
    if (!v.isAdmin && g.access_level !== 'free' && !v.can('guide_downloads')) return no(403, 'Printable guides are part of a paid membership.');
    if (!one && set !== 'certificate') { const { data: own } = await s.from('badge_resources').select('file_path').eq('badge_id', b.id).eq('replaces', set).eq('is_current', true).maybeSingle(), url = own?.file_path && (await signMany('documents', [own.file_path], 60))[own.file_path]; if (url) return NextResponse.redirect(url); } // the club uploaded its own version
    let p = s.from('badge_guide_pages').select('*').eq('guide_id', g.id).order('position'); if (one) p = p.eq('id', q.get('page')!); const { data: raw } = await p, pages = withSheets(b.slug, raw ?? []); if (!pages.length) return no(403, 'This guide is not available to you.');
    if (set === 'certificate' && !one) { const { data: t } = await s.from('certificate_templates').select('*').eq('kind', 'badge').maybeSingle(); return send(await blankCertificatePdf(load, b, pages.find((x) => x.kind === 'certificate')?.body, t), `${b.slug} certificate`); }
    const bytes = await guidePdf(load, b, g, pages, { ink: q.has('ink'), booklet: q.has('booklet'), size, set: one ? 'guide' : set, single: one }); return send(bytes, `${b.slug} ${one ? pages[0].title : set === 'guide' ? 'guide' : setTitle[set]}`);
  }
  if (kind === 'category' && id) {
    const [{ data: c }, { data: bs }, { data: e }] = await Promise.all([s.from('categories').select('*').eq('id', id).maybeSingle(), s.from('badges').select('id, name, description, art_path').eq('category_id', id).eq('status', 'published').order('position').order('name').limit(200), s.from('earned_badges').select('badge_id').eq('user_id', v.id)]); if (!c || !bs?.length) return no(404, 'Not found');
    return send(await categoryPdf(load, c, bs, new Set((e ?? []).map((x) => x.badge_id)), { ink: q.has('ink'), size }), `${c.slug} introduction`);
  }
  if (kind === 'patch' && id) { if (!v.isAdmin) return no(404, 'Not found'); const { data: b } = await s.from('badges').select('name, slug, art_path, print_art_path, category:categories!badges_category_id_fkey(name), assets:digital_patch_assets(*)').eq('id', id).maybeSingle(); if (!b) return no(404, 'Not found'); return send(await patchPdf(load, b, b.assets?.find((a: any) => a.is_current) ?? b.assets?.[0]), `${b.slug} patch specifications`); }
  if (kind === 'certificate' && id) { const { data: c } = await s.from('certificates').select('*').eq('id', id).maybeSingle(); if (!c) return no(404, 'Not found'); const { data: t } = await s.from('certificate_templates').select('*').eq('kind', c.kind).maybeSingle(); return send(await certificatePdf(load, c, t), `${c.title} certificate`); }
  if (kind === 'book') { const bk = await loadBook(v.id), only = q.get('only'); const [{ data: c }, { data: t }] = bk.options.certificates && !only ? await Promise.all([s.from('certificates').select('*').eq('user_id', v.id).order('issued_at'), s.from('certificate_templates').select('*')]) : [{ data: [] }, { data: [] }]; return send(await bookPdf(load, bk, c ?? [], t ?? [], only), 'my badge book'); }
  if (kind === 'journal') { const j = q.get('j'); let e = s.from('journal_entries').select('*, badge:badges(name)').eq('user_id', v.id).order('entry_date').limit(300); if (/^[0-9a-f-]{36}$/i.test(j ?? '')) e = e.eq('journal_id', j!); const [{ data: rows }, title] = await Promise.all([e, j ? s.from('journals').select('title').eq('id', j).maybeSingle() : null]), urls = await signMany('member-uploads', (rows ?? []).flatMap((r) => r.photo_paths)); return send(await journalPdf(load, me, title?.data?.title ?? 'My Wildflower Journal', (rows ?? []).map((r) => ({ ...r, photos: r.photo_paths.map((p: string) => urls[p]).filter(Boolean) }))), 'journal'); }
  if (kind === 'record') { const [{ data: b }, { data: a }, { data: c }] = await Promise.all([s.from('earned_badges').select('*').eq('user_id', v.id).order('earned_at'), s.from('earned_awards').select('*').eq('user_id', v.id).eq('status', 'issued').order('earned_at'), s.from('certificates').select('earned_badge_id, earned_award_id, certificate_number').eq('user_id', v.id)]); return send(await recordPdf(load, me, v.profile.created_at, (b ?? []).map((x) => ({ ...x, number: c?.find((y) => y.earned_badge_id === x.id)?.certificate_number })), (a ?? []).map((x) => ({ ...x, number: c?.find((y) => y.earned_award_id === x.id)?.certificate_number }))), 'achievement record'); }
  if (kind === 'sheet') { const [{ data: cats }, { data: bs }, { data: e }] = await Promise.all([s.from('categories').select('id, name').order('position'), s.from('badges').select('id, name, category_id, art_path, print_art_path').eq('status', 'published').order('name'), s.from('earned_badges').select('badge_id').eq('user_id', v.id)]); return send(await sheetPdf(load, me, (cats ?? []).map((c) => ({ name: c.name, badges: (bs ?? []).filter((b) => b.category_id === c.id) })), new Set((e ?? []).map((x) => x.badge_id))), 'collection sheet'); }
  if (kind === 'challenge' && id) { const { data: c } = await s.from('seasonal_challenges').select('*, tasks:challenge_tasks(*, badge:badges(name))').eq('id', id).maybeSingle(); if (!c) return no(404, 'Not found'); c.tasks.sort((a: any, b: any) => a.position - b.position); return send(await challengePdf(load, c), `${c.name} booklet`); }
  if (kind === 'passport') {
    const part = (q.get('part') ?? 'full') as Part, size = (['half', 'fold'].includes(q.get('size') ?? '') ? q.get('size') : 'letter') as Size, p = await loadPassport(v.id); if (!p.ready) return no(404, 'The Adventure Passport is not open yet.');
    const category = p.categories.find((c) => c.id === id), memory = p.completions.find((c) => c.id === id), experience = id ? p.experience.get(id) ?? (v.isAdmin && part === 'experience' ? (await s.from('adventure_experiences').select('*').eq('id', id).maybeSingle()).data : null) : null;
    if (!['full', 'category', 'experience', 'stamps', 'journal', 'memory', 'wishlist', 'summary'].includes(part) || (part === 'category' && !category) || (part === 'memory' && !memory) || (part === 'experience' && !experience)) return no(404, 'Not found');
    const photos = part === 'memory' ? [memory!] : part === 'category' ? p.completions.filter((c) => p.experience.get(c.experience_id)!.category_id === id) : ['full', 'journal'].includes(part) ? p.completions : [];
    return send(await passportPdf(load, p, part, { size, ink: q.has('ink'), name: v.profile.display_name, category, memory, experience: experience ?? undefined, urls: await photoLinks(photos), priority: PRIORITY }), `adventure passport ${part === 'full' ? '' : category?.slug ?? experience?.slug ?? part}`);
  }
  return no(404, 'Not found');
}
