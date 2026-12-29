import type { Config } from '@netlify/functions';
/** Runs every ten minutes on published deploys: queues meetup reminders, sends waiting email, and carries on a backup or practice restore that is not finished. */
export default async () => {
  const site = process.env.URL, secret = process.env.CRON_SECRET;
  if (!site || !secret) { console.warn('CRON_SECRET is not set, so reminders, email, and backups did not run.'); return; }
  const call = async (job: string) => { const r = await fetch(`${site}/api/cron/${job}`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } }), body = await r.text(); if (!r.ok) throw new Error(`${job} failed: ${r.status} ${body}`); console.log(job, body); };
  const failed = (await Promise.allSettled([call('dispatch'), call('backup')])).filter((x) => x.status === 'rejected'); if (failed.length) throw new Error(failed.map((x) => String((x as PromiseRejectedResult).reason)).join('; '));
};
export const config: Config = { schedule: '*/10 * * * *' };
