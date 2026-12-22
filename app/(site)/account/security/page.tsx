import { requireViewer } from '@/lib/auth';
import { AccountTabs } from '@/components/account-tabs';
import { Field, PageHeader } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { updateEmail, updatePassword } from '@/lib/actions/auth';
import { deleteAccount } from '@/lib/actions/member';
export const metadata = { title: 'Sign-in and security' };
export default async function Page() {
  const v = await requireViewer('/account/security');
  return <div className="wrap max-w-4xl py-10"><PageHeader title="Your account" /><AccountTabs current="/account/security" /><div className="grid gap-6">
    <section className="card p-5 sm:p-7"><h2>Email address</h2><p className="mb-4 mt-1">You sign in with {v.email}.</p><ActionForm action={updateEmail} className="grid max-w-md gap-4"><Field label="New email"><input type="email" name="email" className="input" autoComplete="email" required /></Field><Submit className="btn btn-quiet w-fit">Change email</Submit></ActionForm></section>
    <section className="card p-5 sm:p-7"><h2>Password</h2><ActionForm action={updatePassword} className="mt-4 grid max-w-md gap-4"><Field label="New password" hint="At least 10 characters"><input type="password" name="password" className="input" minLength={10} autoComplete="new-password" required /></Field><Field label="Type it again"><input type="password" name="confirm" className="input" autoComplete="new-password" required /></Field><Submit className="btn btn-quiet w-fit">Change password</Submit></ActionForm></section>
    <section className="card border-[#e0b4ae] p-5 sm:p-7"><h2>Delete my account</h2><p className="mt-1">This permanently removes your profile, badges, certificates, journal, photos, and posts, and cancels any paid membership. Download your Badge Book first if you want to keep it. We cannot undo this.</p><details className="mt-3"><summary className="link w-fit">I want to delete my account</summary><ActionForm action={deleteAccount} className="mt-4 grid max-w-md gap-4"><Field label="Password"><input type="password" name="password" className="input" autoComplete="current-password" required /></Field><Field label="Type DELETE to confirm"><input name="confirm" className="input" autoComplete="off" required /></Field><Submit className="btn btn-danger w-fit" pendingText="Deleting">Delete everything</Submit></ActionForm></details></section></div></div>;
}
