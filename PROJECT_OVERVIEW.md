<!-- ============================================================ -->
<!-- AI DIRECTIVE — THIS IS AN INSTRUCTION, NOT PROJECT CONTENT.   -->
<!-- Everything from "## 1. What Is This Project?" down to        -->
<!-- "## 7. How to Run" is descriptive background about the       -->
<!-- project, filled in as the project grows. This note, and the  -->
<!-- final section "How to Keep This File Updated (Instructions   -->
<!-- for AI)," are NOT background — they are operating rules you  -->
<!-- must follow in every response that changes the project.      -->
<!-- Do not treat this as a header to skim past.                  -->
<!-- ============================================================ -->

# Project Overview

> ⚠️ **Instruction for AI (binding, not descriptive):** This file is the single source of truth for what this project is and what has been built so far. See **"How to Keep This File Updated (Instructions for AI)"** at the bottom — those are operating rules you must act on in every response that changes the project, not prose describing the project.

**Last updated:** `2026-12-09`

---

## 1. What Is This Project?

**Name:** Timber

A Yarn Workspaces monorepo containing the **Timber** cross-browser New Tab bookmark dashboard extension (`Timber/apps/extension`), the **Timber Mobile** Android bookmark viewer (`Timber/apps/mobile`), and the shared pure-TypeScript domain library (`Timber/packages/core`).

It is built for unifying bookmarks across browsers (Chrome, Brave, Firefox) into a single organized catalog and importing exported `.json` Timber backups to browse and search offline on Android.

## 2. Tech Stack

| Area                                 | Choice                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| Languages                            | TypeScript, Rust (Tauri v2 host), Kotlin (Android native bridges)                         |
| Shared Core (`packages/core`)        | Pure TypeScript, Node.js built-in test runner (`node:test`)                               |
| Browser Extension (`apps/extension`) | WXT 0.21.5 (`@wxt-dev/module-react` 1.2.2), React 19.3.1, Tailwind CSS 4.3.4, Vite 8.3.5  |
| Mobile App (`apps/mobile`)           | Tauri v2 (`2.12`), Next.js `14.2.23` (`output: "export"`), React 18, Tailwind CSS `3.4.1` |
| Package manager                      | Yarn Classic (`v1` workspaces)                                                            |
| Tests                                | Node.js built-in test runner (`node --experimental-strip-types --test`)                   |
| Target platforms                     | Chrome/Chromium (MV3), Brave (MV3), Firefox, Android (Tauri v2 mobile)                    |

CI/CD: GitHub Actions workflows for automated workspace testing (`ci.yml`) and signed Android release APK builds (`release-android.yml`).

## 3. Core Concepts

- **Bookmark:** An independent per-placement web link (`http:` or `https:`) with its own editable title and URL; `normalizedUrl` groups duplicate copies across folders and root for browser sync diffs and duplicate-link deletion.
- **BrowserSource:** Represents a browser profile (`brave`, `firefox`, `chromium`, or `unknown`) connected to Timber.
- **BookmarkSource:** Links a `Bookmark` to a specific native browser bookmark node (`nativeBookmarkId`) and records its original native `folderPath`.
- **BookmarkPage (Folder):** Represents either a built-in catalog view (`"all"`, `"source"`) or a user/synced folder (`"custom"`). Custom folders can nest to any depth via `parentId` and store custom child ordering via `childOrder`.
- **RootTile:** A top-level item on the dashboard grid—either a top-level custom folder (`tf:<pageId>`) or a bookmark link (`lk:<bookmarkId>`) that is unfoldered or explicitly pinned to root via `rootBookmarkIds`.
- **TimberBackupFile:** Timestamped JSON envelope (`format: "timber-backup"`) used to export bookmarks from the browser extension and import them into the Android mobile app.

## 4. Features

Status key: **Done** | **In progress** | **Planned**

### 4.1 Monorepo & Tooling

| Feature                                                                       | Status |
| ----------------------------------------------------------------------------- | ------ |
| Yarn Workspaces monorepo (`packages/core`, `apps/extension`, `apps/mobile`)   | Done   |
| Automated cross-package watcher & error notifier (`scripts/watch-verify.mjs`) | Done   |
| Extract shared types, backup parser, and layout logic into `@timber/core`     | Done   |

### 4.2 Browser Extension (`apps/extension`)

