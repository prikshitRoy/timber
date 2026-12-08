/**
 * Compact sticky top header for the Android app displaying the brand title,
 * bookmark/folder count, Settings trigger, and search input.
 */

import type { LayoutSortDirection } from "../state/layout-ordering-mutations";

interface MobileHeaderProps {
  bookmarkCount: number;
  folderCount: number;
  query: string;
  onQueryChange: (value: string) => void;
  onAddLink: () => void;
  onCreateFolder: () => void;
  onOpenSettings: () => void;
  canReorderRoot: boolean;
  isEditingRootLayout: boolean;
  onToggleEditRootLayout: () => void;
  onSortRoot: (direction: LayoutSortDirection) => void;
}

/**
 * Render the decluttered sticky mobile header bar, search input, and quick-create controls.
 */
export default function MobileHeader({
  bookmarkCount,
  folderCount,
  query,
  onQueryChange,
  onAddLink,
onCreateFolder,
  onOpenSettings,
  canReorderRoot,
  isEditingRootLayout,
  onToggleEditRootLayout,
  onSortRoot,
}: MobileHeaderProps) {
  const showRootLayoutToolbar =
    canReorderRoot && !isEditingRootLayout && query.trim().length === 0;

  return (
    <header className="safe-header-top timber-glass-header sticky top-0 z-20 border-b border-zinc-200 bg-zinc-50/95 px-4 pb-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal-500 ring-4 ring-teal-500/20"
          />
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Timber
          </h1>
          <span className="truncate rounded-full bg-zinc-200/80 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {bookmarkCount} links · {folderCount} folders
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings and import options"
          className="shrink-0 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:active:bg-zinc-800"
        >
          Settings
        </button>
      </div>

      {isEditingRootLayout ? (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-teal-500/40 bg-teal-500/10 px-3 py-2">
          <span className="min-w-0 truncate text-xs font-semibold text-teal-800 dark:text-teal-200">
            Drag ⋮⋮ handles to reorder
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSortRoot("asc")}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              A–Z
            </button>
            <button
              type="button"
              onClick={() => onSortRoot("desc")}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              Z–A
            </button>
            <button
              type="button"
              onClick={onToggleEditRootLayout}
              className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition active:bg-teal-700"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative mt-2.5">
            <input
              type="text"
              role="searchbox"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search bookmarks by title or URL..."
              className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-zinc-900 placeholder-zinc-400 outline-none focus:border-teal-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500"
            />

            {query.length > 0 && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-xs text-zinc-500 transition active:bg-zinc-200 active:text-zinc-900 dark:text-zinc-400 dark:active:bg-zinc-800 dark:active:text-zinc-100"
              >
                ✕
              </button>
            )}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onAddLink}
              className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition active:bg-teal-700"
            >
              + Link
            </button>

            <button
              type="button"
              onClick={onCreateFolder}
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:active:bg-zinc-800"
            >
              + Folder
            </button>
          </div>

          {showRootLayoutToolbar && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSortRoot("asc")}
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:active:bg-zinc-800"
                >
                  Sort A–Z
                </button>
                <button
                  type="button"
                  onClick={() => onSortRoot("desc")}
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:active:bg-zinc-800"
                >
                  Sort Z–A
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleEditRootLayout}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:active:bg-zinc-800"
              >
                Edit Layout
              </button>
            </div>
          )}
        </>
      )}
    </header>
  );
}
