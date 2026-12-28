import Link from 'next/link';
import { AuthCard } from '@/components/auth-card';
import { Field } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { RobotCheck } from '@/components/robot-check';
import { signIn } from '@/lib/actions/auth';
export const metadata = { title: 'Log in' };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  const { next, notice } = await searchParams;
  return <AuthCard title="Welcome back, Wildflower" footer={<>New here? <Link className="link" href="/register">Become a Wildflower</Link></>}>
    {notice === 'link' && <p role="alert" className="mb-4 rounded-[10px] bg-rose px-4 py-2.5">That link has expired or was already used. Please log in or ask for a new one.</p>}
    <ActionForm action={signIn}><input type="hidden" name="next" value={next ?? ''} /><Field label="Email"><input className="input" type="email" name="email" autoComplete="email" required /></Field><Field label="Password"><input className="input" type="password" name="password" autoComplete="current-password" required /></Field><RobotCheck /><Submit pendingText="Logging in">Log in</Submit><Link className="link justify-self-start" href="/forgot-password">Forgot your password?</Link></ActionForm></AuthCard>;
}
