'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { action, all, bool, must, need, opt, str, UserError, uuid } from '@/lib/action';
import { WRITE_ON, pagesFor } from '@/lib/booklets';
import { docOf, srcOf, TEMPLATES, toDoc } from '@/lib/page-doc';
import { readDoc } from '@/lib/page-doc-check';
import { withSheets } from '@/lib/sheets';
import { describe, runBackups } from '@/lib/backup';
import { requireAdmin, requireStaff } from '@/lib/auth';
import { resource } from '@/lib/admin/resources';
import { slugify, zonedToIso } from '@/lib/format';
import { pay, stripe } from '@/lib/stripe';
import { db } from '@/lib/supabase/server';
// Every action checks the role here, and the database checks it again through row level security or inside the function it calls.
const refresh = () => revalidatePath('/', 'layout');
const cents = (f: FormData, k: string) => { const v = str(f, k).replace(/[$,\s]/g, ''); if (!v) return null; if (!/^\d+(\.\d{1,2})?$/.test(v)) throw new UserError('Prices look like 12.50.'); return Math.round(parseFloat(v) * 100); };
const num = (f: FormData, k: string, l = 'That') => { const v = str(f, k); if (!v) return null; const n = Number(v); if (!Number.isFinite(n)) throw new UserError(`${l} needs to be a number.`); return n; };
const lines = (f: FormData, k: string) => str(f, k, 60000).split('\n').map((s) => s.trim()).filter(Boolean);

