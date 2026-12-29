// Local stand-ins for the two outside services, so tests never touch real Stripe or Resend accounts.
import { createServer } from 'node:http';
import { createHash, createHmac } from 'node:crypto';
export const CENTER = { key: 'bccq_local', secret: 'local quality secret' };
/** The Command Center's side of a report: 202 only when the key, clock, one-time value, signature, and body are all right. */
function center(req, raw, seen) {
  const h = (k) => req.headers['x-bcc-' + k], at = h('timestamp'), nonce = h('nonce'), text = ['v1', 'POST', '/api/v1/quality/report', at, nonce, createHash('sha256').update(raw).digest('hex')].join('\n'), b = JSON.parse(raw);
  if (h('key') !== CENTER.key || !/^\d{13}$/.test(at) || Math.abs(Date.now() - at) > 3e5 || !/^[\w-]{16,64}$/.test(nonce) || seen.has(nonce) || h('signature') !== 'v1=' + createHmac('sha256', CENTER.secret).update(text).digest('hex')) return 401; seen.add(nonce);
  return Object.keys(b).some((k) => !['version', 'category', 'name', 'passed', 'failed', 'skipped', 'failures'].includes(k)) || b.category !== 'backup' || !['Daily backup', 'Practice restore'].includes(b.name) ? 400 : 202;
}
const read = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });
/** Turns Stripe's a[b][0][c]=d form encoding back into an object. */
function parse(body) { const out = {}; for (const [k, v] of new URLSearchParams(body)) { const ks = k.replace(/\]/g, '').split('['); let o = out; ks.forEach((x, i) => { if (i === ks.length - 1) o[x] = v; else o = o[x] ??= {}; }); } return out; }
export function fakes(port) {
  const s = { subs: {}, sessions: {}, refunds: [], prices: {}, coupons: {}, promos: [], mail: [], reports: [], centerDown: 0, calls: [], n: 0 }, id = (p) => `${p}_test_${Date.now().toString(36)}${++s.n}`, now = () => Math.floor(Date.now() / 1000), list = (data) => ({ object: 'list', data, has_more: false });
  const sub = (o) => ({ id: id('sub'), object: 'subscription', status: 'active', cancel_at_period_end: false, cancel_at: null, canceled_at: null, ...o, items: list([{ id: id('si'), price: { id: o.price }, current_period_start: now(), current_period_end: now() + 30 * 86400 }]) });
  const nonces = new Set(), server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname.split('/').filter(Boolean), raw = await read(req), send = (o, c = 200) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (p[0] === '_test') { if (p[1] === 'state') return send(s); if (p[1] === 'sub') { const o = JSON.parse(raw), x = o.id ? Object.assign(s.subs[o.id], o) : sub(o); s.subs[x.id] = x; return send(x); } if (p[1] === 'session') return send(Object.assign(s.sessions[p[2]], JSON.parse(raw))); }
    if (u.pathname === '/api/v1/quality/report') { const code = s.centerDown > 0 ? (s.centerDown--, 503) : center(req, raw, nonces); s.reports.push({ code, body: JSON.parse(raw) }); return send({}, code); }
    if (p[0] === '_test' && p[1] === 'center') { s.centerDown = JSON.parse(raw).down; return send({}); }
    if (p[0] === 'pay' || p[0] === 'portal') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(`<title>${p[0]}</title><h1>Stand-in for Stripe</h1>`); }
    if (p[0] === 'emails') { const m = JSON.parse(raw); s.mail.push(m); return send(m.subject.includes('FAIL') ? { message: 'bad' } : { id: id('em') }, m.subject.includes('FAIL') ? 500 : 200); }
    if (p[0] !== 'v1') return send({}, 404); const b = parse(raw), [, kind, a, verb] = p; s.calls.push({ method: req.method, path: u.pathname, body: b, key: req.headers['idempotency-key'] });
    if (kind === 'customers') return send({ id: id('cus'), object: 'customer' });
    if (kind === 'billing_portal') return send({ id: id('bps'), url: `http://127.0.0.1:${port}/portal/x` });
    if (kind === 'products') return send({ id: id('prod'), object: 'product' });
    if (kind === 'prices') { if (a) return send(Object.assign(s.prices[a] ?? {}, b)); const x = { id: id('price'), object: 'price', ...b }; s.prices[x.id] = x; return send(x); }
    if (kind === 'subscriptions') { if (!a) return send(list(Object.values(s.subs).filter((x) => x.customer === u.searchParams.get('customer') && x.status !== 'canceled'))); const x = s.subs[a]; if (!x) return send({ error: { type: 'invalid_request_error', message: 'No such subscription' } }, 404); if (req.method === 'DELETE') Object.assign(x, { status: 'canceled', canceled_at: now() }); if (req.method === 'POST') { if (b.cancel_at_period_end) x.cancel_at_period_end = b.cancel_at_period_end === 'true'; if (b.items) x.items.data[0].price.id = b.items[0].price; } return send(x); }
    if (kind === 'checkout') { const sid = p[3]; if (!sid && req.method === 'GET') return send(list(Object.values(s.sessions).filter((x) => x.status === 'open' && x.customer === u.searchParams.get('customer')))); if (sid) { const x = s.sessions[sid]; if (p[4] === 'expire') x.status = 'expired'; return send(x); } const x = { id: id('cs'), object: 'checkout.session', status: 'open', payment_status: 'unpaid', ...b }; x.url = `http://127.0.0.1:${port}/pay/${x.id}`; s.sessions[x.id] = x; return send(x); }
    if (kind === 'refunds') { const x = { id: id('re'), object: 'refund', status: 'succeeded', ...b }; s.refunds.push(x); return send(x); }
    if (kind === 'coupons') { const x = { id: id('co'), object: 'coupon', name: b.name, percent_off: b.percent_off ? +b.percent_off : null, amount_off: b.amount_off ? +b.amount_off : null }; s.coupons[x.id] = x; return send(x); }
    if (kind === 'promotion_codes') { if (req.method === 'GET') return send(list(s.promos.filter((x) => x.active))); if (a) return send(Object.assign(s.promos.find((x) => x.id === a), { active: b.active !== 'false' })); const x = { id: id('promo'), object: 'promotion_code', code: b.code, active: true, times_redeemed: 0, expires_at: null, promotion: { type: 'coupon', coupon: s.coupons[b.promotion.coupon] } }; s.promos.push(x); return send(x); }
    return send({ error: { type: 'invalid_request_error', message: `Not simulated: ${req.method} ${u.pathname} ${verb ?? ''}` } }, 400);
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)));
}
