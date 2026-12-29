import type { Config } from '@netlify/functions';
/** Once a day on published deploys: starts the backup. If it needs longer, scheduled.mts carries it on. */
export default async () => {
  const site = process.env.URL, secret = process.env.CRON_SECRET;
  if (!site || !secret) { console.warn('CRON_SECRET is not set, so no backup was made.'); return; }
  const r = await fetch(`${site}/api/cron/backup?start=backup`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
  const body = await r.text(); if (!r.ok) throw new Error(`Backup failed: ${r.status} ${body}`); console.log(body);
};
export const config: Config = { schedule: '23 8 * * *' };
