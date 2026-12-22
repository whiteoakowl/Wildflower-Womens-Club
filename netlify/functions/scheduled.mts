import type { Config } from '@netlify/functions';
/** Runs every ten minutes on published deploys: queues meetup reminders and sends waiting email. */
export default async () => {
  const site = process.env.URL, secret = process.env.CRON_SECRET;
  if (!site || !secret) { console.warn('CRON_SECRET is not set, so reminders and email did not run.'); return; }
  const r = await fetch(`${site}/api/cron/dispatch`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
  const body = await r.text(); if (!r.ok) throw new Error(`Dispatch failed: ${r.status} ${body}`); console.log(body);
};
export const config: Config = { schedule: '*/10 * * * *' };
