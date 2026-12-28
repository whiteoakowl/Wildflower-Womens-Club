import Link from 'next/link';
import { AuthCard } from '@/components/auth-card';
import { CheckField, Field } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui/forms';
import { HumanCheck } from '@/lib/human';
import { RobotCheck } from '@/components/robot-check';
import { signUp } from '@/lib/actions/auth';
export const metadata = { title: 'Become a Wilderwyn Wildflower' };
export default function Register() {
  return <AuthCard title="Become a Wilderwyn Wildflower" intro="When you join Wilderwyn Wildflower Club, you become a Wilderwyn Wildflower. Explore your interests, discover new skills, take on adventures, and build a collection of badges that celebrates everything you’ve accomplished." footer={<>Already a Wildflower? <Link className="link" href="/login">Log in</Link></>}>
    <ActionForm action={signUp}><Field label="Display name" hint="This is what other Wildflowers see. It does not need to be your full name."><input className="input" name="display_name" autoComplete="nickname" minLength={2} maxLength={60} required /></Field><Field label="Email" hint="Never shown to other members."><input className="input" type="email" name="email" autoComplete="email" required /></Field><Field label="Password" hint="At least 10 characters."><input className="input" type="password" name="password" autoComplete="new-password" minLength={10} required /></Field>
      <CheckField name="adult" required label="I am at least 18 years old." /><CheckField name="terms" required label={<>I agree to the <Link className="link" href="/terms">terms</Link>, <Link className="link" href="/privacy">privacy policy</Link>, and <Link className="link" href="/guidelines">community guidelines</Link>.</>} /><HumanCheck /><RobotCheck /><Submit pendingText="Creating your account">Create my account</Submit></ActionForm></AuthCard>;
}
