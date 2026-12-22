export function SetupNotice() {
  return <main className="wrap max-w-2xl py-20"><img src="/patches/level-beginner.webp" alt="" width={130} className="patch" /><h1 className="mt-4">Almost ready to bloom</h1><p className="mt-3 text-[1.15rem]">The site is deployed, but it is not connected to a database yet. Add <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and <code>SUPABASE_SERVICE_ROLE_KEY</code> to your environment variables, then redeploy.</p><p className="mt-3">Step-by-step instructions are in <code>docs/DEPLOYMENT.md</code>.</p></main>;
}
