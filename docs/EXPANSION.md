# Badge expansion: 207 new badges, guidebooks, worksheets, booklets, patches

Working plan and progress. Source: the owner's written brief (207 titles, 17 categories; the first 12 categories already existed).

## Decisions
- The 135 existing badges, their art, guides, and records stay untouched. No achievement or milestone patches here.
- Content lives in `content/expansion/<nn>-<category>.txt` (format at the top of `content/expansion/README.md`), compiled by `scripts/build-expansion.mjs` into `content/expansion/build/<category>.json`.
- Loading the live site: too big to paste as SQL. After one small migration, an admin opens Admin > Add new badges and taps a button. It calls the database function `install_badges`, one category at a time. Slugs that exist are skipped, so it is safe to repeat.
- Patches: `scripts/art/expansion.mjs` holds one drawing per badge. Rendered round, with the title stitched inside the circle. The older 135 carry no titles; offer to add them.
- PDFs are made on request from the guide pages, so an edit in the admin portal is in the next download. ZIP packs are assembled in the browser, because Netlify limits how much one server reply can hold.

## Checklist
- [ ] Migration: 5 categories, page kinds, install function, own-PDF override
- [ ] Worksheet formats: lines, table, match, fill, draw, checklist, card (web, PDF, admin editor)
- [ ] Content A-Q
- [ ] Patches A-Q
- [ ] Booklets: guide, activity, project, skills, completion, progress journal, category intro; Letter, half-page, fold-and-staple, ink-saving
- [ ] Resource library, badge resource page, patch gallery, ZIP packs
- [ ] Admin: load button, own PDF, badge order
- [ ] Tests, crawl, PDF check, screenshots
