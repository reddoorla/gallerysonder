# Gallery Sonder — Work Journal

Running log of build work: what was done, why, and where it landed.
Chronological — newest entry at the bottom. [README.md](../README.md) says how to
run the site; this is the history of getting it here.

The convention is in [CLAUDE.md](../CLAUDE.md) under "The work journal". In
short: every working session appends a dated entry, prose over bullets, why over
what, and history is never edited to be right — a later entry corrects an
earlier one and says so.

---

## 2026-09-05 — Journal opened, and 452 commits summarised rather than reconstructed (`chore/work-journal`)

The journal starts today, so this first entry is a **backfill**: a deliberately
coarse summary written from the commit log, not from memory. Detail below this
line is trustworthy; detail above it is not, and nothing here should be cited as
though someone recorded it at the time. For anything before 2026-09-05 the
commit log is the record.

**What this repo is.** The gallerysonder.com website — an art gallery, on the
evidence of its content model. SvelteKit 2 / Svelte 5, content from Prismic,
deployed to Netlify, and now part of the Red Door fleet, which supplies the
shared CI, lint, a11y and forms tooling through `@reddoorla/maintenance`. Ten
Prismic custom types (artist, artwork, essay, exhibit, news, page, rsvp, nav,
intro_images, form_replies), six slices, and a set of components that are the
site's real character: an animated "sonder" alphabet intro built from SVG paths
and clip paths, a rotating logo, name-to-clip-path reveals, a gallery grid with
a lightbox.

**The eras, roughly.** 452 commits from `initial commit` on 2024-03-22 to here,
in three clearly separated bursts with long quiet stretches between them.

_2024 — 120 commits, almost all of them March through May._ The original build,
and it reads like one: `switched to E`, `clip is bound to O`, `favicon pt 2`,
`big sonder`. Most of the effort went into the letterform animation before
anything resembling a CMS existed; Prismic arrived on the `prismic-impl` branch
and merged in May. Then the repo went dark — two commits in the whole second
half of the year.

_2025 — 212 commits, the largest year, still hand-driven._ January through May
built the content surfaces: artists and exhibitions, the gallery grid, the
slideshow, the inner-page nav. September was a 50-commit run on forms and email
(the newsletter signup, GTM and UTMs), visible in the log as a debugging
session rather than a design one (`couldn't send email`, `response log`,
`don't touch`). RSVP landed in November as the repo's first pull request. In
December a first pass at Svelte 5 went in, explicitly noted as incomplete.

