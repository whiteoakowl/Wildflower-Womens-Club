# Badge expansion: 207 new badges, guidebooks, worksheets, booklets, patches

## Going live
1. In Supabase, run `supabase/paste/add-challenges.sql`, `add-passport.sql`, then `add-new-badges.sql`. Each is safe to repeat. Run them **before** deploying: the new pages need the new columns.
2. Deploy.
3. Open **Admin > New badges and order** and press **Add all 207**. It calls `install_badges`, one category at a time. Badges that already exist are skipped, so it is safe to press again after an interruption.

## How it fits together
- **Content** is in `content/expansion/<nn>-<category>.txt` (format in `content/expansion/README.md`). `npm run expansion:build` turns it into the JSON the admin button loads. After loading, the database is the source: edit in the admin portal, not in these files.
- **Patches** are drawn in `scripts/art/expansion/*.mjs`, in the same style as the first set, with no lettering. `npm run art:expansion -- <slug>` draws one again. `npm run art:extras` makes coloring pages, small copies, and thread lists; follow it with `expansion:build`.
- **PDFs** are made on request from the guide pages (`/api/pdf/guide/<badge>?set=guide|worksheets|certificate&size=letter|half|fold&ink=1`), so an edit in the admin portal is in the next download. `/api/pdf/category/<id>` is a category introduction and `/api/pdf/patch/<badge>` the stitching details.
- **Your own files.** A PDF added under Admin > Badges > a badge > Your own PDFs and links can take the place of any of those sets. It is kept privately in the `documents` bucket. Each upload is a new version, one is in use, and older ones can be switched back on.
- **ZIP packs** are put together in the member's browser, because one server reply is limited to about 6 MB.
- **Large patch pictures** are left out of the server function. PDFs fetch them from the site, and use the small copy if that fails.
- **Order.** Admin > New badges and order moves badges within a category, and categories themselves.

## Checked
- All 1,449 US Letter PDFs (207 badges, 7 sets each; 15,883 pages) for text off the page, empty pages, and stray values. Half-page size was checked the same way on 23 badges, and fold-and-staple on one.
- A rehearsal of the upgrade on a copy of the earlier site: the 135 badges, their guides, and member progress, awards, and certificates were identical afterwards.
- Library, badge resources, gallery, ZIP packs, access rules, admin order, publishing, guide editing, and replaced PDFs, in a browser.

## Not checked
- Printing on paper, and stitching. Ask the patch maker for a sew-out first.
- The health, first aid, herbal, food, and animal guides were written with care but have not been read by a professional. Please have someone qualified read them.

## Three downloads for each badge

- **Badge Guidebook** (`set=guide`): everything to read, with the steps, projects, extra activities, checklist, and completion requirements. Planning, journaling, and finishing advice is added by `lib/booklets.ts`.
- **Worksheets and Journal Pages** (`set=worksheets`): everything to write on. The first 135 badges and the six challenges were stored with a title and blank lines, so `content/worksheets.json` holds their layouts and `lib/sheets.ts` applies them. A worksheet an administrator saves is used instead.
- **Certificate** (`set=certificate`): one landscape page with lines for a name and date. A member who has earned the badge gets the numbered one.

The older booklet addresses open the worksheets. `/badges/<badge>/resources` goes to the badge page, which has the same layout for every badge, with links last.

**Thread guides** are for administrators only: Admin, Badge library, a category, Thread guide. The migration `20261226000100_thread_guides_admin_only.sql` closes the table to members as well.