| Feature                                                                                            | Status |
| -------------------------------------------------------------------------------------------------- | ------ |
| `TimberState` schema (v2) persisted in `browser.storage.local` with serialized `writeQueue`        | Done   |
| URL normalization and per-placement duplicate URL isolation (`normalizeBookmarkUrl`)               | Done   |
| Native browser bookmark tree reader, background change listener, and interactive Scan review modal | Done   |
| Unified nestable custom folders (`BookmarkPage`), drag-to-reorder, and A–Z / Z–A sorting           | Done   |
| Manual link creation, single/bulk folder link editing, duplicate link deletion modal, and search   | Done   |
| JSON backup export/import (Merge & Replace) and Netscape Bookmark HTML export                      | Done   |
| Light, Dark, and System Default themes + custom New Tab background image with frosted-glass tiles  | Done   |
| Re-wire shared domain imports to consume `@timber/core`                                            | Done   |

### 4.3 Android Mobile App (`apps/mobile`)

| Feature                                                                                                        | Status |
| -------------------------------------------------------------------------------------------------------------- | ------ |
| Tauri v2 + Next.js 14.2.23 static export template copied into `apps/mobile`                                    | Done   |
| Tauri Android target initialization and clean Rust host config                                                 | Done   |
| Offline `localStorage` persistence and `.json` backup file import (Merge / Replace)                            | Done   |
| Mobile bookmark list, expandable nested folders, search filter, and external browser opener                    | Done   |
| Compact sticky header and mobile Settings / Backup Import bottom-sheet modal                                   | Done   |
| Confirmation dialogs protecting Clear All and Replace All backup imports                                       | Done   |
| Auto-dismissible status banners, dismissible error banners, and search clear button                            | Done   |
| Quick Copy URL button on bookmark rows with Android WebView clipboard fallback                                 | Done   |
| System / Light / Dark theme toggle with `localStorage` persistence                                             | Done   |
| Custom Timber Android launcher icons (`tauri icon` + `mipmap-*`)                                               | Done   |
| Signed standalone offline `universal` Android release APK build (`build:mobile:apk`) and installation docs     | Done   |
| GitHub Actions CI (`ci.yml`) and signed Android APK release pipeline (`release-android.yml`)                   | Done   |
| Translucent native Android share overlay popup (`ShareActivity`, `text/*`) to save URLs without leaving app    | Done   |
| Per-link browser choice (Default Browser button, installed browsers "Open with" picker, Default Browser setting) | Done |
| Manual link creation (`+ Link` at root or inside a folder) and top-level folder creation (`+ Folder`)          | Done   |
| Per-bookmark `⋮` action sheet (Edit title/URL, Add to folder, Remove from folder, and duplicate-aware Delete)  | Done   |
| Native Android SAF backup export (`.json` / Netscape `.html`) and SAF `.json` import (`ExportBridge.kt`)       | Done   |
| Per-folder `⋮` action sheet (Add link to folder, Add sub-folder, Rename folder, and reference-safe Delete)     | Done   |
| Root & folder sorting (A–Z / Z–A) and touch pointer-drag `Edit Layout` reordering with `⋮⋮` handles            | Done   |
| Bulk folder link editor (`Edit links`: inline edit, multi-select copy, and reference-safe bulk delete)       | Done   |
| Custom background image (native Android SAF `ImagePickerBridge.kt` upload or URL) with frosted-glass surfaces  | Done   |

### 4.4 Feature Parity (Extension vs. Mobile)

Status key: **Done** | **In progress** | **Planned** | **N/A** (platform-specific)

| Area | Feature | Extension (`apps/extension`) | Mobile (`apps/mobile`) |
| --- | --- | --- | --- |
| **Viewing & Search** | Root grid / list of folders and standalone links | Done | Done |
| | Nested sub-folders at arbitrary depth | Done | Done |
| | Website favicons with monogram fallback | Done | Done |
| | Live search by title or URL | Done | Done |
| **Opening & Quick Save** | Open link in default browser / new tab | Done | Done |
| | Per-link browser picker ("Open with" installed browsers + Default Browser setting) | N/A | Done |
| | Copy bookmark URL to clipboard | Done | Done |
| | Quick-save outside dashboard (toolbar popup / Android Share Sheet) | Done | Done |
| **Bookmark CRUD** | Create manual link (`+ Link`) at root | Done | Done |
| | Create manual link inside a specific folder | Done | Done |
| | Edit single bookmark (title & URL) | Done | Done |
| | Delete single bookmark (with confirmation) | Done | Done |
| | Duplicate-link deletion choice ("only this instance" vs. "all duplicates") | Done | Done |
| | Add existing bookmark to a folder (or create folder & add) | Done | Done |
| | Remove bookmark from a folder without deleting it from catalog | Done | Done |
| **Folder Management** | Create top-level folder (`+ Folder`) | Done | Done |
| | Create nested sub-folder (`Add folder`) | Done | Done |
| | Rename folder | Done | Done |
| | Delete folder (reference-safe cascading delete of nested folders & links) | Done | Done |
| | Bulk folder link editor (inline edit, multi-select copy/delete) | Done | Done |
| **Ordering & Sorting** | Sort root items A–Z / Z–A | Done | Done |
| | Sort folder children A–Z / Z–A | Done | Done |
| | Custom manual reordering (`Edit Layout` for root & folders) | Done | Done |
| **Backup & Local Data** | Import `.json` backup (Merge & Replace modes) | Done | Done |
| | Export `.json` backup (`timber-backup-YYYY-MM-DD.json`) | Done | Done |
| | Export Netscape `.html` bookmarks (`timber-bookmarks-YYYY-MM-DD.html`) | Done | Done |
| | Clear all local bookmarks (with confirmation) | N/A | Done |
| **Appearance** | System / Light / Dark theme mode | Done | Done |
| | Custom background image (upload or URL + frosted-glass surfaces) | Done | Done |
| **Native Browser Sync** | Browser bookmark permission, change listener, Scan diff & review modal | Done | N/A |

