/**
 * Pure helpers for counting bookmark instances across root and folders and deleting a single instance.
 */

import type { Bookmark, BookmarkPage, TimberState } from "../../types/timber.ts";
import { ROOT_LINK_KEY_PREFIX } from "../root-layout.ts";
import { deleteBookmarksInState } from "./bookmark-mutations.ts";

// Identifies a specific placement of a bookmark on the root grid or inside a custom folder.
export type BookmarkInstanceTarget =
  | { kind: "root" }
  | { kind: "folder"; folderId: string };




function countSingleBookmarkPlacements(
  bookmarkId: string,
  pages: BookmarkPage[],
  rootBookmarkIds: string[] | undefined
): number {
  let folderCount = 0;

  for (const page of pages) {
    if (page.type === "custom" && page.bookmarkIds?.includes(bookmarkId)) {
      folderCount++;
    }
  }

  if (folderCount === 0) {
    return 1;
  }

  const isPinnedToRoot = Boolean(rootBookmarkIds?.includes(bookmarkId));
  return folderCount + (isPinnedToRoot ? 1 : 0);
}

/**
 * Count how many instances of `bookmarkId` exist across custom folders and the root grid.
 */
export function countBookmarkInstances(
  bookmarkId: string,
  pages: BookmarkPage[],
  rootBookmarkIds: string[] | undefined,
  bookmarks?: Bookmark[]
): number {
  if (!bookmarks) {
    return countSingleBookmarkPlacements(bookmarkId, pages, rootBookmarkIds);
  }

  const target = bookmarks.find((item) => item.id === bookmarkId);
  if (!target) return 0;

  let total = 0;
  for (const item of bookmarks) {
    if (item.normalizedUrl === target.normalizedUrl) {
      total += countSingleBookmarkPlacements(item.id, pages, rootBookmarkIds);
    }
  }
  return total;
}

/**
 * Count how many instances of `bookmarkId` exist in the given `TimberState`.
 */
export function countBookmarkInstancesInState(
  state: TimberState,
  bookmarkId: string
): number {
  return countBookmarkInstances(
    bookmarkId,
    state.pages,
    state.rootBookmarkIds,
    state.bookmarks
  );
}

/**
 * Delete every bookmark instance sharing the same normalizedUrl across root and all folders.
 */
export function deleteAllBookmarksWithSameUrlInState(
  state: TimberState,
  bookmarkId: string
): void {
  const target = state.bookmarks.find((item) => item.id === bookmarkId);
  const idsToDelete = target
    ? state.bookmarks
      .filter((item) => item.normalizedUrl === target.normalizedUrl)
      .map((item) => item.id)
    : [bookmarkId];

  deleteBookmarksInState(state, idsToDelete);
}

/**
 * One-time idempotent migration: split legacy shared bookmarkIds so each placement
 * owns an independent Bookmark record. Returns true if state was modified.
 */
export function splitSharedBookmarkInstancesInState(state: TimberState): boolean {
  let changed = false;

  for (const bookmark of [...state.bookmarks]) {
    const folderHits = state.pages.filter(
      (page) => page.type === "custom" && page.bookmarkIds?.includes(bookmark.id)
    );
    const onRoot = Boolean(state.rootBookmarkIds?.includes(bookmark.id));
    const totalPlacements = folderHits.length + (onRoot ? 1 : 0);

    if (totalPlacements <= 1) continue;

    // Keep the first placement on the original ID; clone every additional folder copy.
    const foldersToClone = onRoot ? folderHits : folderHits.slice(1);
    for (const folder of foldersToClone) {
      const cloned: Bookmark = { ...bookmark, id: crypto.randomUUID() };
      state.bookmarks.push(cloned);

      folder.bookmarkIds = folder.bookmarkIds?.map((id) =>
        id === bookmark.id ? cloned.id : id
      );
      if (folder.childOrder) {
        folder.childOrder = folder.childOrder.map((key) =>
          key === `bk:${bookmark.id}` ? `bk:${cloned.id}` : key
        );
      }
      changed = true;
    }
  }

  return changed;
}

/**
 * Remove the canonical bookmark and its native source associations when no instances remain.
 */
function purgeBookmarkRecordFromState(
  state: TimberState,
  bookmarkId: string
): void {
  state.bookmarks = state.bookmarks.filter((item) => item.id !== bookmarkId);
  state.bookmarkSources = state.bookmarkSources.filter(
    (item) => item.bookmarkId !== bookmarkId
  );
}

/**
 * Check whether `bookmarkId` is still referenced by at least one custom folder in `state`.
 */
function isBookmarkInAnyCustomFolder(
  state: TimberState,
  bookmarkId: string
): boolean {
  return state.pages.some(
    (page) =>
      page.type === "custom" && Boolean(page.bookmarkIds?.includes(bookmarkId))
  );
}

/**
 * Remove only the specified root or folder instance of `bookmarkId` without affecting other copies.
 */
export function deleteBookmarkInstanceInState(
  state: TimberState,
  bookmarkId: string,
  target: BookmarkInstanceTarget
): void {
  if (target.kind === "root") {
    if (state.rootBookmarkIds) {
      state.rootBookmarkIds = state.rootBookmarkIds.filter(
        (id) => id !== bookmarkId
      );
    }

    if (state.rootOrder) {
      const rootTileKey = `${ROOT_LINK_KEY_PREFIX}${bookmarkId}`;
      state.rootOrder = state.rootOrder.filter((key) => key !== rootTileKey);
    }

    // If the bookmark does not live in any folder either, remove the canonical record completely.
    if (!isBookmarkInAnyCustomFolder(state, bookmarkId)) {
      purgeBookmarkRecordFromState(state, bookmarkId);
    }
    return;
  }

  const folder = state.pages.find(
    (page) => page.id === target.folderId && page.type === "custom"
  );
  if (!folder) {
    throw new Error("Custom page not found.");
  }

  folder.bookmarkIds = folder.bookmarkIds?.filter((id) => id !== bookmarkId);
  if (folder.childOrder) {
    const folderChildKey = `bk:${bookmarkId}`;
    folder.childOrder = folder.childOrder.filter(
      (key) => key !== folderChildKey
    );
  }
  folder.updatedAt = Date.now();

  const stillInFolder = isBookmarkInAnyCustomFolder(state, bookmarkId);
  const stillAtRoot = Boolean(state.rootBookmarkIds?.includes(bookmarkId));

  // If no copies remain in any other folder or on the root grid, remove the canonical record.
  if (!stillInFolder && !stillAtRoot) {
    purgeBookmarkRecordFromState(state, bookmarkId);
  }
}
