'use client';
import { useReport } from '@/components/report-error';
/** Shown when even the header cannot load, so it brings its own styles. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) { useReport(error); return <html lang="en"><body style={{ margin: 0, background: '#fbf5e9', color: '#33302b', font: '18px/1.55 Georgia, serif' }}><main style={{ maxWidth: 560, margin: '0 auto', padding: '80px 24px' }}><h1 style={{ color: '#2f5d3a' }}>We dropped a stitch</h1><p>The site could not load. Your work is saved. Please try again in a moment.</p><p><a href="/" style={{ color: '#6d3a75', fontWeight: 700 }}>Try again</a></p><p>Do you run this site? <a href="/site-check" style={{ color: '#6d3a75' }}>See what needs attention</a></p></main></body></html>; }