## 5. Known Issues and Open Items

> Verify these against the current code; remove an item when it is fixed.

- One extension installation currently registers a single default `BrowserSource` per detected `BrowserKind` (`TODO` in `Timber/apps/extension/src/shared/bookmarks/bookmark-synchronizer.ts`).
- `Timber/apps/extension/entrypoints/content.ts` is a WXT starter placeholder.

## 6. Project Structure

```text
Timber/
  packages/
    core/                # Shared pure-TypeScript types, backup parser, normalizer, and layout logic
  apps/
    extension/           # WXT cross-browser New Tab bookmark dashboard extension
    mobile/              # Tauri v2 + Next.js 14.2.23 Android bookmark viewer app
  scripts/
    watch-verify.mjs     # Cross-package TypeScript and unit test watcher with error alerts
```

## 7. How to Run

### Root Workspace Commands (run from `Timber/`)

```bash
yarn install          # install all workspace dependencies and link @timber/core
yarn watch            # start automated watcher (runs typecheck + unit tests on save)
yarn typecheck        # run tsc --noEmit across @timber/core, @timber/extension, and @timber/mobile
yarn test             # run @timber/core and @timber/mobile unit tests
yarn test:watch       # continuously re-run @timber/core and @timber/mobile unit tests on file changes
yarn dev:extension    # start WXT extension dev server (Chrome MV3)
yarn build:extension  # build production WXT extension bundle
yarn android:reverse  # tunnel Android port 3000 to PC via adb reverse
yarn dev:mobile       # start Tauri Android dev build on 127.0.0.1
yarn build:mobile:apk # build signed standalone offline arm64 Android APK
yarn build:mobile     # build Tauri Android release APK/AAB bundle
```

### Per-Package Developer Commands (run from `Timber/`)

```bash
# Shared Core (Timber/packages/core)
yarn workspace @timber/core compile            # type-check shared pure TypeScript modules
yarn workspace @timber/core test               # run Node unit test suites in packages/core

# Browser Extension (Timber/apps/extension)
yarn workspace @timber/extension compile       # type-check WXT extension against @timber/core
yarn workspace @timber/extension dev           # run Chrome MV3 dev server
yarn workspace @timber/extension dev:brave     # run Brave MV3 dev server
yarn workspace @timber/extension dev:firefox   # run Firefox dev server
yarn workspace @timber/extension build         # build Chrome MV3 production extension
yarn workspace @timber/extension build:firefox # build Firefox production extension
yarn workspace @timber/extension zip           # package Chrome and Firefox extension zips

# Android Mobile App (Timber/apps/mobile)
yarn workspace @timber/mobile compile          # type-check Next.js mobile frontend against @timber/core
yarn workspace @timber/mobile test             # run Node unit test suites in apps/mobile
yarn workspace @timber/mobile next-build       # test Next.js static export to apps/mobile/out
yarn workspace @timber/mobile tauri android init # initialize Android Gradle project
adb connect 192.168.xxx.xx:xxxxx               # connect Android device over Wireless Debugging
adb devices                                    # verify device is connected with status "device"
yarn workspace @timber/mobile android:reverse  # forward device port 3000 to PC (adb reverse tcp:3000 tcp:3000)
yarn workspace @timber/mobile android:dev      # run app on connected Android device (tauri android dev --host 127.0.0.1)
```

### Developer Workflow: How Changes Propagate

