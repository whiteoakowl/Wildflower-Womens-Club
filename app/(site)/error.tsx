'use client';
import { useReport } from '@/components/report-error';
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) { useReport(error); return <div className="wrap max-w-xl py-20"><h1>We dropped a stitch</h1><p className="mt-3">This page did not load. Your work is saved. Try again, and contact us if it keeps happening.</p><button className="btn btn-primary mt-6" onClick={reset}>Try again</button><p className="mt-8 text-soft">Do you run this site? <a className="link" href="/site-check">See what needs attention</a></p></div>; }
