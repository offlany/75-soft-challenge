# 75 Soft Challenge

[![Validate and deploy GitHub Pages](https://github.com/offlany/75-soft-challenge/actions/workflows/pages.yml/badge.svg)](https://github.com/offlany/75-soft-challenge/actions/workflows/pages.yml)

A locally running, customizable 75-day challenge tracker and meal planner built with Next.js, React, TypeScript, and SQLite. The same client application can also be exported as a static GitHub Pages site with browser-only persistence.

> **Live Demo:** [GitHub Pages](https://offlany.github.io/75-soft-challenge/)

The application interface is available in Hungarian and English. On first load it detects the browser language, and the language switcher stores the user's choice in browser storage without changing challenge data.

## Project overview

The project demonstrates a small full-stack-to-static migration:

- Local development uses a Next.js App Router page and a SQLite-backed state API.
- The GitHub Pages build uses the same React application and calculation logic, but replaces the server persistence path with IndexedDB and a `localStorage` fallback.
- The static build does not include the local SQLite API route, does not require Node.js at runtime, and does not send user data to a remote application server.

## Implemented features

| Area | Implementation status |
| --- | --- |
| Challenge setup | Custom start date, water target, active habits, custom habits, rest day, skip rules, and progress-picture interval; tracking follows local calendar days |
| Daily tracking | Movement, reading, water, mindful eating, self-care, alcohol notes, rest days, and free-form notes |
| Calendar | Interactive month calendar with challenge days, planned meals, and scheduled progress-picture events |
| Progress pictures | Scheduled dates plus local image upload stored in the application state |
| Recipes | 30 built-in recipes, search, category filtering, safe custom recipe creation/editing, favorites, preparation metadata, and ordered instructions |
| Meal planning | Weekly breakfast/lunch/dinner assignments backed by cooking batches and serving limits |
| Grocery lists | Selected-week ingredient aggregation with leftover portions, pantry/purchased status, and editable manual items |
| Data portability | Versioned JSON export/import with runtime validation, reference checks, size limits, and confirmation before replacement |
| Persistence | Local SQLite in server mode; IndexedDB with `localStorage` fallback in static mode; language preference is stored separately |
| Localization | Centralized HU/EN translations, locale-aware dates and numbers, and display-only localization for all 30 built-in recipes |

## Technology

- Next.js 15 App Router
- React 19
- TypeScript
- Node.js built-in `node:sqlite` API for local server mode
- SQLite for local server-side state
- IndexedDB and `localStorage` fallback for the static browser build
- Vitest for calculation and persistence tests
- Tailwind CSS v4 PostCSS integration and custom CSS styling
- GitHub Actions, GitHub Pages, and the official Pages artifact/deployment actions

## Requirements

- Node.js 24 or newer
- npm

Node 24 is recommended because the local application uses the built-in `node:sqlite` module. No external database server is required.

## Run locally

```bash
npm ci
npm run dev
```

Open `http://localhost:3000` in a browser. The SQLite database is created automatically under `data/75-soft.sqlite` on first server start.

Useful local checks:

```bash
npm run test
npm run lint
npm run build
```

Set `SOFT_DATA_DIR` to store the SQLite file outside the repository, for example:

```bash
SOFT_DATA_DIR="$PWD/.local-data" npm run dev
```

## GitHub Pages static build

The repository includes [`.github/workflows/pages.yml`](.github/workflows/pages.yml). It validates pull requests and, after an approved merge to `main`, builds and deploys the static artifact using the official GitHub Pages actions.

Build the Pages artifact locally with:

```bash
npm run build:pages
```

This command temporarily excludes the local SQLite API route while Next.js creates the export, then restores the route before exiting. The exported application starts with a clean onboarding screen and stores each visitor's setup and progress in browser storage. The local source remains available for `npm run dev` and `npm run build`. The exported application is configured for the repository subpath `/75-soft-challenge/`, supports trailing-slash direct loading, and uses browser persistence.

### Safe browser-only Pages smoke test

To test the static behavior without touching the local SQLite database or a real Firebase project, build from a clean copy that contains no `.env.local` secrets:

```bash
TEST_DIR=$(mktemp -d /private/tmp/75-soft-pages-test.XXXXXX)
git archive --format=tar HEAD | tar -x -C "$TEST_DIR"
cd "$TEST_DIR"
cp .env.example .env.local
npm ci
npm run build:pages
SERVER_DIR=$(mktemp -d /private/tmp/75-soft-pages-server.XXXXXX)
mkdir -p "$SERVER_DIR/75-soft-challenge"
cp -R out/. "$SERVER_DIR/75-soft-challenge/"
python3 -m http.server 4173 --directory "$SERVER_DIR"
```

Open `http://127.0.0.1:4173/75-soft-challenge/` in two separate private browser profiles or separate browser instances. Complete guest onboarding in both; their IndexedDB and localStorage are independent. Do not add production Firebase values to this copy and do not use Google sign-in in this smoke test. Test cloud synchronization only against a dedicated Firebase emulator/project with test accounts and disposable data.

### Language and recipe data

The HU/EN switcher is available in the top bar and on onboarding. Built-in recipes keep their stable IDs and Hungarian source data; English names, categories, ingredients, descriptions, and instructions are applied as a display layer. Custom recipes and user-entered text are never overwritten by a language change. Dates and numbers use the active locale while quantities remain metric.

The deployed URL is:

```text
https://offlany.github.io/75-soft-challenge/
```

### Optional Google sign-in and cloud sync

The Pages app remains fully usable in guest mode with IndexedDB. An optional Firebase configuration enables Google sign-in, user-scoped Firestore synchronization, offline Firestore caching, and an explicit local/cloud migration flow. Progress-picture image data remains browser-local; only its date and note are synchronized. See [`FIREBASE_SETUP.md`](FIREBASE_SETUP.md) for Firebase setup, GitHub Actions secrets, security rules, and emulator tests.

On a new browser, choose **Continue with Google** and use the same account as on your other device. Being signed into Chrome does not sign you into the app. If a managed browser blocks the popup or required storage, retry with popups allowed or use another browser profile. During setup, **Back to sign-in options** returns to the welcome screen without starting a challenge.

### Holiday mode

In Settings, add a holiday period for one day or a range within the 75-day challenge. Leave any goal field blank to keep its normal target. Reading still counts by either pages or minutes. Holiday goals apply on the selected dates only; a weekly rest day still takes precedence. Holiday periods are included in browser storage, Firestore, and JSON backups.


## Persistence and data flow

```mermaid
flowchart LR
  UI[React client application] --> Mode{Runtime mode}
  Mode -->|Local development| API[Next.js state API]
  API --> SQLite[(Local SQLite file)]
  Mode -->|GitHub Pages static export| IDB[(Browser IndexedDB)]
  IDB --> Fallback[localStorage fallback]
  UI -->|Optional signed-in mode| Cloud[User-scoped Firestore]
  UI --> JSON[JSON import / export]
```

The browser build keeps state in the current browser profile. Clearing site data, using a private browsing session, or changing browsers can remove access to that state, so use the JSON export for backups. If browser storage is unavailable, the interface shows a visible save error instead of displaying a misleading successful-save status.

## Development / testing data

The starter recipes and displayed text are generic synthetic content included to make the application reviewable without personal data. A new visitor still completes onboarding before the challenge becomes active; the starter recipes are available as an empty library, not as logged activity. They are not a production meal database and are not presented as medical or nutritional advice.

## Data and privacy

This repository intentionally excludes the original local database, progress pictures, exported JSON, and personal logs. The app can store habit, wellness-adjacent, and image data locally, so treat generated SQLite files, browser storage, and exports as private user data.

The local API has no authentication, encryption, or multi-user separation. Run it on a trusted machine and do not expose it to an untrusted network without adding an appropriate access-control layer. Optional signed-in mode uses Firebase Authentication and user-scoped Firestore rules; it does not upload progress-picture image data.

The GitHub Pages build is static and does not provide a shared backend by itself. Without Firebase configuration, each visitor has an independent browser-local state. With Firebase configuration and Google sign-in, the signed-in user's structured challenge data can synchronize across trusted devices.

## Limitations

- The local mode requires Node.js 24 because of the built-in `node:sqlite` API.
- GitHub Pages cannot run the local SQLite API, so the static build uses browser storage instead.
- Browser storage quotas and private-browsing restrictions can limit the size or lifetime of progress-image data; Firebase's offline cache should only be used on a trusted device.
- Imported JSON uses a versioned envelope and rejects invalid values, duplicate IDs, dangling recipe/batch references, and oversized files.
- The Pages workflow must be enabled in the repository settings with GitHub Actions as the Pages source before the first deployment.
- Language detection falls back to English for non-Hungarian browser languages; the explicit HU/EN preference is stored in browser-local storage.

## License

The original application source code and repository documentation are licensed under the MIT License. See [LICENSE](LICENSE).

Third-party packages, including Next.js, React, Lucide, TypeScript, Tailwind CSS, Vitest, and their transitive dependencies, retain their own licenses. The MIT License for this repository does not relicense those packages, GitHub services, browser APIs, user-entered local data, images, exports, or generated SQLite files.
