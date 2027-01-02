# DawgPlan: project info

Shared project context for AI coding agents. Codex reads this file directly; Claude Code reads it through the `@AGENTS.md` import in `CLAUDE.md`. Edit this file, not `CLAUDE.md`, when project facts change.

## What this is

A Chrome extension (Manifest V3) for University of Washington students. It runs on MyPlan only (`https://myplan.uw.edu/*`). On a course page it shows a card, always open under Course Overview. In search results it shows a course's card on hover, or under every course in Always mode. The card has:

1. **Average GPA**, the grade distribution chart (course pages) and the **Course Outcome Index** (COI), from DawgPath.
2. **Prerequisites** and **Prerequisite For**, from DawgPath's prerequisite map, each linking to its MyPlan course page.
3. **Lecture instructors** from MyPlan's course API, each with their **RateMyProfessor** rating.
4. **Notes**: the lectures' Time Schedule notes (e.g. "No Grads Period 1 (11/5/2026-11/22/2026)") from the same MyPlan API call.

Not built yet: instructor bios and personal websites (planned: link to their own site or the UW directory, later a short bio), and per-instructor GPA (DawgPath has none). Hovering a section row elsewhere only offers UW-site and directory search links.

Goal: help students pick sections without opening other tabs.

## Status

Personal, unpacked use. Built: service worker (cache, rate limits), RMP, DawgPath and MyPlan course-API clients, automatic DawgPath sign-in, name normalizer, hover, Always and course-page cards, and a popup to turn the extension off, switch the display mode, choose the card's sections and check the DawgPath sign-in. MyPlan course pages use real selectors; the search results list is still heuristic (see "Waiting on"). Live-page checks of recent work are tracked in [PLAN.md](PLAN.md).

## Working plan

[PLAN.md](PLAN.md) is the single working plan: stages, checklist, progress, next actions and a session log. This file holds project facts; PLAN.md holds where the work stands.

- When asked to "continue with PLAN.md", read it, then work on its next actions in order.
- Update PLAN.md only when the user tells you to (for example "update PLAN.md"), as its last section describes. Do not edit it on your own after finishing work.
- Keep one PLAN.md at the repo root; never create another plan file.

## Decisions (agreed 2026-12-09)

- **Target page:** MyPlan (`https://myplan.uw.edu/`) first. Others later.
- **Stack:** TypeScript + Vite with `@crxjs/vite-plugin`, Vitest for tests. No UI framework.
- **GPA source:** DawgPath (linked from each course in MyPlan search). Fetched by the service worker using the student's existing UW session cookies; the extension never handles credentials. Per-course first; per-instructor only if DawgPath exposes it.
- **RateMyProfessor:** fetch ratings from the unofficial GraphQL endpoint, cached and rate-limited.
- **Bio v1:** link-out only (UW directory + web search). Real bios later.
- **Distribution:** personal / unpacked first. Chrome Web Store decided later; revisit RMP risk then.

## Waiting on

- Saved MyPlan course search results HTML, personal info stripped, for `test/fixtures/`. Detection there is still the text heuristic. Search rows have no instructors; those are on course pages.

## Target pages (verify before relying on them)

