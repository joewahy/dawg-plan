# DawgPlan: work plan

The single working plan for this repo: stages, checklist, progress and next actions. Project facts (architecture, data sources, conventions) live in [AGENTS.md](AGENTS.md); this file tracks where the work stands.

**How to use it:** start a session with "continue with PLAN.md". The agent reads this file and picks up the next actions. It only changes this file when told to (see "Keeping this file current" at the bottom). Keep exactly one PLAN.md, at the repo root.

## Goal

A Chrome extension that shows UW students the average GPA, Course Outcome Index, prerequisites and instructor RateMyProfessor ratings right inside MyPlan, so they can pick sections without opening other tabs.

## Progress

**23 of 33 checklist items done (70%).** Stages 1, 2 and 4 are essentially complete; the open work is verification on live pages, fixtures, and later-stage features.

## Stages and checklist

### Stage 1: Foundation (done)

- [x] Manifest V3 extension with TypeScript, Vite (`@crxjs/vite-plugin`) and Vitest
- [x] Service worker owns all fetches, with TTL cache, in-flight dedupe and rate limiting
- [x] RateMyProfessor client with the name normalizer and override map
- [x] DawgPath client (GPA, COI) with one-click sign-in
- [x] Working-plan workflow: PLAN.md read at session start, updated only when asked (global rule and `AGENTS.md`)

### Stage 2: MyPlan integration (done)

- [x] Hover card on search results, scrolling the page so the card fits
- [x] Lecture instructors from MyPlan's course API
- [x] Display modes (On hover / Always) in the toolbar popup
- [x] "Keep open" pins a hover card inline under its row
- [x] Course pages: card always open under Course Overview, hover off there
- [x] Quiet shutdown after an extension reload (no "Extension context invalidated" errors)
- [x] Automatic DawgPath sign-in, switching to the sign-in tab at once
- [x] Card placement fixes: narrow rows, MyPlan popups, academic year plan, Registered Courses, Schedule Builder's calendar, rows with a left bar

### Stage 3: Data enrichments

- [x] Prerequisites and "Prerequisite For" from DawgPath's prerequisite map
- [x] Grade distribution chart on course pages (DawgPath `gpa_distro`, one bar per 0.1 grade)
- [x] The card's DawgPath link opens the course's own DawgPath page
- [ ] Check `prereq_graph` against a live DawgPath response and save a trimmed fixture
- [ ] Per-instructor GPA (blocked: DawgPath has no per-instructor data)
- [x] Lectures' Time Schedule notes on course cards, and prerequisites linking to MyPlan

### Stage 4: Design (done except live checks)

- [x] Card blends into MyPlan: its font, bold sentence-case labels, link blue
- [x] Looks: soft hover cards, MyPlan-section course card, row-matched backgrounds
- [x] Title-case labels, small "/ 5" beside ratings, "Instructor" for one instructor
- [x] Course cards in three columns (GPA and instructors, chart over COI, prerequisites); search-result cards share the columns so the gap under Average GPA does not depend on the COI
- [ ] Check on live MyPlan: course card lines up with MyPlan's headings; hover cards don't pick up a row-hover tint; the chart and the new column spacing look right
- [x] Popup: on/off switch, card section checkboxes, DawgPath status bar with Sign in, "DawgPlan" name set like MyPlan's wordmark
- [ ] Try the popup controls in the loaded extension, including signing in from the popup

### Stage 5: Fixtures and robustness

- [ ] Saved MyPlan search results HTML, personal info stripped (waiting on the user)
- [ ] Replace the search-results text heuristic with real selectors from that fixture

### Stage 6: Instructor bios (v2)

- [ ] Choose a source (curated or scraped), then show short bios and personal sites

### Stage 7: More UW pages

- [ ] Registration (`register.uw.edu`)
- [ ] UW Time Schedule

### Stage 8: Release

- [x] Merge the README update (PR #11)
- [ ] Decide on the Chrome Web Store and whether RMP fetching stays

## Next actions

1. Build from `main`, reload the extension and try the popup: On/Off, the section checkboxes, and Sign in while signed out of DawgPath.
2. On live MyPlan: compare a course card's prerequisites with DawgPath's map, and check the course card's alignment, the chart, the column spacing and hover card colors (Stage 3 and 4 checks).
3. Save a live DawgPath details response with `prereq_graph`, trimmed, as a fixture.
4. Get the saved MyPlan search results HTML from the user, then replace the heuristic.
5. Pick the next feature stage: bios (6) or more UW pages (7).

## Session log

- 2026-12-20 to 2026-12-21: Merged PRs #7 to #10 (hover scroll-to-fit, reload guard, Keep open, course-page card, prerequisites, MyPlan styling, title-case labels). README rewritten and merged (#11). Created this plan (PR #12, merged).
- 2026-12-21: Plan updates now happen only when asked, not automatically (global `~/.claude/CLAUDE.md`, `AGENTS.md`, this file). Pushed as `docs/plan-on-request`.
- 2026-12-21: Opened PR #14: grade distribution chart on course pages, three-column course card (also used by search-result cards), DawgPath link goes to the course's page, cache key `gpa:v4:`. PR #13 (plan on request) merged. Chart and spacing not yet checked on live MyPlan.
- 2027-01-01: PRs #14 to #20 merged (grade chart, automatic sign-in, lecture notes, card placement fixes). Merged #21: popup on/off, section checkboxes, DawgPath status and the DawgPlan rename. The popup controls are not yet tried in the loaded extension.

## Keeping this file current

Only when asked ("update PLAN.md"), never automatically:

1. Tick the checklist items it completed, and add items for new work it uncovered.
2. Recompute the progress line (done / total items, rounded percent).
3. Rewrite "Next actions" so the top item is what to do next.
4. Add one dated line to the session log.

Before a major change or restructuring, commit or branch first so there is a clean point to return to.
