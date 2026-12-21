# Dawg Plan

A Chrome extension for University of Washington students that adds course and instructor info directly to [MyPlan](https://myplan.uw.edu/), so you can pick sections without opening other tabs.

## What it shows

A card with:

- **Average GPA** and **Course Outcome Index (COI)** from DawgPath
- **Prerequisites** and **Prerequisite For**, from DawgPath's prerequisite map, each linking to its MyPlan course page
- **Lecture instructors** for the course, each with their **RateMyProfessor** rating, difficulty and number of ratings
- **Notes** from the Time Schedule for the lectures, such as "No Grads Period 1 (11/5/2026-11/22/2026)"

### Where it appears

- **Course page** (after you open a course): the card is always open at the bottom of Course Overview, under Overlapping Courses. Hovering sections there opens nothing.
- **Search results**: hover a course to open its card. Click **Keep open** to pin it inline under the course, and keep hovering other courses. Or pick **Always** in the toolbar popup to show a card under every course.
- Cards match the color of their row and use MyPlan's fonts and link blue.

> Status: early build, personal/unpacked use. See [AGENTS.md](AGENTS.md) for the architecture, data sources, and open questions.

## Install

1. Clone this repo, then run `npm install` and `npm run build`.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` folder.
4. Sign in to MyPlan. If the card says "Sign in to DawgPath", click **Sign in**.
5. To show info under every search result instead of on hover, click the Dawg Plan toolbar button and pick **Always**.

After you reload the extension, refresh any open MyPlan tabs.

## Privacy

The extension reads the course code shown on the page. It does not read, store, or send your NetID, credentials, or registration records, and it has no telemetry. GPA and prerequisites come from DawgPath and lecture instructors from MyPlan's course data, both using your existing UW session cookies in the browser; the extension never sees your password and never stores your plan.

## Limitations

- RateMyProfessor has no official public API, so that integration may break without notice.
- Matching instructor names across UW and RMP is imperfect. Unmatched instructors are shown as "no match" rather than guessed.
- DawgPath data needs a UW sign-in, and courses without grade data show no GPA or prerequisites.
- No instructor bios yet.

## Development

TypeScript + Vite (`@crxjs/vite-plugin`), tested with Vitest.

```bash
npm run dev        # rebuild dist/ on change
npm test           # unit tests
npm run typecheck  # tsc --noEmit
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch and PR workflow. Project context for contributors and AI agents lives in [AGENTS.md](AGENTS.md).

## Disclaimer

Not affiliated with or endorsed by the University of Washington or RateMyProfessors.