export const saveRecord = action(async (f) => {
  await requireAdmin(); const r = resource(str(f, 'resource')); if (!r) throw new UserError('Unknown record type.'); const s = await db(), id = str(f, 'id'), pk = r.pk ?? 'id', row: Record<string, any> = {};
  for (const x of r.fields) {
    if (x.fixed && id) continue; const k = x.name; let v: any;
    switch (x.type) {
      case 'number': v = num(f, k, x.label); break; case 'money': v = cents(f, k); break; case 'bool': v = bool(f, k); break; case 'lines': v = lines(f, k); break; case 'checks': case 'refs': case 'images': v = all(f, k); break;
      case 'links': v = lines(f, k).map((l) => { const [title, url] = l.split('|').map((y) => y.trim()); if (!url || !/^https?:\/\//.test(url)) throw new UserError(`${x.label}: write each line as Title | https://address`); return { title, url }; }); break;
      case 'datetime': v = str(f, k) ? zonedToIso(str(f, k), 'America/New_York') : null; break; default: v = opt(f, k, 60000);
    }
    if (x.required && (v === null || (Array.isArray(v) && !v.length))) throw new UserError(`${x.label} is required.`);
    if (v === null && ['position', 'quiz_pass_percent', 'description', 'mission', 'instructions', 'final_accomplishment'].includes(k)) { if (['position'].includes(k)) v = 0; else if (k === 'quiz_pass_percent') v = 80; else if (['badges', 'awards', 'seasonal_challenges', 'products'].includes(r.table)) v = ''; }
    if (v === null && ['intro', 'why', 'alternative', 'description'].includes(k) && ['adventure_experiences', 'adventure_categories'].includes(r.table)) v = '';
    row[k] = v;
  }
  if ('slug' in row) { row.slug = slugify(row.slug || row.name || row.title || [row.city, row.state_code].join(' ')); if (!row.slug) throw new UserError('Add a web address using letters or numbers.'); }
  if (r.table === 'badge_quiz_questions') { row.correct_index -= 1; if (row.correct_index < 0 || row.correct_index >= row.options.length) throw new UserError('The correct answer needs to match one of the lines.'); }
  if (r.where) Object.assign(row, r.where);
  if ('goal_count' in row && (!Number.isInteger(row.goal_count) || row.goal_count < 1)) throw new UserError('How many needs to be a whole number, 1 or more.');
  const stock = row.stock, track = row.track; if (r.table === 'product_variants') { delete row.stock; delete row.track; }
  if (r.table === 'membership_plans' && row.is_active && row.billing_interval !== 'free') { const cur = id ? (await s.from('membership_plans').select('stripe_price_id, billing_interval').eq('id', id).single()).data : null; if (cur?.billing_interval !== 'free' && !cur?.stripe_price_id) throw new UserError('Set a price for this plan before opening it.'); }
  if (r.table === 'products' && row.status === 'active') { const { count } = id ? await s.from('product_variants').select('id', { count: 'exact', head: true }).eq('product_id', id).eq('is_active', true).not('price_cents', 'is', null) : { count: 0 }; if (!count) throw new UserError('Add a variant with a price before making this product active. Save it as a draft first.'); }
  if (r.parent) row[r.parent.fk] = uuid(f, 'parent');
  let saved: any;
  if (id) { saved = (must(await s.from(r.table).update(row).eq(pk, id).match(r.where ?? {}).select(pk)) as any[])[0]; if (!saved) throw new UserError('That record could not be changed.'); } else { if (r.create === false) throw new UserError('These are fixed.'); saved = must(await s.from(r.table).insert(row).select(pk).single()); }
  if (r.table === 'product_variants') must(await s.from('inventory').update({ quantity: Math.max(0, Math.round(stock ?? 0)), track_quantity: track }).eq('variant_id', saved[pk]));
  refresh(); redirect(r.parent ? `/admin/${r.parent.slug}/${row[r.parent.fk]}?saved=1#${r.slug}` : `/admin/${r.slug}/${encodeURIComponent(saved[pk])}?saved=1`);
});
export const deleteRecord = action(async (f) => {
  await requireAdmin(); const r = resource(str(f, 'resource')); if (!r || r.remove === false) throw new UserError('This cannot be deleted.'); const gone = must(await (await db()).from(r.table).delete().eq(r.pk ?? 'id', str(f, 'id')).select(r.pk ?? 'id')) as any[]; if (!gone.length) throw new UserError('This cannot be deleted.');
  refresh(); redirect(r.parent ? `/admin/${r.parent.slug}/${uuid(f, 'parent')}#${r.slug}` : `/admin/${r.slug}`);
});
export const addBundleItem = action(async (f) => { await requireAdmin(); const product_id = uuid(f, 'product'), sku = need(f, 'sku', 'SKU'); const s = await db(), v = (await s.from('product_variants').select('id, product_id').eq('sku', sku).maybeSingle()).data; if (!v) throw new UserError('No variant has that SKU.'); if (v.product_id === product_id) throw new UserError('A bundle cannot contain itself.'); must(await s.from('bundle_items').upsert({ product_id, variant_id: v.id, quantity: Math.max(1, num(f, 'quantity') ?? 1) })); refresh(); return { ok: true, message: 'Added.' }; });
export const removeBundleItem = action(async (f) => { await requireAdmin(); must(await (await db()).from('bundle_items').delete().eq('product_id', uuid(f, 'product')).eq('variant_id', uuid(f, 'variant'))); refresh(); });
export const createPatches = action(async (f) => { await requireAdmin(); const p = cents(f, 'price'); if (!p) throw new UserError('Enter a price.'); const n = must(await (await db()).rpc('create_patch_products', { p_price_cents: p, p_quantity: num(f, 'quantity') ?? 0 })); refresh(); return { ok: true, message: `Created ${n} draft patch products. Review them, then make them active.` }; });
export const activatePatches = action(async () => { await requireAdmin(); const d = must(await (await db()).from('products').update({ status: 'active' }).eq('category', 'patches').eq('status', 'draft').not('badge_id', 'is', null).select('id')) as any[]; refresh(); return { ok: true, message: `${d.length} patches are now in the shop.` }; });

// Members, submissions, awards
export const reviewSubmission = action(async (f) => { await requireStaff(); must(await (await db()).rpc('review_submission', { p_submission: uuid(f, 'id'), p_decision: str(f, 'decision'), p_feedback: opt(f, 'feedback', 4000) })); refresh(); return { ok: true, message: 'Done. The member has been told.' }; });
export const setRole = action(async (f) => { await requireAdmin(); must(await (await db()).rpc('set_member_role', { p_user: uuid(f, 'user'), p_role: str(f, 'role'), p_grant: str(f, 'grant') === 'yes' })); refresh(); });
export const suspend = action(async (f) => { await requireStaff(); const days = num(f, 'days'); must(await (await db()).rpc('set_member_suspension', { p_user: uuid(f, 'user'), p_until: str(f, 'lift') ? null : new Date(Date.now() + (days ?? 7) * 864e5).toISOString(), p_reason: str(f, 'lift') ? null : need(f, 'reason', 'A reason', 1000) })); refresh(); return { ok: true, message: str(f, 'lift') ? 'Suspension lifted.' : 'Member suspended.' }; });
export const removeSpammer = action(async (f) => { await requireStaff(); const n = must(await (await db()).rpc('remove_spammer', { p_user: uuid(f, 'user') })) as number; refresh(); return { ok: true, message: `The account is shut out, and ${n} post${n === 1 ? ' is' : 's are'} hidden.` }; });
export const awardBadge = action(async (f) => { await requireAdmin(); must(await (await db()).rpc('admin_award_badge', { p_user: uuid(f, 'user'), p_badge: uuid(f, 'badge') })); refresh(); return { ok: true, message: 'Badge awarded.' }; });
export const decideAward = action(async (f) => { await requireAdmin(); must(await (await db()).rpc('admin_decide_award', { p_user: uuid(f, 'user'), p_award: uuid(f, 'award'), p_issue: str(f, 'issue') !== 'no', p_note: opt(f, 'note', 1000) })); refresh(); return { ok: true, message: str(f, 'issue') !== 'no' ? 'Award issued.' : 'Award declined.' }; });
export const recheckAwards = action(async (f) => { await requireAdmin(); must(await (await db()).rpc('admin_reevaluate_awards', { p_user: uuid(f, 'user') })); refresh(); return { ok: true, message: 'Award rules checked.' }; });
export const findByEmail = action(async (f) => { await requireAdmin(); const id = (await (await db()).rpc('admin_find_member', { p_email: need(f, 'email', 'Email') })).data; if (!id) throw new UserError('No member uses that address.'); redirect(`/admin/members/${id}`); });
export const reviewSuggestion = action(async (f) => { await requireAdmin(); must(await (await db()).rpc('review_suggestion', { p_kind: str(f, 'kind'), p_id: uuid(f, 'id'), p_decision: str(f, 'decision'), p_feedback: opt(f, 'feedback', 4000) })); refresh(); return { ok: true, message: 'Sent to the member.' }; });
export const convertSuggestion = action(async (f) => { await requireAdmin(); const id = must(await (await db()).rpc('convert_suggestion', { p_kind: str(f, 'kind'), p_id: uuid(f, 'id') })); refresh(); redirect(`/admin/badges/${id}?saved=1`); });

// Moderation, events
export const resolveReport = action(async (f) => { const v = await requireStaff(); const table = str(f, 'table') === 'event' ? 'event_reports' : 'forum_reports'; must(await (await db()).from(table).update({ status: str(f, 'status') === 'actioned' ? 'actioned' : 'dismissed', handled_by: v.id, handled_at: new Date().toISOString(), ...(table === 'forum_reports' ? { resolution: opt(f, 'resolution', 1000) } : {}) }).eq('id', uuid(f, 'id'))); refresh(); });
export const reviewEvent = action(async (f) => { await requireStaff(); must(await (await db()).rpc('review_event', { p_event: uuid(f, 'id'), p_approve: str(f, 'decision') === 'approve', p_note: opt(f, 'note', 1000) })); refresh(); return { ok: true, message: 'Done. The organizer has been told.' }; });
export const reviewOrganizer = action(async (f) => { await requireStaff(); must(await (await db()).rpc('review_organizer', { p_user: uuid(f, 'user'), p_status: str(f, 'decision'), p_note: opt(f, 'note', 1000) })); refresh(); return { ok: true, message: 'Done. The member has been told.' }; });

// Guides
const guidePages = async (s: any, guide: string) => { const g = must(await s.from('badge_guides').select('id, badge:badges(slug, name, description)').eq('id', guide).single()) as any, pages = must(await s.from('badge_guide_pages').select('*').eq('guide_id', guide).order('position').order('created_at')) as any[]; return { badge: g.badge, stored: pages, pages: withSheets(g.badge.slug, pages) as any[] }; };
const autoPage = (pages: any[], src: string) => [...pagesFor('guide', pages, { hidden: true }), ...pagesFor('worksheets', pages, { hidden: true })].find((p) => !p.id && p.src === src);
const reorder = async (s: any, guide: string, ids: string[]) => { const r = await s.rpc('reorder_guide_pages', { p_guide: guide, p_ids: ids }); if (r.error) must(r); };
/** Puts the guidebook in the given order. Automatic pages in the list get a row of their own first, since only a row can hold a place. */
async function orderGuide(s: any, guide: string, keys: string[]) {
  const { stored, pages } = await guidePages(s, guide), now = pagesFor('guide', pages, { hidden: true }), known = keys.filter((k, i) => keys.indexOf(k) === i && now.some((p) => (p.id ?? p.src) === k)), list = [...known, ...now.map((p) => p.id ?? p.src).filter((k) => !known.includes(k))], ids: string[] = [];
  for (const k of list) { const p = now.find((x) => (x.id ?? x.src) === k); ids.push(p.id ?? (must(await s.from('badge_guide_pages').insert({ guide_id: guide, position: stored.length + 1, kind: p.kind, title: p.title, body: '', items: [toDoc(p)] }).select('id').single()) as any).id); }
  await reorder(s, guide, [...ids, ...stored.map((p) => p.id).filter((x) => !ids.includes(x))]); return Object.fromEntries(list.map((k, i) => [k, ids[i]])) as Record<string, string>;
}
/** Saves a page from the page editor. `page` is a row's id, or the name of an automatic page that has not been edited before. */
export const savePage = action(async (f) => {
  await requireAdmin(); const s = await db(), guide = uuid(f, 'guide'), key = need(f, 'page', 'Page', 120), doc = readDoc(String(f.get('doc') ?? '')); if (!doc) throw new UserError('Something on this page is too long or not allowed, so it was not saved. Shorten the newest change and try again.');
  const { pages, stored } = await guidePages(s, guide), row = stored.find((p) => p.id === key || srcOf(p) === key), title = str(f, 'title', 200);
  if (row) { const was = docOf(row); must(await s.from('badge_guide_pages').update({ title, body: '', image_path: null, items: [{ ...doc, ...(was ? { src: was.src, orig: was.orig } : { orig: { title: row.title, body: row.body, items: row.items, image_path: row.image_path } }) }] }).eq('id', row.id).select('id').single()); refresh(); return { ok: true, message: 'Page saved.', data: { id: row.id } }; }
  const auto = autoPage(pages, key); if (!auto) throw new UserError('That page is not in this guide any more. Go back to the page list and open it again.'); let id: string;
  if (key.startsWith('sheet:')) id = (must(await s.from('badge_guide_pages').insert({ guide_id: guide, position: stored.length + 1, kind: auto.kind, title, body: '', items: [{ ...doc, src: key }] }).select('id').single()) as any).id;
  else { id = (await orderGuide(s, guide, pagesFor('guide', pages, { hidden: true }).map((p) => p.id ?? p.src)))[key]; must(await s.from('badge_guide_pages').update({ title, items: [{ ...doc, src: key }] }).eq('id', id).select('id').single()); }
  refresh(); return { ok: true, message: 'Page saved.', data: { id } };
});
/** Adds a page after the one that is open. */
export const addGuidePage = action(async (f) => {
  await requireAdmin(); const s = await db(), guide = uuid(f, 'guide'), t = TEMPLATES[str(f, 'template')] ?? TEMPLATES.blank, after = str(f, 'after', 120), { pages, stored } = await guidePages(s, guide);
  const p = must(await s.from('badge_guide_pages').insert({ guide_id: guide, kind: t.kind, position: stored.length + 1, title: str(f, 'title', 200) || t.title, items: [{ type: 'page', blocks: t.make() }] }).select('id').single());
  const keys = pagesFor('guide', pages, { hidden: true }).map((x) => x.id ?? x.src), i = keys.indexOf(after); if (!WRITE_ON.has(t.kind) && stored.length) { const end = pages.find((x) => x.kind === 'completion')?.id, at = i >= 0 ? i + 1 : end ? keys.indexOf(end) : keys.length; keys.splice(at, 0, p.id); await orderGuide(s, guide, keys); }
  refresh(); redirect(`/admin/guides/${guide}?p=${p.id}#editor`);
});
export const copyGuidePage = action(async (f) => {
  await requireAdmin(); const s = await db(), guide = uuid(f, 'guide'), key = str(f, 'page', 120), { badge, pages, stored } = await guidePages(s, guide), p = pages.find((x) => x.id === key) ?? autoPage(pages, key); if (!p) throw new UserError('That page could not be found.'); if (p.kind === 'certificate' || p.kind === 'cover') throw new UserError('A guidebook has one cover and one certificate.');
  const { src, orig, ...doc } = toDoc(p, badge), n = must(await s.from('badge_guide_pages').insert({ guide_id: guide, kind: p.kind === 'steps' ? 'education' : p.kind, position: stored.length + 1, title: `${p.title} (copy)`.slice(0, 200), items: [doc] }).select('id').single()); void src; void orig;
  if (!WRITE_ON.has(p.kind)) { const keys = pagesFor('guide', pages, { hidden: true }).map((x) => x.id ?? x.src); keys.splice(keys.indexOf(key) + 1, 0, n.id); await orderGuide(s, guide, keys); } refresh(); redirect(`/admin/guides/${guide}?p=${n.id}#editor`);
});
/** Hides an automatic page, and deletes any other. */
export const deleteGuidePage = action(async (f) => { await requireAdmin(); const s = await db(), guide = uuid(f, 'guide'); must(await s.from('badge_guide_pages').delete().eq('guide_id', guide).eq('id', uuid(f, 'page'))); refresh(); redirect(`/admin/guides/${guide}`); });
/** Puts a page back as it was before its first edit. An automatic page goes back to writing itself. */
export const resetGuidePage = action(async (f) => {
  await requireAdmin(); const s = await db(), guide = uuid(f, 'guide'), id = uuid(f, 'page'), row = must(await s.from('badge_guide_pages').select('*').eq('guide_id', guide).eq('id', id).single()) as any, d = docOf(row); if (!d?.orig && !d?.src) throw new UserError('This page was made in the editor, so there is no earlier version. The version history can bring back older pages.');
  if (d.src) must(await s.from('badge_guide_pages').delete().eq('id', id)); else must(await s.from('badge_guide_pages').update(d.orig!).eq('id', id).select('id').single()); refresh(); redirect(`/admin/guides/${guide}?p=${d.src ? encodeURIComponent(d.src) : id}&v=${Date.now()}#editor`);
});
export const orderGuidePages = action(async (f) => { await requireAdmin(); const s = await db(), guide = uuid(f, 'guide'), keys = str(f, 'order', 20000).split(',').filter(Boolean).slice(0, 300); if (str(f, 'part') === 'guide') await orderGuide(s, guide, keys); else { const { stored } = await guidePages(s, guide), move = keys.filter((k) => stored.some((p) => p.id === k)), slots = stored.map((p) => p.id), at = slots.map((x, i) => (move.includes(x) ? i : -1)).filter((i) => i >= 0); at.forEach((slot, i) => { slots[slot] = move[i]; }); await reorder(s, guide, slots); } refresh(); });
/** The certificate page keeps its plain form: its wording is printed inside the certificate's own design. */
export const saveCertificatePage = action(async (f) => { await requireAdmin(); must(await (await db()).from('badge_guide_pages').update({ title: str(f, 'title', 200), body: str(f, 'body', 2000) }).eq('id', uuid(f, 'page')).eq('kind', 'certificate').select('id').single()); refresh(); return { ok: true, message: 'Page saved.' }; });
export const saveGuide = action(async (f) => { await requireAdmin(); must(await (await db()).from('badge_guides').update({ title: need(f, 'title', 'Title', 200), access_level: str(f, 'access_level') === 'free' ? 'free' : 'member' }).eq('id', uuid(f, 'guide')).select('id').single()); refresh(); return { ok: true, message: 'Saved.' }; });
export const publishGuide = action(async (f) => { await requireAdmin(); const on = str(f, 'publish') === 'yes', v = must(await (await db()).rpc('publish_guide', { p_guide: uuid(f, 'guide'), p_publish: on, p_note: opt(f, 'note', 300) })); refresh(); return { ok: true, message: on ? `Version ${v} is live.` : 'The guide is hidden from members.' }; });
export const restoreGuide = action(async (f) => { await requireAdmin(); const r = await (await db()).rpc('restore_guide_version', { p_version: uuid(f, 'version') }); if (r.error) must(r); refresh(); redirect(`/admin/guides/${uuid(f, 'guide')}?restored=1&v=${Date.now()}`); });

// Shop and billing
export const updateOrder = action(async (f) => { await requireAdmin(); const status = str(f, 'status'); if (status && !['paid', 'processing', 'shipped', 'delivered', 'cancelled'].includes(status)) throw new UserError('That status is set automatically.'); const r = await (await db()).rpc('save_order', { p_id: uuid(f, 'id'), p_status: status || null, p_note: str(f, 'admin_note', 2000) }); if (r.error) must(r); refresh(); return { ok: true, message: 'Order updated.' }; });
export const addShipment = action(async (f) => { await requireAdmin(); const url = opt(f, 'tracking_url', 500); if (url && !url.startsWith('https://')) throw new UserError('The tracking link must start with https://'); must(await (await db()).from('shipments').insert({ order_id: uuid(f, 'id'), carrier: need(f, 'carrier', 'Carrier', 80), tracking_number: opt(f, 'tracking_number', 120), tracking_url: url })); refresh(); return { ok: true, message: 'Shipment added. The member has been told.' }; });
export const markDelivered = action(async (f) => { await requireAdmin(); must(await (await db()).from('shipments').update({ status: 'delivered', delivered_at: new Date().toISOString() }).eq('id', uuid(f, 'shipment'))); refresh(); });
export const refundOrder = action(async (f) => {
  await requireAdmin(); const o = must(await (await db()).from('orders').select('*').eq('id', uuid(f, 'id')).single()), left = o.total_cents - o.refunded_cents, amount = cents(f, 'amount') ?? left; if (!o.stripe_payment_intent_id) throw new UserError('This order has no payment to refund.'); if (amount < 1 || amount > left) throw new UserError('That is more than is left to refund.');
  await pay(() => stripe().refunds.create({ payment_intent: o.stripe_payment_intent_id, amount, metadata: { order_id: o.id } }, { idempotencyKey: `refund-${o.id}-${o.refunded_cents}-${amount}` })); refresh(); return { ok: true, message: 'Refund sent. The order updates when Stripe confirms it.' };
});
export const setPlanPrice = action(async (f) => {
  await requireAdmin(); const s = await db(), p = must(await s.from('membership_plans').select('*').eq('id', uuid(f, 'id')).single()), amount = cents(f, 'price'); if (p.billing_interval === 'free') throw new UserError('This plan is free.'); if (!amount || amount < 100) throw new UserError('Set a price of at least $1.');
  const ids = await pay(async () => { const product = p.stripe_product_id ?? (await stripe().products.create({ name: p.name, metadata: { plan_id: p.id } })).id, price = await stripe().prices.create({ product, currency: p.currency, unit_amount: amount, recurring: { interval: p.billing_interval as 'month' | 'year' }, metadata: { plan_id: p.id } }); if (p.stripe_price_id) await stripe().prices.update(p.stripe_price_id, { active: false }); return { stripe_product_id: product, stripe_price_id: price.id }; });
  must(await s.from('membership_plans').update({ price_cents: amount, ...ids }).eq('id', p.id)); refresh(); return { ok: true, message: 'Price saved. Current members keep their old price until they change plans.' };
});
export const createPromo = action(async (f) => {
  await requireAdmin(); const code = need(f, 'code', 'Code', 40).toUpperCase(); if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw new UserError('Use 3 to 40 letters and numbers.'); const percent = num(f, 'percent'), amount = cents(f, 'amount'); if (Boolean(percent) === Boolean(amount)) throw new UserError('Enter a percentage or an amount, not both.'); if (percent && (percent < 1 || percent > 100)) throw new UserError('A percentage is between 1 and 100.'); const duration = ['once', 'forever'].includes(str(f, 'duration')) ? (str(f, 'duration') as 'once' | 'forever') : 'once', max = num(f, 'max'), ends = str(f, 'ends');
  await pay(async () => { const c = await stripe().coupons.create({ name: code, duration, ...(percent ? { percent_off: percent } : { amount_off: amount!, currency: 'usd' }) }); await stripe().promotionCodes.create({ promotion: { type: 'coupon', coupon: c.id }, code, ...(max ? { max_redemptions: Math.round(max) } : {}), ...(ends ? { expires_at: Math.floor(+new Date(ends + 'T23:59:00-05:00') / 1000) } : {}) }); }); refresh(); return { ok: true, message: `${code} is ready to use at checkout.` };
});
export const stopPromo = action(async (f) => { await requireAdmin(); await pay(() => stripe().promotionCodes.update(str(f, 'id'), { active: false })); refresh(); });

// Site
export const clearError = action(async (f) => { await requireAdmin(); must(await (await db()).from('site_errors').update({ resolved_at: new Date().toISOString() }).eq('id', uuid(f, 'id'))); refresh(); });
const byHand = (start: 'backup' | 'practice') => action(async () => { await requireAdmin(); const r = await runBackups({ start, byHand: true, budget: 35_000 }); revalidatePath('/admin/health'); if (r?.status === 'failed') throw new UserError(describe(r, start)); return { ok: true, message: r && r.kind !== start ? 'Another run was still unfinished, so that one was carried on first. Press the button again.' : describe(r, start) }; });
export const backUpNow = byHand('backup');
export const practiceNow = byHand('practice');
export const closeMessage = action(async (f) => { await requireAdmin(); must(await (await db()).from('contact_messages').update({ status: str(f, 'status') === 'open' ? 'open' : 'closed' }).eq('id', uuid(f, 'id'))); refresh(); });
const set = async (key: string, patch: any) => { const s = await db(), cur = (await s.from('site_settings').select('value').eq('key', key).maybeSingle()).data?.value ?? {}; must(await s.from('site_settings').upsert({ key, value: { ...cur, ...patch }, is_public: true })); refresh(); return { ok: true, message: 'Saved.' }; };
export const saveBranding = action(async (f) => { await requireAdmin(); const colors = Object.fromEntries(['forest', 'plum', 'cream', 'gold'].map((k) => { const c = str(f, k); if (!/^#[0-9a-f]{6}$/i.test(c)) throw new UserError('Choose a color for each.'); return [k, c]; })); return set('branding', { name: need(f, 'name', 'Name', 80), tagline: str(f, 'tagline', 200), concept: str(f, 'concept', 200), logo_path: opt(f, 'logo_path', 300), colors }); });
export const saveHomepage = action(async (f) => { await requireAdmin(); return set('homepage', { hero_title: need(f, 'hero_title', 'Headline', 120), hero_text: str(f, 'hero_text', 500), cta_label: need(f, 'cta_label', 'Button', 40), intro_title: need(f, 'intro_title', 'Introduction title', 120), intro_text: str(f, 'intro_text', 1000) }); });
export const saveGeneral = action(async (f) => { await requireAdmin(); await set('contact', { email: opt(f, 'email', 200) }); await set('community', { require_event_review: bool(f, 'require_event_review') }); return set('featured', { award_slugs: all(f, 'award_slugs').slice(0, 12) }); });
export const savePolicy = action(async (f) => { await requireAdmin(); const page = str(f, 'page'); if (!['faq', 'terms', 'privacy', 'guidelines'].includes(page)) throw new UserError('Unknown page.'); const sections = str(f, 'text', 100000).split(/^## +/m).map((x) => x.trim()).filter(Boolean).map((x) => { const [title, ...b] = x.split('\n'); return { title: title.trim(), body: b.join('\n').trim() }; }); if (!sections.length) throw new UserError('Start each section with ## and a heading.'); return set(`page_${page}`, { title: need(f, 'title', 'Title', 120), sections }); });