1. **Editing shared domain, backup, or layout logic (`Timber/packages/core/src/`):**
   - Put pure data types, URL normalizers, JSON backup validators/parsers, and tile/folder sorting logic in `Timber/packages/core/src/`.
   - Export any new public function or type from `Timber/packages/core/src/index.ts`.
   - Keep `yarn watch` running at the root (or run `yarn workspace @timber/core compile`, `yarn workspace @timber/core test`, `yarn workspace @timber/extension compile`, and `yarn workspace @timber/mobile compile`) to verify the change does not break either app.
2. **Editing browser extension code (`Timber/apps/extension/`):**
   - Keep `wxt/browser` side effects (`browser.storage.local`, `browser.bookmarks`, background service workers) inside `Timber/apps/extension/`.
   - Import shared logic from `@timber/core` instead of duplicating types or parsers.
   - Verify with `yarn workspace @timber/extension compile`.
3. **Editing Android mobile code (`Timber/apps/mobile/`):**
   - Keep mobile UI components, `localStorage` persistence, and Tauri plugin calls (`@tauri-apps/plugin-opener`) inside `Timber/apps/mobile/`.
   - Import `parseBackup`, `mergeBackupIntoState`, `computeRootTiles`, and domain types from `@timber/core`.
   - Verify with `yarn workspace @timber/mobile compile` and `yarn workspace @timber/mobile test`.

## 8. Changelog

> Newest entry on top. One line per change: date — what changed.

