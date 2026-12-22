import { Field, PageHeader, Select } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { getViewer } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { sendContact } from '@/lib/actions/member';
export const metadata = { title: 'Contact' };
export default async function Contact() {
  const [v, s] = await Promise.all([getViewer(), getSettings()]);
  return <div className="wrap max-w-3xl py-12"><PageHeader title="Contact us">Questions about badges, membership, orders, or accessibility are all welcome here.</PageHeader>
    <div className="card p-6"><ActionForm action={sendContact} reset><div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><input className="input" name="name" defaultValue={v?.profile.display_name} autoComplete="name" maxLength={100} required /></Field><Field label="Email"><input className="input" type="email" name="email" defaultValue={v?.email} autoComplete="email" required /></Field></div><Field label="Topic"><Select name="topic" value="general" options={[['general', 'General question'], ['membership', 'Membership or billing'], ['order', 'Shop order'], ['badge', 'A badge or certificate'], ['safety', 'Safety or privacy concern'], ['accessibility', 'Accessibility']]} /></Field><Field label="Message"><textarea className="input" name="message" minLength={5} maxLength={5000} required /></Field><input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" /><Submit>Send message</Submit></ActionForm></div>
    {s.contact?.email && <p className="mt-5">You can also write to <a className="link" href={`mailto:${s.contact.email}`}>{s.contact.email}</a>.</p>}</div>;
}
