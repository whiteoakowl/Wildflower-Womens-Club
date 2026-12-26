import { NextResponse } from 'next/server';
import { report } from '@/lib/report';
import { throttle } from '@/lib/throttle';
/** A page that broke in someone's browser says so here. Limited per address, and stored without anything personal. */
export async function POST(req: Request) {
  const none = new NextResponse(null, { status: 204 }), from = req.headers.get('sec-fetch-site'); if (from && from !== 'same-origin') return none;
  try { await throttle('report', 5); const text = await req.text(); if (text.length > 4000) return none; const { message, path } = JSON.parse(text); if (typeof message === 'string' && typeof path === 'string') await report(message, `Browser, ${path.replace(/[0-9a-f-]{36}/g, '[id]').slice(0, 120)}`); } catch { /* nothing to tell the visitor */ }
  return none;
}
