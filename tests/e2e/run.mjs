// npm run test:e2e: starts the built site with local stand-ins for Stripe and Resend, then drives it in a real browser.
import '../support/local.mjs';
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { CENTER, fakes } from '../support/fakes.mjs';
const site = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'), port = 4242;
if (await fetch(site).then(() => true, () => false)) { console.error(`Something is already running at ${site.origin}. Stop it first.`); process.exit(1); }
const server = await fakes(port), env = { ...process.env, SITE: site.origin, STRIPE_SECRET_KEY: 'sk_test_local', STRIPE_WEBHOOK_SECRET: 'whsec_local', STRIPE_API_URL: `http://127.0.0.1:${port}`, RESEND_API_URL: `http://127.0.0.1:${port}`, RESEND_API_KEY: 're_local', EMAIL_FROM: 'Club <club@example.test>', CRON_SECRET: 'local-cron-secret', BCC_QUALITY_ORIGIN: `http://127.0.0.1:${port}`, BCC_QUALITY_KEY_ID: CENTER.key, BCC_QUALITY_SECRET: CENTER.secret };
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', site.port || '3000'], { env, stdio: ['ignore', 'inherit', 'inherit'] });
let code = 1; try { for (let i = 0; i < 60; i++) { if (await fetch(site.origin + '/about').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const only = process.argv.slice(2), files = readdirSync('tests/e2e').filter((f) => f.endsWith('.test.mjs') && (!only.length || only.some((o) => f.includes(o)))).map((f) => 'tests/e2e/' + f);
  code = await new Promise((r) => spawn(process.execPath, ['--test', '--test-reporter=spec', '--test-concurrency=3', ...files], { env, stdio: 'inherit' }).on('exit', r)); } finally { app.kill(); server.close(); }
process.exit(code ?? 1);
