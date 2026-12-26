import { Field, PageHeader } from '@/components/ui';
import { db } from '@/lib/supabase/server';
import { date } from '@/lib/format';
export const metadata = { title: 'Verify a certificate' };
export default async function Verify({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams; const cert = n ? (await (await db()).rpc('verify_certificate', { p_number: n })).data?.[0] : null;
  return <div className="wrap max-w-2xl py-12"><PageHeader title="Verify a certificate">Enter the certificate number printed at the bottom of any Wilderwyn Wildflower Club certificate.</PageHeader>
    <form className="card flex flex-wrap items-end gap-3 p-6"><Field label="Certificate number" className="grow"><input className="input" name="n" defaultValue={n} placeholder="WWC-2026-XXXXXXXXXX" required /></Field><button className="btn btn-primary">Check it</button></form>
    {n && (cert ? <div role="status" className="mt-5 rounded-[14px] bg-sage p-6"><h2>This certificate is genuine</h2><p className="mt-2"><strong>{cert.title}</strong>, awarded to {cert.recipient_name} on {date(cert.issued_at)}.</p></div> : <div role="alert" className="mt-5 rounded-[14px] bg-rose p-6"><h2>We could not find that number</h2><p className="mt-2">Check for typing mistakes. Letters and numbers both matter.</p></div>)}</div>;
}