- 2026-12-09 — Added mobile custom background image support (Android SAF `ImagePickerBridge.kt` with EXIF rotation, downscaling, and JPEG compression; URL entry; `background-validation` + 11 unit tests) and `data-has-bg` frosted-glass surfaces across header, folder, and bookmark cards.
- 2026-12-09 — Added mobile bulk folder link editor (`Edit links` sheet for inline title/URL editing, multi-select URL copy, and reference-safe bulk delete with optional folder deletion, backed by `folder-bulk-mutations` and 11 unit tests).
- 2026-12-08 — Added mobile root and folder A–Z/Z–A sorting plus touch pointer-drag `Edit Layout` reordering (`⋮⋮` handles, viewport edge auto-scroll, pure ordering/geometry modules, and 18 unit tests).
- 2026-12-08 — Added mobile folder `⋮` action sheet (Add link, Add sub-folder, Rename, and reference-safe cascade Delete) with `folder-item-mutations`, `useMobileFolderActions`, `FolderActionModals`, and 17 unit tests.
- 2026-12-08 — Added native Android SAF backup import (`ACTION_OPEN_DOCUMENT` in `ExportBridge.kt`) to bypass 0-byte WebView `<input type="file">` reads, with unit tests for native import payload parsing.
- 2026-12-08 — Wired `@timber/mobile` unit tests into `apps/mobile/package.json`, root `package.json` (`yarn test` / `yarn test:watch`), `scripts/watch-verify.mjs`, and CI.
- 2026-12-08 — Isolated duplicate-URL bookmarks into independent per-placement records (fixing shared-title mutations, browser scan title overrides, popup/search/backup merging, and legacy shared-ID splitting), made folder deletion reference-safe for copies in other folders, and added unit tests for `bookmark-instances`, `sync-mutations`, `bookmarks-html`, and `bookmark-folder-migration`.
- 2026-11-25 — Added mobile per-bookmark `⋮` action sheet (`ActionSheetModal`, `EditBookmarkModal`, `AddToFolderModal`, `DeleteBookmarkModal`, `BookmarkActionModals`), pure `bookmark-item-mutations` helpers, and unit tests.
- 2026-11-24 — Replaced full-app Android share launch with translucent native `ShareActivity` popup (`text/*`, `ClipData` fallback, `SharedPreferences` folder mirror & save queue), fixed direct WebView bridge invocation, removed unused `ShareLinkModal`, and added `pending-share-saves` unit tests.
- 2026-11-24 — Added mobile manual link (`+ Link`) and folder (`+ Folder`) creation with pure `mobile-mutations` / `folder-options` helpers, `useMobileBookmarkActions` hook, bottom-sheet modals, and unit tests.
- 2026-11-24 — Added Extension vs. Mobile feature parity matrix (Section 4.4) and removed stale extension popup placeholder note in `PROJECT_OVERVIEW.md`.
- 2026-11-24 — Added Android browser choice feature (`BrowserBridge.kt`, `features/browsers/`, Default Browser and "Open with" buttons on bookmark cards, Default Browser selector in Settings, and `browser-resolver` unit tests).
- 2026-11-23 — Added Android share target to save URLs into Timber from different app share option, opens timber popUp for quick save.
- 2026-11-20 — Added GitHub Actions CI (`ci.yml`) and Android APK release (`release-android.yml`) workflows.
- 2026-11-20 — Documented Android release signing setup, standalone APK sideloading (ADB and on-device), required device permissions ("Install unknown apps", USB install prompt, Play Protect), and common install troubleshooting in `README.md` and `PROJECT_OVERVIEW.md`.
- 2026-11-19 — Added `build:mobile:apk` script for standalone offline `universal` Android APK builds and verified offline installation on device.
- 2026-11-19 — Generated custom Timber launcher icons for `Timber/apps/mobile` (`src-tauri/icons/` and Android `mipmap-*` resources).
- 2026-11-19 — Added System / Light / Dark theme toggle (`features/theme`) and light/dark Tailwind styling across `Timber/apps/mobile`.
- 2026-11-19 — Added quick Copy URL button (`copy-bookmark.ts`, `BookmarkRow.tsx`) with Android clipboard fallback in `Timber/apps/mobile`.
- 2026-11-19 — Added auto-dismissible `StatusBanner` and search input clear button in `Timber/apps/mobile`.
- 2026-11-19 — Added reusable `ConfirmDialog` to guard Clear All and Replace All imports in `Timber/apps/mobile`.
- 2026-11-19 — Decluttered `apps/mobile` sticky header and moved JSON backup import and Clear controls into `SettingsModal.tsx`.
- 2026-11-19 — Documented ADB Wi-Fi debugging (`adb connect`, `adb devices`, `android:reverse`) and Android run commands in `README.md` and `PROJECT_OVERVIEW.md`.
- 2026-11-19 — Added Android status bar top clearance and bottom gesture-bar safe-area insets to `apps/mobile` (`layout.tsx`, `globals.css`, `MobileHeader.tsx`, `page.tsx`) and added `android:reverse` / `android:dev` scripts.
- 2026-11-19 — Built Android bookmark UI components (`MobileHeader`, `EmptyCatalogState`, `BookmarkFavicon`, `BookmarkRow`, `FolderItem`, `CatalogList`) and wired `apps/mobile/src/app/page.tsx`.
- 2026-11-18 — Added mobile catalog helpers and unit tests in `packages/core`, plus `localStorage` persistence, Tauri link opener, and `useTimberCatalog` hook in `apps/mobile`.
- 2026-11-18 — Configured `Timber/apps/mobile` to consume `@timber/core`, cleaned up `src-tauri` Rust host metadata (`com.timber.mobile`), and initialized Tauri Android.
- 2026-11-18 — Added root `Timber/README.md` and documented per-workspace commands and developer workflow in `Timber/PROJECT_OVERVIEW.md`.
- 2026-11-18 — Re-wired `Timber/apps/extension` to import shared domain types, backup parser, layout helpers, and mutations from `@timber/core`.
- 2026-11-18 — Extracted pure domain types, backup parser/merger, layout/ordering helpers, state operations, and unit tests into `Timber/packages/core`.
- 2026-11-18 — Initialized `Timber` Yarn Workspaces monorepo, moved extension to `apps/extension`, added `apps/mobile` template, `@timber/core` package scaffold, and `scripts/watch-verify.mjs`.
- 2026-11-17 — Added drag-to-reorder ghost/hysteresis, favicons, Light/Dark/System themes with custom background images, duplicate-link deletion modal, modularized repository/backup/styles, and added unit tests.

---

## How to Keep This File Updated (Instructions for AI)

**Update this file in the same response as the change**, whenever you:

- Add a new feature, module, or screen.
- Change how an existing feature works.
- Fix a bug listed in "Known Issues" (remove it) or find a new one (add it).
- Change the tech stack, a dependency, a command, or the folder structure.
- Remove or replace a feature.

**How to do it:**

1. Update the feature's **status** (`Planned` → `In progress` → `Done`) or add a new row in the right table in section 4.
2. Update sections 2, 3, 5, 6, or 7 if they are affected.
3. Add **one line** to the top of section 8 (Changelog) with the date and what changed.
4. Update the **Last updated** date at the top.
5. Keep it **short and accurate**: describe _what the project does_, not line-by-line code. No stale or guessed information.

**How to deliver the update to me:**

- Do **not** resend the whole file each time.
- For a small change (up to ~4 lines), give the old text to find and the new text to replace it with.
- For a larger change, give the new block with the first 2 and last 2 lines of the old block as anchors.
- Always say which **section** the change goes in. Only give the full file when I ask for it or when the changes are very large.
- If you are unsure whether something counts as done, ask me instead of guessing.
- I will ask for the updated PROJECT_OVERVIEW.md file at the end of a work session. Read all the changes discussed and return the full updated file then.
