# Wilderwyn Wildflower Club

Explore. Learn. Create. Belong. An independent achievement club for adult women. Members are called Wilderwyn Wildflowers, or Wildflowers for short. They join on their own, pick badges, follow illustrated guides, keep a journal, and collect their work in a personal Badge Book.

Built with Next.js, Tailwind CSS, Supabase, Stripe, and Netlify. It can be installed as an app on phones, tablets, and computers.

- **Putting it online:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **What is finished, tested, and not yet done:** [docs/STATUS.md](docs/STATUS.md)

## Run it on your computer

You need Node 22, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
npm install
supabase start            # creates the database, applies migrations, and loads the starting content
cp .env.example .env.local # fill in the URL and keys that "supabase start" printed
npm run dev               # http://localhost:3000
```

Local sign-up emails appear in the mail viewer whose address `supabase start` prints. To make yourself an administrator, use the SQL in the deployment guide.

## Where things are

| Path | What it holds |
| --- | --- |
| `app/(site)` | Public pages, member area, community, events, shop |
| `app/admin` | Administrator portal |
| `app/api` | PDFs, private files, Stripe webhook, scheduled jobs |
| `components` | Shared interface pieces |
| `lib/actions` | Server actions. Every change a person makes goes through one |
| `lib/pdf` | Guide, certificate, patch, and Badge Book PDFs, drawn from database content |
| `supabase/migrations` | Tables, functions, and security rules |
| `supabase/seed.sql` | Starting badges, guides, awards, and settings. No members, events, or orders |
| `public/patches`, `scripts/art` | Embroidered artwork and the program that draws it |
| `app/manifest.ts`, `public/sw.js` | The installable app |

Permissions live in the database (row level security and checked functions), so hiding a button is never what protects data.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run typecheck` | Type check |
| `npm test` | Unit tests |
| `npm run test:db` | Security and rule tests against a **local** Supabase |
| `npm run build && npm run test:e2e` | Real-browser tests of every major workflow, with local stand-ins for Stripe and Resend. Port 3000 must be free, and Playwright must be installed |
| `npm run art` | Redraw the artwork |
| `npm run seed:build` | Rebuild `supabase/seed.sql` |

The database and browser tests create and delete data, and refuse to run against anything but a local Supabase.
