# Open issues: new friendsareas.ca and Forest Guardians

Newest first. Close an issue by moving it to "Done" with the date.

## 1. Let FSAA's webmaster edit the site herself (opened Dec 22 2026)

**Problem.** Today every change needs someone at a command line: edit text files, run the build, upload. Ms. Adamson can't publish on her own, so she keeps editing the old site, and every edit there has to be copied into the new one by hand. That can't go on forever.

**Already possible without anyone's help** (shows on the new site by itself):
- news, newsletters, announcements → the WordPress news blog (stbarbebaker.wordpress.com): on the home page and in search at once;
- stories → the stories blog (friendsafforestation.wordpress.com): at once;
- talks with tickets → Eventbrite: on the Events page at the next build;
- videos and Bluesky posts: picked up for search automatically.

**Recommended: Pages CMS** (free web editor on top of GitHub; to check with this site).
She logs in from a browser, edits pages, stories and events in forms, and saves. Each save builds the site, runs every check and publishes a preview; "Publish" uploads to friendsareas.ca. If a check fails, nothing goes live and she sees why.

**Work:**
- [ ] Decide (Sanjeev): the build-on-save step is a GitHub workflow (bends the Dec 13 "no GitHub workflow" rule; it runs only when she saves, never on a timer), and the upload password is stored as a GitHub secret (never in a file).
- [ ] Freeze the content: one last catch-up from the live site (issue 2), then retire `migrate.py`; `site/content/` becomes the master copy.
- [ ] Make the main pages safe to edit: each page's sections live in its own content file, instead of `compose.py` finding paragraphs by their opening words.
- [ ] FSAA-owned GitHub account holding the master copy (site manual Part 3, item 1).
- [ ] Editor settings (pages, stories, events), build-and-upload step, preview.
- [ ] Rewrite site manual Part 1 as her publishing guide: where each kind of news goes, how to edit, preview and publish.
- [ ] Ms. Adamson does one full change on her own before go-live.

## 2. Catch up with changes on the live site since the Dec 4 copy (opened Dec 22 2026)

FSAA keeps updating the old site. `live_changes.py` on Dec 22 2026 found (report and saved copies in `sources/live-check/2026-12-22/`):
- new: `Year End Newsletter.html` (Dec 22);
- changed: `index.html` (Dec 22: ROOTED talk links, 4 YouTube videos, the Dec 10 blog post, the Soft Targets talk), `events/ROOTED.html` (Dec 21), `f1.html` and `events/f1.html` (Dec 9, footer link to ROOTED);
- changed Dec 7: the parking pages `friends/RSBBAAmap.html` and `friends/P1`–`P4` (my read: Ms. Adamson's parking re-check, already carried over; to check against `corrections.csv`).
- [ ] Do it once, at the freeze (issue 1), not page by page: run `site/tools/live_changes.py` (lists and saves every new or changed live page), carry each over, then `live_changes.py --handled`.
- [ ] The newsletter names where the Humboldt Broncos Memorial Healing Forest is going; ask Ms. Adamson to confirm before the game's draft forest box changes.
- [ ] Until the freeze, ask FSAA to put news on the blog rather than new pages on the old site.

## 3. Waiting on FSAA

- [ ] Confirm the privacy change and the "south of Diefenbaker Park" forest box.
- [ ] Review the draft shared challenges (`anyChallenges` in `site/data/guardians.json`).
- [ ] A picture for Elm Run.
- [ ] Optional: Facebook and Instagram posts in search need an access token from an FSAA admin's Meta account (kept secret, never in a file).

## 4. To confirm on a phone

- [ ] Samsung S23, installed app: the game's bottom tab bar sits above the phone's button bar (close and reopen the app once so the new version loads).

## 5. Links to check (opened Dec 25 2026)

`site/tools/check_outside.py` found 39 dead outside links; all are fixed through `site/data/link-fixes.csv` (right address, Internet Archive copy, or link taken off with the words kept). They are broken on FSAA's live site too. Left for a person:
- [ ] Ms. Adamson: does FSAA have a new merchandise store? The old "Swag" store is gone (410 Gone) and is off the footer until then.
- [ ] Ms. Adamson: the ducks-and-geese link in "I want to hear the honkers call" had lost its site name; it now goes to the same path on peta.org (my read).
- [ ] Ms. Adamson: FSAA's Issuu shelf (issuu.com/friendsafforestation) is gone; the Green Vision report opens the Internet Archive copy. A new home for these documents?
- [ ] Four videos by other channels may now be private (YouTube asks to sign in): `UyYfDZ6VXYw` (Past events), `XLwXWCD_L_w` (Forest nature guide position), `rcGRG-2ANbo` and `vbkmJGsykMc` (City Nature Challenge). Open them in a normal browser; if private, add them to `link-fixes.csv` with "now" empty.
- [ ] Sites that refuse programs ("blocked" in the report: iNaturalist, CanadaHelps, Zeffy, the Saskatoon library, Britannica and a few more): open a handful in a normal browser once.

## Done

- Dec 25 2026: 39 dead outside links fixed (City of Saskatoon sponsor logo on 10 story pages, the ROOTED ticket and organizer-only Eventbrite links, 24 Internet Archive copies, 8 taken off); the City Nature Challenge page's YouTube player removed (videos are links).
- Dec 25 2026: photos from FSAA's WordPress blogs were blank on phones (WordPress answers phones with "403 Forbidden"); every page now loads them through i0.wp.com, and `check_links.py` stops a direct one.
- Dec 22 2026: the Aquatic Invasive Species piece is now one card among the Nature stories on Learn, not a box of its own.
