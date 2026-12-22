import { AuthCard } from '@/components/auth-card';
import { Field } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { requireViewer } from '@/lib/auth';
import { updatePassword } from '@/lib/actions/auth';
export const metadata = { title: 'Choose a new password' };
export default async function Reset() { await requireViewer('/reset-password'); return <AuthCard title="Choose a new password"><ActionForm action={updatePassword}><Field label="New password" hint="At least 10 characters."><input className="input" type="password" name="password" autoComplete="new-password" minLength={10} required /></Field><Field label="Repeat it"><input className="input" type="password" name="confirm" autoComplete="new-password" required /></Field><Submit>Save password</Submit></ActionForm></AuthCard>; }
