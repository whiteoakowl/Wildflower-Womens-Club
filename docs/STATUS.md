# What is finished, and what is not

## Tested

Everything below was run against a local copy of the Supabase services (Postgres, Auth, REST, Storage) and a real Chromium browser. Stripe and Resend were replaced by local stand-ins that speak the same protocol, including signed webhooks.

- Registration, email confirmation, sign in, password reset, email change, account deletion
- Finding, starting, documenting, submitting, reviewing, and earning a badge; certificates and Badge Book PDFs
- Membership checkout, upgrade, cancellation, failed payment, and keeping earned badges after a membership ends
- Shop checkout, stock, shipping, refunds, abandoned carts, and promo codes
- Forum posts, replies, reactions, reports, and moderation; organizer approval, events, RSVPs, and private addresses
- Badge requests, contact form, journal, privacy settings
- Admin: badges, guides, awards, roles, plans, products, orders, settings, email templates
- Database rules: what visitors, members, moderators, and administrators can and cannot read or change
- The homepage map: city totals only, with private profiles and hidden locations left out
- Updating a database that already holds the earlier name to Wilderwyn Wildflower Club, keeping members, progress, prices, and edited wording
- Badge expansion: loading 207 badges, the resource library, every booklet, ZIP packs, the patch gallery, and the admin tools (see `EXPANSION.md`)
- Installing the app (Chrome's own install check), its offline page, and that no private pages are saved on the device
- A complete Netlify build, without deploying it

- Protection: sign-ups only through the site, block list, posting limits, spam removal, error records, backups, and a full restore into an empty database with every record compared.
- Backups: made in steps, read back, and compared; damaged, missing, and short files noticed; practice restore into locked tables; uploads copied and put back; signed reports with retries; 30-day and monthly clean-up; refused to everyone but administrators.
- Access: suspension ends open sessions and staff powers at once, sign-in tries are limited per account and per address, moderators never read private profile details, meetups and order updates save whole, and one checkout request makes one order.

## Not tested against the real thing

- The GitHub checks workflow, until its first run, and the scheduled backup on Netlify.

No live accounts were available, so these need a pass on staging:

- Hosted Supabase, Netlify hosting, and the Netlify schedule
- Real Stripe payments, tax, and the customer portal
- Real email delivery through Resend or your SMTP provider
- Installation on physical iPhones, iPads, Macs, and Android devices. Safari and Firefox were not tested

## Left for you to decide or supply

- **Prices.** Paid plans arrive closed with no price. The shop's products are drafts and there are no shipping rates.
- **Legal text.** Terms, privacy, and guidelines are a starting point and need a lawyer's review.
- **Badge content.** The guides are starting content. Someone knowledgeable should read those about safety, plants, food, and health.
- **City hubs and events.** None exist yet. None were invented.
- **Embroidered patches.** The shop needs a manufacturer. Print-quality artwork is in `public/patches/print`.

## Known limits

- The app is installed from the browser. It is not in the Apple App Store or Google Play.
- The app needs a connection. Offline it shows a message, and does not save work to send later.
- There are no phone push notifications. Members get in-site notifications and email.
- Printed Badge Books are not sent to a printer automatically. The order records the member's settings, and staff arrange printing by hand.
- If a shopper pays after their order has expired and its stock was released, the order is accepted but the stock is not reserved again. Check such orders by hand.
- The site is in English only.
