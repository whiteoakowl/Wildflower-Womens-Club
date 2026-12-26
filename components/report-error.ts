'use client';
import { useEffect } from 'react';
/** Tells the club about a page that broke in the browser. Failures on the server are recorded there, and carry a digest. */
export function useReport(e: Error & { digest?: string }) { useEffect(() => { if (!e.digest) fetch('/api/report', { method: 'POST', keepalive: true, body: JSON.stringify({ message: e.message, path: location.pathname }) }).catch(() => {}); }, [e]); }