_2026 — 120 commits, and a different repo._ After five quiet months, June
carries 70 of them: onboarding onto `@reddoorla/maintenance ^0.27.0` on
2026-06-04, then config synced wholesale from the fleet — eslint, prettier,
playwright-a11y, CI, netlify, renovate — plus the move to pnpm and Node 24.
Commit messages become conventional and every change starts going through a
numbered PR. What follows through September is fleet-shaped maintenance rather
than feature work: security advisories, a Vite 8 / rolldown stack bump, an
external site audit whose findings became half a dozen fixes (dead RSVP
call-to-action, empty hrefs, missing alt text, the cookie-consent gate made a
real dialog), an a11y gate over real routes, and an SEO pass. The most recent
feature is Prismic-authored RSVP confirmation emails with Add to Calendar
(#92, #93, 2026-09-03).

**State as of this entry.** `main` at `1ef7b7c`, working tree clean, no open
pull requests. There is a second worktree at `.worktrees/rsvp-cta-guard` holding
`fix/rsvp-cta-content-guard` at `2c58c50` — that is the pre-squash version of
#94, which is already merged, so nothing is in flight there; it is leftover, not
work in progress.

**What changed today.** `CLAUDE.md` did not exist in this repo; it does now, and
it carries the work-journal convention along with the handful of things the
README already establishes about running the place. This file exists so the next
expensive discovery has somewhere chronological to live instead of being
rediscovered from the log the way this entry just was.

## 2026-09-10 — Form submissions announce themselves on the dataLayer, on success only

> Superseded in part by 2026-09-11 — The container caught up the same night, and
> the whole chain was measured end to end.

Carlo Valentino (Gallery Sonder's part-time digital marketer) finally has
publish rights on `GTM-5FVCTMK7` — Josh granted them 2026-09-03 — and today he
shipped the first conversion tag and asked whether it looked right before
building the other three. It does not, and the reason is worth writing down
because the tag looks completely healthy in the GTM UI.

**What he built.** A GA4 Event tag, `rsvp_submit`, measurement ID
`G-KF2C19YMQX`, firing on _Click - All Elements_ where _Click Text contains
"Submit RSVP"_. Verified live rather than taken from the screenshots: fetching
`gtm.js?id=GTM-5FVCTMK7` returns 460,815 bytes containing both
`"vtp_eventName":"rsvp_submit"` and the predicate
`{"function":"_cn","arg0":["macro",2],"arg1":"Submit RSVP"}`, so it is published
in the served container, not sitting in his workspace.

**Why a click trigger is the wrong instrument here.** The button at
`src/routes/[[preview=preview]]/rsvp/[uid]/+page.svelte:146` is
`onclick={triggerSubmitButton}`, and the POST is _awaited inside_ that handler.
GTM fires on the press — ahead of Turnstile, ahead of the network, ahead of any
knowledge of the outcome. Failed posts, spam-blocked posts and double-taps all
became conversions.

The sharper edge, and the thing nobody would find by reading the container:
**the visible RSVP inputs are not inside a `<form>`.** That page has zero
`<form>` tags; the real one is the hidden `#netlifyRsvpForm` in
`+layout.svelte:300`, populated field-by-field at submit time. So the `required`
attributes on `#rsvp-name` / `#rsvp-email` are decorative — nothing validates
them — and a visitor landing on the page and mashing Submit RSVP with three
empty fields registered a GA4 conversion and no database row. The net effect is
that GA4 reads _above_ the truth, in the opposite direction from the
consent-gating undercount everyone on the thread was braced for.

**The fix, and where it went.** All four forms — rsvp, inquiry, contact,
newsletter — funnel through `submitForm()` in `src/lib/utils/forms.ts`, which
already knows the formType, the field entries and the folded UTM string, and is
the only place that knows whether the ingest endpoint returned 2xx. One push
site there covers all four; four call-site edits were never necessary.

**The footgun that nearly shipped.** The RSVP form's own field for the
exhibition title is named `event` — and `event` is the reserved dataLayer key
that names the custom event to GTM. An allow-list that copied field names
through verbatim would have overwritten `rsvp_submitted` with
"Live at Gallery Sonder: Taji" and silently unhooked the trigger it was built
to feed. `ANALYTICS_FIELDS` therefore maps field → parameter explicitly
(`event` → `exhibition`, `event_uid` → `exhibition_uid`) rather than listing
bare names, and both the code comment and a test assertion say why, because the
map reads like pointless indirection right up until it doesn't.

The map is also an allow-list rather than a spread of `entries` on purpose:
those entries carry name, email, phone and the free-text message, and GA4 must
not receive PII. `guests` is coerced to a number so GA4 can sum expected heads
instead of grouping the string "3".

**Consent.** The push is unconditional. GTM is injected only after the visitor
accepts (`CookieConsent.svelte:13`), so for anyone who declined the dataLayer is
an inert in-memory array nothing ever reads, and for anyone who accepts later
GTM replays the queue — standard buffering. GA4 will still undercount against
the database; that remains true and still needs saying before anyone compares
the two numbers.

**Tests.** `tests/smoke/form-analytics.spec.ts`, four cases. The load-bearing
pair is "a successful RSVP announces rsvp_submitted" and "a failed RSVP
announces nothing" — a click trigger cannot tell those two apart, which is
precisely the defect. Consent is pre-answered `'false'` in an init script, which
both dismisses the 3s modal and leaves GTM uninjected, so `window.dataLayer`
holds exactly what the site pushed and nothing a container replayed. Full suite
green: 86 passed, 3 skipped.

**Also found in the live container, not fixed here** (Carlo's to change, and
told to him rather than done for him): the `Inquire PDF Click` tag is hardcoded
to the Euphorbia PDF in both its trigger URL and its `file_name` parameter, so
it dies the day the show rotates; and its `link_url` parameter value was pasted
as markdown, so GA4 is recording the literal string
`[https://…pdf](https://…pdf)`, brackets included. Hotjar is still firing on All
Pages, and the 2026-09-02 proposal to remove it is still unanswered.

**Note on lint.** `pnpm lint` is red on `.vscode/settings.json`, which is
untracked and predates this work — the known fleet `sync-configs` artefact, not
anything here. Both changed files pass prettier and eslint individually;
`svelte-check` is 0 errors, 2 pre-existing warnings.

## 2026-09-11 — The container caught up the same night, and the whole chain was measured end to end

The previous entry ended with the site-side push shipped and the tracking still
inert, because nothing in the container listened for it. Carlo published the
other half within about five hours of that email, so this entry records the
first time the whole path was actually measured rather than reasoned about.

**What is live, read out of the served container rather than taken from
screenshots.** `GTM-5FVCTMK7` is on version 9. Four Custom Event triggers exist
on the exact names the site pushes, six user-defined Data Layer Variables
(`exhibition`, `exhibition_uid`, `guests`, `piece`, `artist`, `role`), and the
tags reference them as macros rather than typed literals. The string
`"Submit RSVP"` now appears **zero** times in the container: the click trigger
was replaced, not supplemented, so there is no double-fire.

**The measurement.** Driving a real submit on gallerysonder.com with
`/api/forms` intercepted produced a GA4 hit to `G-KF2C19YMQX` carrying
`en=rsvp_submit`, `ep.exhibition=Opening Reception: Euphorbia`,
`ep.exhibition_uid=euphorbia` and `epn.guests=4`. That `epn.` prefix is the
point: it is GA4's marker for a _numeric_ parameter, which is what makes the
guest count summable as a custom metric instead of a string to group by. The
decision to coerce `guests` with `Number()` in `submitForm()` was made on
reasoning; this is the first evidence it actually landed that way on the wire.

**The gotcha that cost the most, and leaked real data.** GA4 collection does not
go to `google-analytics.com`. It goes to `analytics.google.com/g/collect` and
`www.google.com/g/collect`, with `stats.g.doubleclick.net/g/collect` alongside.
A Playwright route of `**://*.google-analytics.com/**` therefore matches
**nothing**, and fails silently in the worst possible direction: the run looks
clean, reports zero hits captured, and concludes "the tag did not fire" — while
every hit sails through undisturbed. Honest accounting: that first verification
run delivered one real `rsvp_submit` (guests=4, exhibition_uid=euphorbia), a
`page_view`, and a Google Ads conversion ping into the client's live property,
around 21:30 PT on 10 Sep. One session, easy to identify, but it is genuinely in
their data. The fix is a regex route matching
`google-analytics\.com|analytics\.google\.com|google\.com\/g\/collect`, and the
lesson is that a blocking pattern must be proven to match before its silence is
read as evidence.

**A second harness defect, with a different lesson.** A loop checking all four
events reported every one FAILING, including `rsvp_submitted`, which had passed
minutes earlier. The tags were fine; `page.evaluate` with a destructured array
argument was the bug. When every case fails at once and one of them is known
good, suspect the instrument before the system.

**The recipe worth reusing.** A console `dataLayer.push` fires a byte-identical
GA4 hit to a real submission — same event name, same parameters, same numeric
typing — with none of the consequences. A genuine RSVP submit writes a dashboard
row, emails info@gallerysonder.com, sends a real "You're on the list"
confirmation to whatever address is typed, and tags a Mailchimp contact. Two
days before an opening those phantom guests land in the count the gallery is
actually using. For verifying _tracking_, always push; never submit.

**What is still not proven.** RSVP is the only form driven end to end through a
real submit. The container side of the other three is confirmed by console push,
and their site side rests entirely on sharing `submitForm()` — inquiry and
contact have never been exercised at all, locally or live, and newsletter only
locally. Worth knowing before someone reads it as a defect: on the inquiry form
`piece` and `artist` are set only when the lightbox was opened from an artwork or
an artist, so a general INQUIRE correctly sends `inquiry_submitted` with `role`
alone.

**Three beliefs corrected on contact, all of them mine.** First, I recommended
renaming the GA4 event `rsvp_submit` to `rsvp_submitted` for consistency with the
dataLayer name. That was wrong: GA4's own house style is present-tense
(`form_submit`, `sign_up`), and a rename breaks any key-event or Ads-conversion
link — traded against roughly two days of low-volume data. The two names being
different is correct and deliberate. Second, I drafted "create the variables the
same as you did on the PDF tag"; the PDF tag uses typed literals and the
container held zero user-defined Data Layer Variables, so that analogy would have
taught precisely the habit being corrected. Third, I asserted as fact that GA4
custom definitions are not retroactive. Google's documentation says only that a
dimension can be added to reports 24–48 hours after both the data was sent and
the dimension was created; non-retroactivity is consistently observed behaviour,
not a documented guarantee. Plan around it, but do not cite it as chapter and
verse to a client.

**Open, and none of it site-side.** The parameters are being collected but are
not reportable until custom definitions are registered, which needs Carlo added
to the property behind `G-KF2C19YMQX` — he has admin on the older property, not
this one, which is the same shape of confusion that cost the first week. The
`Inquire PDF Click` tag still hardcodes the Euphorbia PDF in both its trigger and
its `file_name`, still carries a markdown-wrapped `link_url`, and probably
double-counts against GA4 Enhanced Measurement's automatic `file_download`; it
decays on its own when the show rotates after the 12 Sep opening. Hotjar has been
awaiting Josh's decision since 2 Sep.

## 2026-09-30 — The four forms are real forms, and the fleet's form-e2e probe measures them (#105, `0eb2bee`)

The contact, inquiry, newsletter and RSVP fields had lived outside any `<form>` since the Netlify Forms days. `populateHiddenForm` copied them into four hidden stub forms in `+layout.svelte`, and `submitForm` posted the stub. Three things followed from that, all measured before the change:

- **`required` blocked nothing.** An empty Connect or Submit RSVP posted a blank lead.
- **Every contact lead lost its appointment date.** The stub's date input was `type="date"`, and flatpickr writes `m-d-Y`, a value a date input silently discards. All 8 contact submissions since June arrived with `appointment_date: ""`.
- **The nightly form-e2e probe refused the site.** `/health` declared no `testMode`, and a hidden stub was the first form on `/contact`.

Each UI is now a real `<form>`. `submitForm` reads an explicit per-form list of exactly the stub's fields, so Turnstile's and flatpickr's own inputs never reach a lead. The probe's `testMode` marker is forwarded, top-level and only as boolean `true`; before this, it would have landed in `extra`, and central would have treated the probe as a real lead. `/health` declares `forms.testMode`.

`tests/smoke/forms.spec.ts` pins each form's payload field by field. It was written and passed against the old code first, so it records what production sent, not what the new code sends.

Review caught two defects this change caused:

- **A dead CSS selector came back to life.** The `form button` base rule in `app.css` had only ever matched invisible stub buttons. With real forms it restyled Connect and Submit RSVP. The selector is gone.
- **Prerendering let a pre-hydration submit leak.** The contact and RSVP forms are prerendered, so a submit before hydration went out as a GET with the visitor's details in the URL. The submit buttons now stay disabled until mount.

After deploy, the fleet run wrote `form_e2e_ok = pass` for Sonder at 15:42Z on 2026-09-30. Marked probes of all four forms on production left the database unchanged.

Not changed: an inquiry sent before the artist document loads still carries `artist: ""`, as before.

## 2026-10-04 — Off Slice Machine, onto the Prismic CLI (reddoor-maintenance#1090, `claude/prismic-cli`)

Phase 4 of the fleet migration (reddoor-maintenance `docs/prismic-migration-plan-2026-10.md` §9), following espada's and caltex-landing's ports of reddoor-starter#166. Slice Machine is deprecated by Prismic since 2026-09-18; models are now edited in the Type Builder and the generated files come from `pnpm prismic:gen`.

**The committed types were stale by one document type and five fields.** Regenerating from the 16 models on disk (10 custom types, 6 slices) exports 51 type names where the Slice Machine file exported 49: `FormRepliesDocument` and `FormRepliesDocumentDataRepliesItem` are new, and `RsvpDocumentData` gains `reply_subject`, `reply_body`, `start_time`, `end_time` and `location`. All of it arrived with the fleet's form-reply work without the types being regenerated. `src/lib/server/reply-copy.ts` still says `form_replies` is "absent from that union entirely until the model is pushed and `prismicio-types.d.ts` is regenerated"; it is in the union now. The adapter stays, because its reader takes `type: string` either way; only that sentence is out of date. The slice index maps the same six components as before.

**Types moved, and the imports moved with them.** Unlike espada and caltex, Sonder imports the types by relative path from eleven files, so the root file is in the program without an `src/app.d.ts` import. Moving the file without fixing those paths gave svelte-check 34 errors (0 on `main`). One `../` more on each import brings it back to 0 errors and the same 2 warnings as `main`. Reverting one of them returns an error.

**The simulator was frameable from `*.prismic.io` only, and only as a static file.** No hook, no central CSP. netlify.toml's `/*` block sends `frame-ancestors 'self' https://*.prismic.io` and no X-Frame-Options, and the root layout's `prerender = "auto"` let the build crawl `/slice-simulator` into a static file that gets it. Measured on gallerysonder.com before the change: `/slice-simulator`, `/` and `/about` all carry that CSP, and `/health` (a function) carries none. That leaves out the starter's `https://prismic.io` and `http://localhost:*`. So `/slice-simulator` is now `prerender = false`, and `src/hooks.server.ts`, which touches only that route, sends the starter's policy, `frame-ancestors 'self' http://localhost:* https://*.prismic.io https://prismic.io`. From `vite preview`, that header is the only change: `/`, `/about`, `/artists`, `/health` and a 404 send neither header before and after. Prerendered pages went from 53 to 52. Putting `prerender` back returns `slice-simulator.html` to the build. Disabling the hook branch takes the CSP off the route again.

The `prismic-codegen` job passed on the committed tree and went red with an un-regenerated field added to the QuoteBlock model. The nightly drift sweep read Sonder's 16 models as matching Prismic at `b8a675e`, the base of this change, so nothing was owed to Prismic first.

## 2026-10-04 — The simulator leaves every page's bundle; an encoded path gets the simulator's framing (#108)

These are the two findings from the adversarial review of the Prismic CLI move, ported from reddoor-starter#168 on the caltex-landing#70 pattern. `/slice-simulator` imports `SliceSimulator` from the `@prismicio/svelte` barrel, which re-exports it statically, so Rolldown put `@prismicio/simulator` in the barrel's shared chunk. That chunk hung off the root layout, so every page preloaded it. `scripts/prismic-barrel.ts`, copied verbatim from the starter, declares that one re-export-only module side-effect-free, and `SliceZone` is then bound directly. The copy is kept byte-identical by adding it to `.prettierignore`, because this repo's prettier style (tabs, single quotes) differs from the starter's.

Measured from the build manifest as each client node's static-import closure, gzipped, `main` → branch. The root layout went 71,832 → 67,377. Home went 81,391 → 77,303, `[uid]` 80,325 → 76,240, `artists/[uid]` 81,396 → 77,310, `essays/[uid]` and `exhibitions/[uid]` 80,283 → 76,196, `news/[uid]` 80,204 → 76,116 and `rsvp/[uid]` 41,347 → 36,892. Before, every one of them reached the simulator chunk. After, only `/slice-simulator` does (74,878 → 75,242), and it carries the code in its own node.

The hook asked `isCmsFramedRoute(event.url.pathname)`, the raw path, while SvelteKit routes on the decoded one, so `/slice%2Dsimulator` and `/slice%2dsimulator` rendered the simulator with no framing CSP. It now asks `event.route.id`. From `vite preview`, both encoded paths went from no `frame-ancestors` to the widened one.

Caltex's spec could not be copied as it stood. Its control asserts that an ordinary page does not name `https://*.prismic.io`, but here `netlify.toml` sends `frame-ancestors 'self' https://*.prismic.io` on every prerendered page on purpose. That control passes under `vite dev` only because Netlify's static headers are absent there, so it would assert something false about production. The spec instead checks for the hook's exact directive, which adds `http://localhost:*` and `https://prismic.io`: the framed paths must send it, and `/` must not. Against `main` the spec failed 3 of 7 (the bundle check and both encoded paths). On the branch it passes 7 of 7, and with the plugin removed it fails the bundle check alone. A hook forced to frame every route turns the `/` control red.

## 2026-10-12 — SvelteKit 3 on staging, and the staging flow (#115, #116, promoted by #117)

Part of the fleet roll-out in reddoor-maintenance (backlog item P1-45, Operator decisions 113, issue #545). Sonder now has a `staging` branch, a Netlify branch deploy at `https://staging--gallerysonder.netlify.app`, and a `main-gate` workflow that lets only `staging` or a Renovate patch or minor into `main`. Kit 3 went onto `staging` first, and #117 promotes both to `main`. Only the operator merges #117, and only after creating the `staging` ruleset: this repo deletes head branches on merge, and #117's head is `staging`.

**Kit 3 replaces Renovate's #113 and #114 together**, because adapter-netlify 7 peers kit `^3`, so neither could land alone. The config moved from `svelte.config.js`, which kit 3 refuses, to `sveltekit.config.js` on `createKitConfig` from `@reddoorla/maintenance` 0.107.0. Sonder was the one factory site with `$app/stores` in use: five files (the layout, the error page, Footer, TitleBlock and the artist page). Kit 3 throws `app_stores_removed` on that module, so every page would have thrown. They now read `page` from `$app/state`. The `preview` matcher returns its segment or `undefined`, because under kit 3 a `false` return counts as a match.

**`pnpm test` exists now, and it still never runs the smoke suite.** It is `node --test` over `scripts/`: the kit config, `paths.origin` left unset (setting it breaks CSRF), every env read declared in `src/env.ts` (kit 3 makes an undeclared read silently `undefined`), no `$app/stores` or `$env/*` left, and the matcher. Four mutations each turned it red. My first two tries at the env mutation never applied, because the regex didn't match prettier's tab style. Their "10 passed" counted for nothing until a third attempt was confirmed to remove the declaration.

**CI's one failure was a path, not a regression.** The slice-simulator spec read the kit 2 client build. Kit 3 writes it to `.svelte-kit/generated/build/client-optimized/app.js`. With the path fixed it passed 7 of 7.

**Staging matched production.** The smoke suite run against the staging deploy gave 123 passed and 1 skipped, the same as against `https://gallerysonder.com` on kit 2. The same 2 forms tests fail on both: each times out in `page.waitForLoadState` on the live `/contact`, which points at the remote run (likely the Turnstile script), not at kit 3. `/health` is identical on both.

The README's "SvelteKit 2" line was stale after #116 and says 3 now. Still owed: the Renovate `extends` for `renovate-staging-flow`, held as a draft until `reddoorla/.github` carries the preset.

## 2026-10-20 — `@prismicio/svelte` 3 on `staging`, and a smoke test that makes the simulator render a slice (#132)

Renovate's bump (#130) was red on `svelte-check`: `'$$_rotalumiSecilS0.$$slot_def' is of type 'unknown'` at `<SliceSimulator let:slices>`. 3.0.0's `SliceSimulator` renders `{@render children?.({ slices })}` and has no `<slot>`, while 2.2.x has only the slot, so no page works on both and the fix ships with the bump. The page now uses the `children` snippet, which erp-industrial already had. That is why its own bump (erp-industrial#75) was the one green PR in the fleet.

**What else 3.0.0 changes**, read from the published `dist` (2.2.2's is byte-identical to 2.2.1's):

- `PrismicImage` derives a missing `height` or `width` attribute from the aspect ratio. No `PrismicImage` here passes either alone.
- The kit `PrismicPreview` moved from `invalidateAll` to `refreshAll`. This site renders its own `$lib/components/PrismicPreview.svelte`.
- The rest is formatting.

**The defect that hid it.** The existing simulator specs checked only framing headers. A simulator that mounts and renders nothing passed all of them, and that is exactly what v3 does with the slot form.

The new test:

- serves a host page at `https://simulator-smoke.prismic.io/` through `page.route`. Outside dev, `@prismicio/simulator` accepts its handshake only from Prismic's https origins; `vite dev` skips that check.
- grants it Chrome's `local-network-access` permission;
- runs the library's `ready` / `connect` / `setSliceZone` handshake;
- asserts that a `quote_block` (its quotation goes through `PrismicRichText`) renders inside `.slice-simulator--root`.

**Belief corrected on contact.** The test's first version failed on the known-good v2 page. Chrome blocks a public origin from framing localhost (`ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`) until the permission is granted. The instrument was wrong, not the site.

**Measured.** The test passed on v2, went red on v3 without the fix, and went red when the snippet was renamed: the handshake still returned 200, but no slice rendered. Driving the PR's Netlify deploy preview through the same handshake rendered the slice on a production build, where the origin check is live.

The starter carries the same slot form: reddoorla/reddoor-starter#195.

## 2026-10-26 — The contact form's time-of-day select names the text it shows (WCAG 2.5.3) (`fix/select-label-in-name`)

Renovate's `all-minor-patch` PR #135 went red at 8:33pm PT on 2026-10-25 (03:33Z). `/contact` failed the `@smoke` axe spec with `serious/label-content-name-mismatch ×1` on `.rounded-xs`. No markup had changed. The PR moves `@axe-core/playwright` (and `axe-core`) from 4.13.0 to 4.14.0, and the rule's tags in the two published builds differ by one: 4.13 ends in `experimental` and 4.14 does not. `tests/smoke/a11y.spec.ts` selects by `wcag21a`, axe skips experimental rules, and so the rule had never run here. It found a defect that was always there. Beachfront and Reddoor went red the same night for the same reason.

**The defect.** The `Select` trigger showed "No preference", or the chosen time, while its `aria-label` was only "Preferred time of day". A voice-control user who said the visible text reached nothing, and a screen-reader user never heard the current value. The name is now "Preferred time of day: No preference". It keeps the field label and contains whatever the trigger shows. When the trigger shows nothing, the name is the bare field label, with no dangling colon.

**Proof.** With `@axe-core/playwright` 4.14.0 installed locally (not committed), `/contact` was red on `staging` and all 10 axe smoke routes passed with the fix. `Select.test.ts` checks the property the rule checks: the trimmed visible text has to be inside the name, comparing lowercased with punctuation stripped. It covers the placeholder, an option selected on load and a chosen option. Putting the old `aria-label` back turns two tests red, and dropping the field label turns the third red.

**Defect in the first test, caught in review.** Opening and closing the listbox runs `transition:slide` through `Element.animate`, and jsdom has no such function. Every assertion passed, but vitest failed the run on two unhandled TypeErrors, so the PR would have gone red on its own test. My first check grepped only the "Tests" line and missed it. The test now stubs `animate` the way Svelte's `transitions.js` uses it. Round 2 found minors only: test 1 never reached the placeholder branch, and the empty case had no test. Both were folded in.

**Why #135 stays red until a promotion.** #135 targets `main`, and this fix lands on `staging`. #135 goes green after the next staging→main promotion, which the operator merges.

## 2026-10-27 — Smoke-spec sleeps become waits on a real signal, and the scroll test waits for the handler (#142)

The fleet test audit (`reddoorla/reddoor-workspace` `audits/2026-10-26-fleet-test-audit/report.md`, batch D) found fixed sleeps in 17 Playwright smoke tests here (19 `waitForTimeout` calls). Those are batch D's, not the repo's: `staging` has 29. Each one is either a race that can go flaky or a window that can pass before the thing it waits for has happened. Sixteen of those tests now wait on a signal the page produces, and their 18 sleeps are gone. In the "required fields block an empty submit" tests, a captured `invalid` event replaces the sleep. In the failure tests, the wait is the `role=alert` that renders only after `submitForm` has returned. In the GA4 tests, it is the request parked in the route handler. In the newsletter tests, it is focus landing inside the dialog. Of batch D's 19, the one sleep kept is `a11y.spec.ts:25`, the 1500ms settle before axe. Route pages reveal content on a `setTimeout` with no DOM marker, so any generic wait would let axe scan the pre-reveal page and quietly drop coverage. Replacing it needs an app-side "revealed" signal. The other 10 sleeps, in `hero-anchor` (1), `namelist-hover` (4), `scroll-lock` (3) and `sitemap` (2), were outside batch D and are untouched. No test was removed and no assertion was weakened; several are stricter. Dropping `required` from a form now fails the `invalid` poll, where before it slipped through a 500ms window.

**The one wait the reviewer would not pass.** The audit's first version of `scrollAndHandle` in "the scroll high-water mark does not carry across navigations" resolved one animation frame after the first `scroll` event. That is sound for the handler as written: `checkPosition` decides synchronously and Svelte mounts the dialog in the microtask flush. But a `checkPosition` debounced by a timer, say 100ms for scroll performance, would decide after the frame and after the assertion. The old 600ms sleep would have caught that, and the one-frame wait lets it through. The first fix was `trackScrollHandling`, an init script installed before the app boots, which round 2 replaced (below). It wrapped every `scroll` listener added to `window` or `document` and counted each `setTimeout` or `requestAnimationFrame` such a listener (or a callback it queued) scheduled as pending until it ran or was cleared. `scrollAndHandle` then waited for a scroll event to have gone through the page's listeners and for that deferred work to drain, then one frame to render.

**Review round 1 found the tracker blind.** It tracked only `window` listeners, and every page has several of those (each `AnimateIn` adds one), so its guard passed even when `checkPosition` was not tracked at all. With `checkPosition` on a 100ms debounce on `document` and the reset dropped, the new spec went green 6 of 6, and the old 600ms sleep went red. The tracker then wrapped `document` scroll listeners too, which caught that input. It still could not see work deferred by other means (an `IntersectionObserver`, `requestIdleCallback`, a `setInterval` started outside a listener). So the test then calibrated its own wait: after the "nothing opened" check it scrolled deep and back to the same spot, which had to open the overlay, and sampled once. If the decision landed after `scrollAndHandle`, that sample failed. Measured on the dev server: the reviewer's input was red 3 of 3 serial and 6 of 6 in parallel. A `setInterval`(150ms) poller with the reset dropped passed the original check vacuously and was red at the calibration 3 of 3 serial and 5 of 6 in parallel. For the one green run I guessed that the deep scroll overwrote the pending check before the interval fired; that was a hypothesis, not a measurement, and round 2 found the likelier cause (next paragraph). The same debounce on `document` with the reset intact passed 3 of 3, and I wrote that the calibration did not false-alarm on a correct handler. That held only for the tracked debounce.

**Review round 2 found the calibration was a coin flip.** `expect.poll` probes once at once and then 100ms later, so the wait was either a few ms or at least 100ms, and each `scrollAndHandle` drew its own. For a deferral the tracker could not see, the outcome depended on which duration each call drew, not on whether the handler was right. With `checkPosition` on a `setInterval` poller fed by a `document` listener, the reviewer measured a correct handler red 3 of 6 at 150ms and 2 of 6 at 100ms, and the dropped reset escaping 5 of 6 at 100ms. That is a flaky timing test in the gate. So the evidence became the check itself: `checkPosition` bumped `window.__newsletterChecks` at the end of every call, and `scrollAndHandle` read the count and scrolled in one synchronous `evaluate` (so no check could slip between them), polled until the count advanced, then waited one frame. Any check after the scroll reads the new position, so it did not matter how the check was scheduled. The tracker and the calibration were deleted. The hook is app code plus a typed `Window` field. Nothing in the app reads it, it touches no DOM, and it costs one small write per scroll check, so production does not depend on it; a test-only build flag would mean the gate tests a different bundle from the one shipped.

**Review round 3 found the counter proved the check ran, not what it decided.** The bump came at the end of every call whatever the check decided, so a change that deferred the open behind the check passed the negative assertion vacuously. The reviewer's input, `setTimeout(() => (appState.isNewsletterActive = true), 300)` with the reset dropped, was green 6 of 6 on the counter and red on staging's 600ms sleep. Deciding and showing are separate steps, and anything between them (a settle delay, an open gated on `scrollend` or on a pointer move) hides the bug from any wait that ends at the check. So the hook now records the verdict: `window.__newsletterCheck = { n, y, wouldOpen }`, with `wouldOpen` the same value that drives the open. `scrollAndHandle` waits for a check that judged the position the scroll landed on (a later `n` and the same `y`) and returns `wouldOpen`. The test asserts `false` after the arming scroll and after the 20% scroll, and still asserts the overlay is absent. A positive control then proves the instrument: deep and back to 20% must be judged `true`, and the overlay must become visible (`toBeVisible` retries, so a delayed open passes). A hook that stopped reporting the real decision fails there. The limit: an open decided outside `wouldOpen` bypasses the hook, and the overlay assertion runs at once, so it sees such an open only if it has already rendered. Round 4 measured it: a second, never-reset high-water mark in `checkPosition` that opens after 300ms was green 9 of 10 on this spec (the one red came when the timer fired during the instrument step) and red 6 of 6 on staging's 600ms sleep. A time-bounded absence check would restore that coverage only by bringing back a fixed wait, so the hook's comment now says every open must go through `wouldOpen`.

**Proved on the verdict**, mutating `NewsletterSignup.svelte`, each line `--repeat-each=6` in parallel on the dev server, and four of them again on a production build (`REDDOOR_GATE_SERVER=preview`, which runs `vite build` and serves the bundle) with the same results: the 100ms poller with the reset intact, the 150ms poller with it dropped, and both delayed-open lines.

- unmodified: green 6 of 6;
- a `setInterval` poller at 100ms and at 150ms, reset intact: green 6 of 6 each, where round 1's calibration went red 2 and 3 of 6;
- the same pollers with the afterNavigate reset dropped: red 6 of 6 each, at the verdict after the 20% scroll;
- reset dropped on the original synchronous handler: red 6 of 6;
- `requestIdleCallback` in a `document` listener: red 6 of 6 with the reset dropped, green 6 of 6 with it intact;
- the scroll listener removed, so no check ever runs: red 6 of 6, the wait times out instead of passing vacuously;
- round 3's 300ms delayed open: red 6 of 6 with the reset dropped (it escaped the counter 6 of 6), green 6 of 6 with it intact;
- the open gated on `scrollend`: red 6 of 6 with the reset dropped, green 6 of 6 with it intact;
- the open gated on a `pointermove` the test never sends, reset dropped: red 6 of 6, though the overlay never appears;
- the hook stuck at `wouldOpen: false`: red 6 of 6, at the positive control.

All 46 tests in the three changed specs pass against the production build.

**Surprise.** In this worktree, `svelte-check` reported 33 `./$types` errors under `src/routes`. Kit 3 writes its tsconfig into `node_modules/$app`, and with `node_modules` symlinked from another checkout, its `rootDirs` resolve against that checkout. With `rootDirs` pointed at the worktree, it reports 0 errors, the same as `main`.

## 2026-11-01 — Playwright specs move onto the starter's three test tiers (fleet test audit batch A) (#144)

`test:smoke` was a bare `playwright test`, so every Playwright spec blocked every merge, the hero-baseline geometry spec and the button-typeface pins included. reddoor-starter#180 (`48ccabe`) shipped the tiers that fix this and gallerysonder never took them. This change only moves tests between tiers: no assertion is deleted, skipped or weakened. `test:smoke` is now `playwright install chromium && playwright test --grep @smoke`, and `test:scaffold`, `test:e2e` and `test:nightly` are added. `test` is untouched.

**Counts.** 128 tests in 15 files: 117 `@smoke`, 11 not (so `--grep @smoke` plus `--grep-invert @smoke` equals `playwright test --list`). Of the 11, 7 are `@nightly` (the 3 scroll-lock specs, the 3 name-list hover specs, the lightbox artist-link crawl) and 4 are plain scaffold (2 hero-anchor, 2 form-button style pins). The 117 include the 10 axe route scans and one new sleep-free lightbox test; both are explained below.

**Judgment calls.**

- The nightly tier is selected by a `@nightly` tag, not by a file list as in the starter, because `sitemap.spec.ts` mixes five contract tests with one clock-bound crawl. The 7 are also outside `@smoke`, so `test:scaffold` runs them too.
- The axe scans (`a11y.spec.ts`) used to sleep 1500ms, which the starter's `@smoke is earned` rule bars from the gate. The first version of this change moved them to nightly; tier review round 1 showed that was wrong: they are the only scan of real routes for accessible names, AA contrast and image-alt (the shared CI audit scans only `/dev/a11y-fixtures` and `/dev/animate-in`: "0 violations across 2 routes"). Deleting the `aria-label` on the TitleBlock Instagram link was red under the old gate (`link-name` on `/contact`) and green with the scans in nightly. Round 1 then kept the sleep as a sanctioned exception in CLAUDE.md; tier review round 2 ruled that the starter's rule has no exception and measured that none is needed. Route pages reveal content on a `setTimeout` with no DOM marker, so the scans now install Playwright's fake clock, wait for a hydration marker, run the clock forward 3000 ms of virtual time and wait for running animations to finish. On the 10 routes that gave pass, violation and `incomplete` counts identical to the 1500ms sleep, caught the Instagram mutant, and was green 30 of 30; having no settle at all gave the same verdicts but missed 1 to 2 hero-text `incomplete` nodes per route. The exception bullet is gone from CLAUDE.md. Those figures were measured on a production build; tier review round 3 showed CI gates on `vite dev`, where `load` fires about 2 s before hydration, so `runFor` fired no timer and an empty link rendered after hydration (an `onMount` mutant, and a reveal-500 mutant) passed 4 of 4. The fix is an app-side hydration marker (`html[data-hydrated]`, set in the root layout's `onMount`) that the scan waits on before `runFor`; on `vite dev` both mutants are red 4 of 4. A "revealed" signal is still not needed. The horizon is also not exactly the 5000 first written: the clock runs in real time until `runFor`, and Svelte's WAAPI transitions are not shortened by reducedMotion, so it is now `runFor(3000)`, short of the logo's 4 s rotation.
- The lightbox artist-link crawl (250/400ms scroll loops) is nightly, but moving it dropped the only gate on the historic bug where roster-stub artists linked to `/artists/<uid>` pages that 404 (`{#if artistHasPublicPage(...)}` mutated to `{#if true}` was green under `@smoke`). The sitemap spec's rendered-links test cannot see it: the lightbox credit is fetched after the modal opens, so it is not in served HTML (its comment said otherwise and is corrected). A new `@smoke` test opens tiles one at a time, each step waiting on a signal (dialog visible, credit attached), until it has seen one linked and one stub artist, and asserts the linked page returns 200. With the mutation it is red ("no artwork ... credited an UNLINKED roster stub"); unmutated it passed 4 of 4.
- scroll-lock (all three: `wheelDelta` sleeps 300ms, and the early-dismiss race sleeps 80 and 1200ms), name-list hover (800/2500/300/1200ms) and the sitemap lightbox crawl (250/400ms scrolling loops) are real behaviour that races a clock: nightly.
- hero-anchor (`getBoundingClientRect`, canvas text metrics) and the two `forms.spec.ts` "inside a real <form>" tests (computed font family, 12px size, `overflow`) are design pins: untagged, scaffold only. The pre-hydration "no details in the URL" tests next to them are contract and are tagged.
- The footer link checks first asserted `toHaveCount(1)`. Round 1 showed that adding a second mailto and an `/about` link turned two `@smoke` tests red with no bug, so they now assert that the link is attached, and that the tel list contains the gallery number and the mailto list contains `mailto:info@gallerysonder.com`.
- The cookie-consent specs are tagged. They first skipped whenever the dialog had not appeared within 8000ms, which in a live-gate environment under load means a late or removed dialog skipped instead of failing (removing the dialog with `{#if false}` left `@smoke` green). They now skip only when `VITE_DISABLE_COOKIE_CONSENT=true` is visible to the test process (its env or `.env`/`.env.local`), and otherwise wait for the dialog and fail without it. The earlier "2 skipped" in the gate was this window expiring under `--workers=2`, not the environment: this clone has no `.env`.
- The route checks' "no console errors" assertion ran once the server-rendered footer was visible, about 2 s before hydration on the dev server CI uses, so an `onMount` throw on `/essays` passed 4 of 4 (tier review round 4; it predates this change, but the test is now in the gate). It now waits on the same `html[data-hydrated]` marker first: red 4 of 4 with that mutant, 13 of 13 unmutated.
- The newsletter spec's wait for the page-transition overlay now uses `data-testid="page-transition-overlay"` (added to `+layout.svelte`) instead of `main > div.fixed.bg-black`, so a restyle cannot turn the wait into one that passes at once.

**Proof.** Round 0: `--grep @smoke` ran twice unmodified: 104 passed, 2 skipped, both times (3.9 and 3.0 minutes at `--workers=2`); mutants, each restored with `git checkout`: a `name="email"` renamed in TitleBlock was red under `@smoke` (the contact payload spec); a footer nav `href` suffixed `-gone` was red (`internal-links`); `justify-end` to `justify-center` on the home hero was green under `@smoke` and red in `hero-anchor` (2 failed); the home hero's `duration-500` to `duration-[3000ms]` was green under `@smoke` and green across the whole scaffold tier too, because no scaffold spec measures a duration. Tier review round 1 (adversarial, on `46db1e2`) then found the axe, lightbox, consent and footer-count problems above, each with a concrete input; this round re-ran those inputs after the fix.

**What CI runs.** The PR's CI log confirms the wiring: the shared "Smoke test (if present)" step ran `playwright install chromium && playwright test --grep @smoke` and `106 passed` (on `46db1e2`). The a11y audit step before it scans two `/dev` fixtures only. `nightly.yml` now builds before running (the built-client `@smoke` tests fail without a build under `CI=true`) and opens or updates a "Nightly Playwright failing" issue on failure, because a red nightly otherwise has no reader.

**Follow-ups, not in this change.** The scroll-lock tests 1 and 3 have only `wheelDelta`'s 300ms as a fixed sleep; a poll on `scrollY` would let the release case return to the gate. The shared audit's footer `target-size` report needs a look before `reddoor.a11yRoutes` is adopted.

Usage: not readable

## 2026-11-04 — vitest 4 → 5 (#129, `e72208f`)

Fleet majors phase 2, group B (the workspace's `briefs/2026-11-04-fleet-majors/`). The dashboard listed this site as a major behind on `vitest`. Renovate's PR landed into `staging` as Renovate opened it: v5 needed no config change. Both v4 and v5 ran 2 files and 8 tests, all passing. The PR's CI predated `staging`'s newest commits (the package.json scripts and `.nvmrc` 24.22.2), so the merge into live `staging` was tested too: `pnpm install --frozen-lockfile` passed, vitest passed 8 of 8, and `pnpm check` had 0 errors. CI's log shows `RUN v5.1.0` and 126 Playwright tests passed. The lockfile moves only the vitest family, so the built site is unchanged.

Because no config changed, there was nothing to revert, so no mutation could go red. Pinning v4 with the same config stays green, as it did on ERP. The proof that v5 is in use is the `RUN v5.1.0` line, not a config difference.

Before the promotion, `main` was brought into `staging` with maintenance's `staging-bring-main.mjs` (#152, `81fa39f`). `main`'s only missing commit was the previous promotion's merge commit, so the merge changed no file. `staging--gallerysonder.netlify.app` at `e72208f` matched `gallerysonder.com` on all 42 sitemap routes, `/health` and a 404, after normalising. The only difference was Netlify's injected RUM tag, which names the deploy context (`branch-deploy` against `production`).

## 2026-11-05 — `@types/node` back to the runtime's major, 24 (P1-100, `claude/p1-100-types-node-24`)

`.nvmrc` is 24.22.2, but `@types/node` was `^25`, set on 2026-06-18 (`f359dc4`). Types for a newer Node describe APIs production does not have: code that uses one passes `svelte-check` and then fails at runtime. The operator's rule is that `@types/node` follows the runtime (workspace `decisions/2026-11-04-1736-erp-majors-base-and-node26.md` 2(a)). The nightly deps audit holds `@types/node` only at the runtime major (maintenance P1-98), so at 10:15pm PT 11-04 it recorded `@types/node@25` as this site's one major behind, and the cockpit put the site in Watch. The fix is the pin `^24.19.2`. The lockfile change is only `@types/node` 25.9.9 → 24.19.2, plus the peer-dependency suffixes of the lockfile keys for every package that peers on it (kit, vite and the plugins built on vite, among others).

No Renovate change was needed. Renovate gives `@types/node` node versioning, which counts only majors with an LTS date as stable, so it never offers 25, an odd major with no LTS date. It does offer 26, in the same branch as the runtime, `renovate/staging-node-26.x`. That is not a group rule: Renovate strips `@types/` when it names a branch, so `node` and `@types/node` land on the same branch name while both target 26 (both from a review's reading of Renovate's source; the Dependency Dashboard shows the pair). That PR may open in Monday's window. Node 26 is maintenance P1-99, which the operator holds; nothing in Renovate holds it, so the hold is that no one merges that PR until AWS `nodejs26.x` is GA.

**How I know the site uses no Node 25-only type.** I first tried a probe using `QuotaExceededError` (from the ERP recipe), and it could not tell 24 from 25: that name only arrives in types 26, so it failed on both. `node:quic` is in types 25 and not in 24. A file importing it passes `svelte-check` on 25.9.9 and fails on 24.19.2 with `Cannot find name 'node:quic'` (run on CalTex). So a clean check on 24 is evidence. Here: lint, `svelte-check` (0 errors, 2 warnings, the same 2 as `staging`), build and `pnpm test` (node --test 10 of 10, vitest 8 of 8) pass on `staging` and on the branch. All 53 prerendered pages are identical to `staging`'s after normalising per-build noise. The audit also lists `jsdom@30` as behind: jsdom 31.0.0 was published at about 4:15am PT 11-05, after the nightly. That is a new major and not part of this change, so the cockpit may keep Sonder in Watch for it.

**The audit, run locally through its production path** (`loadHoldRules` + `scanOutdated`): on CalTex's `staging` it lists `behind: ["@types/node@25"]` (the 10:15pm PT nightly recorded the same here); on this branch, `behind` no longer names `@types/node` (it holds only `jsdom@30`, below), and `held` lists `@types/node@24` ("runtime Node 24"). Mutation 2 (CalTex): with `.nvmrc` set to 25 and types 24, the audit lists `@types/node@24` as behind.

## 2026-11-05 — jsdom 30 → 31 (reddoorla/reddoor-maintenance#1965, `claude/sonder-jsdom-31`)

jsdom 31.0.0 was published at 4:15am PT 11-05, after the nightly. Once `@types/node` was back at the runtime major (the entry above), `jsdom@30` became this site's one major behind, and that alone would keep the site in Watch on the cockpit. jsdom here is only the vitest environment (`environment: 'jsdom'`) and never ships. Renovate had no PR for it: the Dependency Dashboard (#70) was last refreshed at 05:25Z, before the release. So the bump was cut by hand from `staging` at `af9844d`, after P1-100's bring-main (#156) had landed. That merge was tree-identical to `907d283`, so the baseline taken on `907d283` stands.

31's three breaking changes miss everything the two vitest files use. The canvas backend moves to `@napi-rs/canvas`, which is an optional peer (`peerDependenciesMeta`), so nothing native was added: `getContext('2d')` is `null` on both versions. The new integrated CSS engine is visible: a review probe saw a `ul`'s computed `marginTop` go from `0` to `16px`. No test reads computed styles, and the Web Animations stubs ignore the keyframes that `transition:slide` builds from that value. Parsing that pauses at blocking scripts doesn't apply, because vitest's environment sets no `resources`, so no script is fetched. The lockfile swaps only jsdom's own subtree: the `@asamuzakjp`/`@csstools`/`css-tree` family out, `bcp-47` and `parse5-parser-stream` in.

**Proof.** Lint passes, and `svelte-check` gives 0 errors and the same 2 warnings on both. Build gives 53 prerendered pages, identical to `staging`'s after normalising; a one-word negative control fails that diff. Per file, node --test is 10 of 10, `Select.test.ts` 5 of 5 and `layout-preview-end.test.ts` 3 of 3, on both. CI on `5f4cdd5` installs `jsdom 31.0.0` and shows node --test 10, vitest 2 files and 8 tests, and smoke 117 passed, the same 117 as #155's run on `staging`. To prove which jsdom vitest really loads, a throwaway probe asserting that `window.reportError` (new in 31) is a function passed on the branch and failed on `staging` with `expected 'undefined' to be 'function'`.

**Mutations.** Mutation 1 removed `Select.test.ts`'s Web Animations stub. jsdom 31 still has no `Element.prototype.animate`, so it went red: `TypeError: element.animate is not a function`, 2 unhandled errors, exit 1, while all 5 assertions still passed, exactly the failure the test's comment describes. Mutation 2 set `environment: 'node'`: both files fail with `ReferenceError: Element is not defined`. The 3-lens review (runtime, tests, deps) found nothing above a nit, and ran four more mutations of its own on 31; each turned its test red.

**A belief corrected on contact.** jsdom's changelog is not at `Changelog.md` on `main` (404), and its release tag is `v31.0.0`, not `31.0.0`. Only `releases/tag/v31.0.0` answered.

Usage: $4.84, 19072/37622 tokens, 12130341/261879 cache, rate limit allowed

## 2026-11-09 — UTMs carry from the landing page to every form for the whole visit (branch `feat/utm-persist-visit`, PR into `staging`)

Gallery Sonder's marketing is building a Salesforce intake from a webhook that will receive every form submission (the central ingest side is reddoorla/reddoor-maintenance's form webhook, landing separately). The promise made to them is that tagging a campaign link is enough: the UTMs should travel from the page someone lands on to whatever form they finally send.

**Belief corrected on contact.** The brief assumed the site might read UTMs only from the form page's URL. It does not: the root layout already read them on mount into `appState.utmParams`, and every form's `UtmFields` renders those, so a visitor who lands tagged and moves around by client-side navigation was already credited. What it lost was any full page load: a reload, a link opened in a new tab, or anything that leaves the router mounts the layout again on an untagged URL, and the tags became `none`. Land on `/?utm_source=test&utm_campaign=x`, then load `/contact` directly, and the payload had no `utm` key at all.

**The change.** `src/lib/utils/utm.ts` `landingUtm` reads the URL's tags and, when any are present, also writes them to `sessionStorage` (`gallerysonder:utm`). A load whose URL carries no tags reads the stored ones. A newer tagged link in the same visit replaces them (last touch within the visit). Storage that throws or is missing degrades to the old URL-only behaviour, never to an error. `sessionStorage` lasts as long as the tab and is copied into a tab opened from it, which matches "the visit".

**Tests and mutations.** Five unit tests on `landingUtm`, and three `@smoke` tests that intercept `/api/forms`: land tagged, fully load an artist page untagged and send an inquiry; the same for the contact (appointment) form; and an untagged visit still sends no `utm` key. Mutation 4 from the brief (read UTMs only from the current URL, by dropping the stored fallback) turned 2 unit tests and 2 smoke tests red; restored, all green. The existing field-by-field payload tests are unchanged and still pass.

## 2026-12-10 — `main` merged into `staging` so the `cross-spawn` fix can be promoted (branch `claude/bring-main-cross-spawn-2026-12-10`)

The 12-10 cockpit flagged this site with one critical and two high advisories, all three in `cross-spawn` (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f; Windows-only command and argument injection), reached only through `eslint` in dev tooling. The card asked for a pnpm override. Measured first, it was not needed: `staging`'s lockfile already resolved `cross-spawn` 7.1.2 (Renovate's 12-01 lock-file maintenance), which clears all three (fixed `>=7.1.1`), and only `main` still had 7.0.6. The staging-flow preset sends lock-file maintenance to `staging`, so a transitive fix reaches `main`, which the nightly audits, only through a promotion. The belief corrected: "still present after the lockfile window" did not mean Renovate had failed. It meant the window's output was waiting on `staging`. The operator chose promotion over an override (reddoor-workspace `decisions/2026-12-10-1817-cross-spawn-fixed-on-staging-awaits-promotion.md`).

This merge is the bring-main step before that promotion: `main` 76a4bc2 into `staging` b5d4488 by maintenance's `scripts/staging-bring-main.mjs` (it checks that no dependency went back a version on either side, and found none). Re-resolving the lockfile also took 45 package versions that neither branch had, newer in-range releases from the registry, among them `@sveltejs/kit@3.5.2`, `rolldown@1.5.0`, `typescript-eslint@8.75.0`, `vite@8.4.2`. They reach production with the promotion, and this PR's CI and the staging deploy are where they are first exercised. From `main` the merge brings `.github/workflows/nightly.yml`, `.github/workflows/renovate.yml`, `.nvmrc`, `pnpm-lock.yaml`. On the merged tree `cross-spawn` is 7.1.2 only, and neither `pnpm audit` nor `pnpm audit --prod` reports any `cross-spawn` advisory. Three moderates remain in the full audit and are out of this card's scope. The promotion PR to `main` is the operator's to merge.

## 2026-12-16 — The cookie gate became a non-blocking bottom bar with "Necessary only" (#185, `c4fb77e`; #187, `ae9e2a2`; promotion #188 open)

Carlo Valentino emailed the operator at 12:53pm PT: the consent pop-up locked the homepage until a visitor chose, and he suspected it was causing instant rejections and bounces, mostly on phones. The operator chose a bar fixed to the bottom at every width, and relabelling Reject to "Necessary only", which is what Reject already did. `cookieConsent` keeps its `'true'`/`'false'` values, so a returning visitor's choice still holds, and nothing loads before Accept. The bar has no scroll lock, backdrop, focus trap or `aria-modal`; it is a `role="region"` named "Cookie consent", rendered after `<main>` so the skip link stays the first Tab stop. It measures 87px of an 800px viewport at 1280 (11%), 141 of 1000 at 900 (14%), and 176 of 844 at 390 (21%). At 320 wide it reaches 245 of 568 (43%), the one size where it covers close to half the screen.

**The z-index plan failed on contact.** The first version put the bar at `z-[25]`, between page content (z-20 at most) and the overlays (nav z-30, newsletter and lightbox z-40, media modal z-50). Round 1 found the bar drawn over the ContentWidthMedia modal on `/advisory` and `/vimeo-demo`, because that modal renders inside `#content-container`, which is `position: relative; z-index: 1` (`app.css`). Its z-50 counts only inside that stacking context, so to the bar it is z-1. No z-index can sit under that modal and over the page at once. The bar now steps aside while any overlay holds the body scroll lock. It reads the lock's one visible effect, `body.style.overflowY === 'hidden'`, through a MutationObserver, because `appState`'s lock owners are deliberately non-reactive (its comment: reactive reads there made the nav and newsletter lock effects invalidate each other).

**A fixed bar hides the end of the page.** With nothing reserving space, the footer's phone, email and all five nav links sat under the bar at every width, and a link could take focus there (WCAG 2.4.11). While the bar is up, `html` gets `scroll-padding-bottom` and `body` gets `padding-bottom` equal to its measured height. The padding shows as black (the body's background), but only behind the bar.

**Round 2's nit fold caused round 3's defect, and the fix was a cut.** To stop the footer sliding under the half-faded bar after a choice (0.4 s, 245px at 320), round 2 tied the padding to the bar's actual rendering (`onintrostart` / `onoutroend`). That also released the padding while an overlay hid the bar, and under the scroll lock the browser clamped the scroll: a visitor at the bottom who opened the footer's newsletter and closed it came back to scrollY 5162 against a maximum of 5333 at 390, with the last footer link under the bar. Round 3 cut the release: the space is held while `showBar` is true, and only the fade-out hold remains (`showBar || barRendered`). Round 4 was clean.

**The tests had to learn the clock.** The first spec checked "the bar never takes focus" with one read when the bar became visible. A 50ms deferred focus grab passed or failed depending on CDP round-trip time, and this PR's first body wrongly said it "survives". The spec now runs the bar's 3 s timer on Playwright's fake clock and waits for the fade (Svelte's `fade` runs on the Web Animations API in real time, outside the fake clock; reading axe mid-fade gave a false colour-contrast violation). `locator.focus()` scrolls by itself, so it could not tell whether `scroll-padding` worked. The footer test now parks the last link under the bar, asserts that setup, Tabs to it, and checks it is clear. Fifteen named mutations all go red; they are tabled in #185 and #187. One is knowingly unpinned: reverting the fade-out hold alone passes, because nothing reads the padding mid-fade.

**What was abandoned.** The operator first added an aggregate consent tally ("shown", "accept", "necessary" per day, as a beacon to a same-origin `/api/notice` forwarded to maintenance's form-ingest), to land before the bar for "before" numbers. It was built and tested as #186, then stopped at about 3:55pm PT when he offered it to Carlo as an option instead. #186 closed unmerged; the branch `claude/sonder-consent-tally` keeps it. Reviving it needs the maintenance half too (a `_consentTally` branch in `form-ingest`, a `consent_tally` table, a cockpit section), which was never pushed. Until that is deployed, today's form-ingest would treat `{ "_consentTally": … }` as a form submission, so the site half must never land first. The tally's privacy line hit a gap: Sonder has no privacy policy page, though the newsletter, lightbox and RSVP sign-ups all promise one.

**Honest accounting.** The operator merged #185 at `c4fb77e` at 3:58pm PT while rounds 2 to 4 were still running. Those rounds' commits went in as #187. What reached `staging` first was round 1's fix, which rounds 2's behaviour and accessibility lenses had already passed. Netlify hosts were unreachable from the agent container for the first hour, so the first browser checks ran on a local production build; the later `staging` check ran on the deploy itself.

## 2026-12-17 — Reddoor's default privacy policy at /privacy, held as a draft for the lawyer and Carlo (#192, open)

Carlo asked at 11:58am PT for "the default privacy policy that you have for reddoor". The default is reddoor-starter's code-driven `/privacy` at `17bd9a9`, with the lawyer's three 12-10 edits. It is ported here word for word. Sonder is not a starter clone, so its values and service list are declared in `src/lib/privacy/policy.ts` instead of coming from `site-config.json` and the starter's build-time scan. The page is prerendered: as a server-rendered route it missed every `netlify.toml` header, and `frame-ancestors` among them, because those reach prerendered files only.

**The default did not fit, and the census kept growing.** Before building, I found that Sonder runs two trackers the default has no words for: the Meta Pixel and Google Ads `AW-17500681558` inside GTM-5FVCTMK7. The default's "nor do we knowingly provide it to anyone other than as described herein" would have been false. I asked, and the operator answered (a) at 3:19pm PT: write bullets in the default's own pattern, hold the page as DRAFT, and send the bullets to the lawyer. Review round 1 then found two more: Hotjar 6510906 (a GTM tag on every page) and the Google Maps embed on `/contact`, which is not behind consent. Round 2 read the vendors' own live settings, which neither I nor round 1 had done. The Pixel has Automatic Advanced Matching on (email, name, phone and more, hashed) and inferred button events, and the Meta bullet now says so. Round 2 also read Hotjar's flags (`recording_capture_keystrokes:true`, `anonymize_emails:false`) as "Hotjar records what visitors type", and I put that on the page. Round 3 read the recording module itself: `hj.privacy` masks every input unless the field carries `data-hj-allow`, and no field here does. The claim was a configuration view read as the behaviour, and the fix was a cut, not another patch. Four Sonder-only bullets now wait on the lawyer. Whether the Pixel should match that much is the client's call and is raised separately.

**Beliefs corrected on contact.** "The trackers are what the consent check logged" was wrong: the 12-16 live check counted hosts, and a GTM container hides what its tags do. The inventory now lives in a dated comment in `policy.ts`, and issue #193 asks for a test that catches an undeclared service. Svelte 5 trims the leading space inside an `{#if}` block, so the starter's form paragraph prints "with your **messageand** is used to confirm…". It is live on datadynamiq.com, 1836dig.com and mantislandscaping.com. This page uses an expression instead (`{' '}` fails `svelte/no-useless-mustaches`); the starter fix is its own task. Below 768px the nav is plain white with no blend mode and depends on each page's dark hero, so the light policy band hid it at 390. The page now opens on a dark band. The global `h1` turns white at 1024px and below, and the global `a` is 14px; both needed explicit overrides.

**Tests.** 19 unit tests in `src/routes/privacy/page.test.ts` (the starter's, ported, plus the Sonder bullets and the declared services), and `tests/smoke/privacy.spec.ts`. The consent-bar spec gained a link check, and `/privacy` joined `routes.ts`, which puts it under status, hydration and axe. Thirteen named mutations all went red; the table is in #192. Browser evidence at 1280, 900 and 390 is in the home base, under `briefs/2026-12-17-sonder-privacy-policy/images/`. It shows zero tracker requests before a choice and after "Necessary only", at every width.

**Left open.** The draft clears only when the lawyer approves the four bullets and Carlo confirms the legal name ("Gallery Sonder"? no California filing found under it) and the privacy email (info@gallerysonder.com is the only one published). Issue #194: a Prismic page with uid `privacy` would break every build. Netlify RUM, and Prismic's CDN and imgix, are not described by the fleet default; that is recorded for the operator.

## 2026-12-17 — /privacy review round 4: Hotjar does send drop-down choices (#192)

Round 4 reviewed only round 3's cut and found it right: Hotjar's `hj.privacy` masks every `INPUT` and `TEXTAREA` unless the field carries `data-hj-allow` (or `data-hj-whitelist`), and none here does. It also found what neither round 2's clause nor round 3's cut covered: the recording module's `behavior-data.selectChange` listens for `change` on every `select` and sends the chosen value with no privacy check, so the inquiry form's "What best describes you?" (`Lightbox.svelte`, `name="role"`) reaches Hotjar in clear. It is the site's only `<select>`. The Hotjar bullet now says "and the choices you make in the site's drop-down menus", which also mends the list round 3's cut had left without an "and". The test's negative check widened from "what you type" to typed, entered, keystroke, email and phone wordings. Two mutations went red: the drop-down clause removed (M14) and an "enter in its forms" claim added (M15). A first run of both passed green because Prettier had reflowed the lines and the `sed` never matched; the mutations were rerun as exact-string replacements that assert a single match. All findings were minors, so round 4 closed the review. The bullet's new words go to the lawyer with the other three.
