# Wildflower Adventure Passport: plan and progress
Source: the owner's written brief (135 experiences, 9 categories, 15 per category except Travel, which has 20). Expansion only; no redesign; no achievement or milestone patches.
Private to each member. Reuses sign-in, storage rules, uploader, PDF kit, patch engine, admin resource pages.
- [x] Migration: categories, experiences, passports, wishlist, completions, photos, downloads; owner-only RLS; private photo bucket
- [x] 135 experiences: description, why, ways, special ideas, places, requirements, no-cost or close-to-home alternative
- [x] 135 round patches (title inside the circle), 135 ink stamps (round, oval, postage), 135 covers
- [x] Pages: landing, experience, wishlist, memories, stamps and patches, flip-through book
- [x] PDFs: full, category, experience, stamps, journal, wishlist, summary; Letter, half-page, fold-and-staple; ink-saving
- [x] Dashboard, collection, menu; admin edit, order, publish, artwork, downloads, statistics
- [x] Tests, crawl, screenshots at three sizes

## How it works
- Going live: run `supabase/paste/add-passport.sql` in Supabase, deploy, then press **Admin > Adventure Passport > Add all 135**. Until then members see "Your passport is being printed".
- Content lives in `content/passport/*.txt`. `npm run passport:build` makes `experiences.json` (used by the admin button) and `supabase/seed-passport.sql` (local databases). Neither overwrites rows that already exist.
- Artwork: `npm run art:passport`, optionally with slugs and `--only=patch|stamp|cover`.
- Completing an experience is self-confirmed and open to every signed-in member. Stamps, patches, and memories stay after a membership ends or an experience is retired.
- Nothing in a passport can be shared or seen by staff. `adventure_stats()` returns counts only.
- PDFs are drawn at half-Letter size and then placed on Letter, half, or booklet sheets. Photos stop being added near 5 MB, and the page says so, because the host limits file size.
- Two experiences can be completed only once, because they are goals made of several visits: five cuisines and five farmers markets.
