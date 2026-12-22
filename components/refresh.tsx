'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
/** Re-reads the page a few times while a payment webhook arrives. */
export function Refresh() { const r = useRouter(); useEffect(() => { let n = 0; const t = setInterval(() => { r.refresh(); if (++n >= 8) clearInterval(t); }, 2500); return () => clearInterval(t); }, [r]); return null; }
