import Link from 'next/link';
export const metadata = { title: 'No access' };
export default function NoAccess() { return <div className="wrap max-w-xl py-20"><h1>You do not have access to this page</h1><p className="mt-3">It is reserved for club staff. If you think you should have access, please contact an administrator.</p><Link href="/dashboard" className="btn btn-primary mt-6">Back to your dashboard</Link></div>; }