- UW registration: `https://register.uw.edu/` (later, not built; unsure of the exact current URL structure, inspect the live page before writing selectors)
- MyPlan: `https://myplan.uw.edu/` (primary target)
- UW Time Schedule: `https://www.washington.edu/students/timeschd/` (later, not built; it needs a UW login, and the notes we show already come through MyPlan's API)

These pages require UW NetID login. Agents cannot log in on the user's behalf. Content-script selectors must be developed from DOM the user supplies (saved HTML, screenshots, or devtools output) or from the user's own browser session.

## Architecture

- **Manifest V3**, content script injected on MyPlan only (`https://myplan.uw.edu/*`; narrow `matches`, no `<all_urls>`).
- **Content script**: detects selected/hovered course rows (MutationObserver, since registration UIs are often SPA-like), extracts course code (e.g. `CSE 143`) and instructor name, requests data from the service worker, renders a panel.
- **Service worker (background)**: owns all cross-origin fetches, caching (`chrome.storage.local` with TTL), and rate limiting. Content scripts should not fetch third-party origins directly.
- **Popup**: on/off, display mode, card section checkboxes and DawgPath sign-in status (built). Clearing the cache is not built.
- TypeScript + Vite (`@crxjs/vite-plugin`). No framework unless the panel UI grows.

## Data sources (all need verification)

| Data | Candidate source | Notes |
|---|---|---|
| Average GPA | DawgPath `GET https://dawgpath.uw.edu/api/v1/courses/details/<COURSE>` (e.g. `CSE%20331`) | Requires NetID session cookies. `gpa_distro` is a list of `{count, gpa}` where `gpa` is the grade times ten as a string (`"0"`..`"40"`); average is the count-weighted mean. `coi_data.course_coi` is the Course Outcome Index (-5..5, negative means fewer students earned credit than predicted); `curric_coi` is shown as the department average (inferred from the name, unconfirmed). `course_level_coi` and `percent_in_range` are not used yet. `prereq_graph.x` is DawgPath's prerequisite map as pandas-style columns keyed by row: `edges.from`/`edges.to` hold course codes (from = prerequisite, to = the course requiring it), `nodes.department_abbrev`/`course_number`/`course_title` give titles; the card lists `from` courses as Prerequisites and `to` courses as "Prerequisite for", like DawgPath's list view, each linking to its MyPlan page (`#/courses/<CODE>` on the current MyPlan path, new tab; the "+N more" link goes to DawgPath) (shape from `uw-it-aca/pathways`, not yet seen in a live response; the trimmed fixture lacks it). `prereq_string` is not used (MyPlan already shows it). Per-course only, no per-instructor data in this endpoint. Fixture: `test/fixtures/dawgpath-cse331.json` (trimmed). Signed out, the API 302s to `/saml/login`, then to `idp.u.washington.edu`; `X-Frame-Options: DENY`, so sign-in cannot be embedded in MyPlan. |
| Lecture instructors (search results) | MyPlan's course API `GET https://course-app-api.planning.sis.uw.edu/api/courses/<COURSE>/details` | Needs the MyPlan session cookies (401 `{"next":"disco"}` otherwise; CORS allows `https://myplan.uw.edu` with credentials). Called without `courseId`; unverified whether the API needs it when signed in. Only `primary` offerings' `allInstructors`/`instructor`, section codes and `timeScheduleGeneratedComments` (the Time Schedule's Notes, e.g. "No Grads Period 1 (11/5/2026-11/22/2026)", shown as "Notes" under the COI; notes on only some lectures are grouped under one "Lecture A" / "Lectures B, C" label per group, after the notes that cover every lecture; the notes together are cut to 3 lines with a "View more" button shown only when something is cut off, the expanded state is kept across redraws of the same card) are kept; the response also has `plannedCourseSummary` (the student's plan), which must never be stored. Fixtures: `test/fixtures/myplan-api-math124.json`, `myplan-api-cse163.json` (trimmed). |
| RateMyProfessor | RMP's unofficial GraphQL endpoint (`ratemyprofessors.com/graphql`) | No official public API. It is undocumented and may change or block requests. Called from the service worker only. User accepted the risk for personal use. |
| Instructor bio / website | Link-out only for v1 | UW directory search + web search links. Curated or scraped bios are a later version. |

Name matching is a core problem: registration shows "LAST,FIRST M" style names, while RMP and department pages differ. Build a normalizer and a manual override map (`data/instructor-overrides.json`) rather than trusting fuzzy matches silently. Show "no match" instead of a wrong professor.

Overrides: keys in `data/instructor-overrides.json` under `"rmp"` are the folded `"first last"` key from `parseInstructorName` (e.g. `"stuart reges"`). Value is the RMP legacy id (the number in the professor URL) to pin a match, or `null` to force "no match".

## Code layout

- `src/background/`: service worker. `index.ts` routes messages, `cache.ts` (TTL cache over `chrome.storage.local`, in-flight dedupe, rate limiter), `rmp.ts` (GraphQL client, UW Seattle school id `1530`), `gpa.ts` (DawgPath client: GPA, COI and the prerequisite map from one request, cache key `gpa:v4:`; signed-out sessions show "Sign in to DawgPath"), `sections.ts` (MyPlan course API: lecture instructors grouped by name, and the lectures' notes, cached 1 day, cache key `sections:v2:`), `signin.ts` (sign-in: opens DawgPath's SAML login in a tab next to MyPlan and switches to it at once (it only flashes by when UW SSO finishes on its own), then closes it and refocuses MyPlan once DawgPath answers. `card.ts` starts it by itself, once per card, the first time DawgPath answers "Sign in" (`auto: true`); if the student abandons it (tab closed, timeout), `index.ts` skips automatic attempts for 30 min via `chrome.storage.session` and the button stays).
- `src/content/`: `index.ts` (reads the settings and starts the modes, or stops every card while the extension is switched off; hover always runs except on course pages, Always mode adds cards on top, and the course-page card runs in both modes), `hover.ts` (one card under the row the pointer rests on; delegated listeners. Its "Keep open" button pins the card: it turns inline under its row and stays until closed with ×, and hover goes on with a new card; pinned rows get no hover card. The academic year plan page, found by its "Academic Year" heading, has no "Keep open", nor do rows under a quarter page's "Registered Courses" heading), `always.ts` (Always mode: a card under every search-results course row, opened lazily by IntersectionObserver 600 px before the row is visible, new rows found by MutationObserver; course pages are left to `coursepage.ts`), `coursepage.ts` (course pages: the course card, with DawgPath GPA/COI and lecture instructors with RMP ratings, always open inline at the bottom of Course Overview, under its `<dl>` (after Overlapping Courses) next to the "Course Overview" `<h2>` in `.cdpCourseDetails`, course code from `main h1`; follows SPA navigation with a MutationObserver; no ×, it stays open; hover is off on these pages), `card.ts` (a card's lookups and state, shared by both modes), `layout.ts` (re-places all open cards together when rows move: ResizeObserver on the page, reads then writes), `myplan.ts` (course pages: reads course, section and instructor from `.cdpSectionsTable` (unused while hover is off there), one `<tbody>` per section, quiz sections inherit their lecture's instructor; fixture `test/fixtures/myplan-course-math124.html` keeps only `<main>` so no account info. Other pages: text heuristic), `panel.ts` + `panel.css` (Shadow DOM card built with `textContent` only, full row width, but at least 720 px (or the window's width) under narrow rows such as the DARS audit's, except on course pages; columns stack rather than overlap when space runs out. Hover mode: floats over the rows just below the hovered row, pushing nothing; if it would end below the window, the page scrolls down to fit it with a 320 ms ease-out, never pushing the hovered row off the top, sized once for a fully loaded card. Always mode: opens inline, pushing the rows below down. If the row has a colored left bar (the quarter page's course rows), inline cards carry it down their side. In Schedule Builder's calendar view (found by its weekday headers) the hover card hangs under the class block, over the calendar, with no "Keep open"; the rest of the calendar opens nothing. 200 ms fade/slide in, 140 ms out; animations off under `prefers-reduced-motion`), `inline.ts` (for inline cards, makes room under the row by growing its cells' `padding-bottom` (or the element's `margin-bottom`) via inline styles only, never inserting nodes into MyPlan's React DOM; when switching to a lower row it scrolls to keep that row under the cursor). Layout shifts fire `mouseover` under a still cursor, so `index.ts` ignores hovers until the mouse actually moves.
- `src/shared/`: message types, the name normalizer/matcher, and `settings.ts` (on/off, display mode `"hover" | "always"` and the card sections `gpa`, `prereqs`, `instructors`, `notes` in `chrome.storage.sync`, default on, hover and all sections; sections that are off are not looked up).
- `src/popup/`: toolbar popup, styled like MyPlan (its Open Sans and Encode Sans Condensed load from Google Fonts, as on MyPlan), to turn the extension off, switch the display mode and choose the card's sections (at least one stays checked); open MyPlan tabs switch live via `chrome.storage.onChanged`. It also shows whether DawgPath is signed in (`dawgpath-status`, not cached) with a Sign in button; a sign-in from there writes `signin:done-at` to `chrome.storage.local` so open tabs reload their cards.

## Conventions

- Match the style of surrounding code. Keep diffs small and focused.
- Least-privilege permissions in `manifest.json`: list exact host permissions, add only what is used.
- Never collect, store, or transmit NetID credentials or any student record data. The extension only reads the course code and instructor name from the page, plus the public course data MyPlan's API returns for that course (lecture instructors, section codes, notes); never the student's plan.
- Cache third-party responses; do not hammer RMP or grade sources on every hover.
- Show loading, empty, and error states in the panel. A failed lookup must not break the registration page.
- No telemetry.

## Testing and loading

- Load unpacked: `chrome://extensions` > Developer mode > Load unpacked > select the extension directory (or build output dir once a build step exists).
- Because the real pages sit behind login, keep saved DOM fixtures under `test/fixtures/` and unit test the parsing and name-matching logic against them.
- `npm install`, then `npm run build` and load `dist/` unpacked. `npm run dev` rebuilds on change.
- `npm test` runs Vitest. `npm run typecheck` runs `tsc --noEmit`.

## Open questions for the user

- When to move to the Chrome Web Store, and whether RMP fetching stays then.

