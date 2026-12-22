'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) { return <div className="wrap max-w-xl py-20"><h1>We dropped a stitch</h1><p className="mt-3">This page did not load. Your work is saved. Try again, and contact us if it keeps happening.</p><button className="btn btn-primary mt-6" onClick={reset}>Try again</button></div>; }
