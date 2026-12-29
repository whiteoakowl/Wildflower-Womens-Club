# Putting the club online

Do this once for a **staging** copy, try everything there, then repeat it for **production**. Use separate Supabase projects, separate Netlify sites, and Stripe test keys on staging. Never point staging at the production database.

## 1. Supabase

1. Create a project at supabase.com. Choose a paid plan for production, because it includes daily backups.
2. From this folder:
   ```bash
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push --include-seed
   ```
   This creates every table, rule, and storage bucket, then loads the starting badges and guides. Use `--include-seed` only the first time. Later updates are `supabase db push`.

   **Without a terminal:** on a new, empty project, paste each file in `supabase/paste` into the SQL Editor and run them in order, once each. The result is the same, and `supabase db push` still works afterwards.
3. **Authentication > URL Configuration.** Set Site URL to your site address, and add `https://YOUR-SITE/**` to Redirect URLs.
4. **Authentication > Sign In / Providers > Email.** Keep "Confirm email" on, and set the minimum password length to 10.
   **Authentication > Hooks.** Add a "Before User Created" hook, choose Postgres, schema `private`, function `before_user_created`. Without it, programs can create accounts without using the sign-up page. With it on, add accounts yourself with "Create new user", because "Send invitation" is refused.
5. **Authentication > Email Templates.** Paste each file from `supabase/templates`: `confirmation.html` into Confirm signup, `recovery.html` into Reset password, and `email_change.html` into Change email address. The links depend on these templates.
6. **Authentication > SMTP Settings.** Connect your email provider. Supabase's built-in sender only allows a few messages an hour.

## 2. Netlify

1. Add a new site from this GitHub repository. `netlify.toml` already holds the build settings.
2. Under Site configuration > Environment variables, add the following **before the first build**. The `NEXT_PUBLIC_` values are written into the site when it is built, so changing one means building again.

| Variable | Needed for | Secret |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Links and redirects, such as `https://yourclub.com` with no slash at the end | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Everything | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Everything. The anon or publishable key, never the secret one: the build stops if it finds that here | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Webhooks, scheduled jobs, private file links | **Yes** |
| `STRIPE_SECRET_KEY` | Memberships and shop | **Yes** |
| `STRIPE_WEBHOOK_SECRET` | Confirming payments | **Yes** |
| `STRIPE_AUTOMATIC_TAX` | `true` once Stripe Tax is set up | No |
| `RESEND_API_KEY` | Club emails | **Yes** |
| `EMAIL_FROM` | Sender, such as `Wilderwyn Wildflower Club <hello@yourclub.com>` | No |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional robot check on sign-in and sign-up (see below) | No |
| `CRON_SECRET` | Scheduled jobs. Any long random string (`openssl rand -hex 32`) | **Yes** |

   Give every value to the **Production** context only, and mark the secret ones "Contains secret values". Then a preview or another branch can never reach the real database. A practice site gets its own values.

**Robot check (recommended).** The site limits password tries for each account and each address. A program can still talk to Supabase directly, so let Supabase ask for proof too:
   1. In Cloudflare (free), open Turnstile, add a widget for your site address, and copy its site key and secret key.
   2. Put the site key in Netlify as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and deploy.
   3. **Only after that deploy is live,** in Supabase open Authentication > Attack Protection, turn on CAPTCHA protection, choose Turnstile, and paste the secret key. Turned on earlier, nobody can sign in.

3. Deploy, then add your domain. Netlify provides HTTPS, which the installable app requires.

A scheduled function runs every 10 minutes. It sends queued email, event reminders, and other timed work.

## 3. Your administrator account

Register on the site and confirm your email. Then run this in the Supabase SQL editor with your own address:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'you@example.com';
```

Sign in again and open `/admin`. The overview lists what is still to be set up. Later administrators and moderators are added under Members.

## 4. Stripe

1. In Stripe, open Developers > Webhooks and add `https://YOUR-SITE/api/stripe/webhook` with these events:
   - `customer.subscription.created`, `.updated`, `.deleted`, `.paused`, `.resumed`
   - `invoice.paid`, `invoice.payment_failed`
   - `checkout.session.completed`, `.expired`, `.async_payment_succeeded`, `.async_payment_failed`
   - `charge.refunded`
2. Put the signing secret in `STRIPE_WEBHOOK_SECRET` and deploy again.
3. Under Settings > Billing > Customer portal, turn the portal on. Allow payment method updates, invoices, and cancellation.
4. In the club's admin portal, open Membership plans, set each price, and open the plan. The site creates the Stripe product and price for you. Plans arrive closed and without prices, because pricing is your decision.
5. On staging, use test keys and card `4242 4242 4242 4242`. Join, upgrade, cancel, buy something, and refund it before you go live.

Access changes only when Stripe's signed message arrives. Card numbers never reach this site or its database.

Stuck at any point? Open `/site-check` on your site. It tests each connection and names the setting to fix.

## 5. Email

Create a Resend account, verify your domain, and set `RESEND_API_KEY` and `EMAIL_FROM`. Until then, messages wait in the email log in the admin portal, marked as not sent, and expire after two days.

## 6. Before you open the doors

- Set the price of each plan, add shipping rates, and review the draft shop products.
- Read every badge and guide, especially those about safety, plants, food, and first aid.
- Have a lawyer review the terms, privacy policy, and community guidelines. The supplied text is a starting point, not legal advice.
- Set the contact address in Admin > Site settings.

## 7. The app

There is nothing to submit. Visitors open `/app` or use their browser's install option, and updates arrive with each deploy. The name comes from Admin > Site settings. Icons and store-style screenshots are in `public/app-icons`.

Listing the club in the Apple App Store or Google Play is a separate project. It needs developer accounts, a wrapper app, and a review of each store's payment rules, because memberships and digital content may have to use the store's own payment system.

## 8. Backups, updates, and recovery

- **Database:** every day the site copies every table to the private `backups` bucket, reads each file back, and compares its checksum and row counts. It keeps 30 days, and the first of each month for a year (Admin > Site health). New tables are included by themselves. A run that needs longer than one call is carried on every ten minutes. Once a month it loads the newest copy into locked practice tables, compares every row, and removes them. The copies sit in the same Supabase project, so download one each month and keep it somewhere else.
- **Reports:** set `BCC_QUALITY_KEY_ID` and `BCC_QUALITY_SECRET` in Netlify, as secrets, to report each run to the Command Center. The answer is shown in Admin > Site health; 202 means accepted.
- **Restoring:** make a new project, run the migrations, then `node scripts/restore-backup.mjs wilderwyn-backup-….jsonl.gz > restore.sql` and run that file with `psql`. Point Netlify at the new project when it looks right. Members choose a new password with "Forgot password".
- **Uploaded files:** each photo or document is copied once to the same bucket, but is not in the download. `scripts/restore-files.mjs` puts missing files back.
- **Problems on the site** are listed in Admin > Site health, and administrators are notified once for each new one.
- **Checks:** GitHub runs every test on each push. Netlify runs the quick checks before each build, and if one fails the version already online stays up.
- **Updates:** Dependabot opens a pull request each week. Merge it when its checks are green.
- **Bad deploy:** in Netlify, open Deploys and publish an earlier one. This does not undo database migrations.
- **Changing the database:** add a new file with `supabase migration new NAME`. Do not edit migrations that have already run. Try it on staging first.
- **A leaked key:** replace it at the provider, update Netlify, and deploy again.
- **Payments out of step:** resend the event from Stripe's webhook page. Processing the same event twice is safe.
