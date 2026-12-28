import { AuthCard } from '@/components/auth-card';
import { Field } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { RobotCheck } from '@/components/robot-check';
import { requestReset } from '@/lib/actions/auth';
export const metadata = { title: 'Reset your password' };
export default function Forgot() { return <AuthCard title="Reset your password" intro="Enter your email and we will send you a link."><ActionForm action={requestReset}><Field label="Email"><input className="input" type="email" name="email" autoComplete="email" required /></Field><RobotCheck /><Submit>Send the link</Submit></ActionForm></AuthCard>; }
