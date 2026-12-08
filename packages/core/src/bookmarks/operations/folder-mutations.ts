/**
 * Pure state mutation and query helpers for Timber custom folders (BookmarkPage) and tile ordering.
 */

import type { Bookmark, BookmarkPage, TimberState } from "../../types/timber.ts";

const now = () => Date.now();
const createId = () => crypto.randomUUID();

/**
 * Create a new custom folder page in state, optionally nested inside `parentId`.
 */
export function createPageInState(
  state: TimberState,
  name: string,
  parentId?: string
): BookmarkPage {
  if (parentId) {
    const parent = state.pages.find((item) => item.id === parentId);
    if (!parent || parent.type !== "custom") {
      throw new Error("Parent folder not found.");
    }
  }

  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new Error("Page name cannot be empty.");
  }

  const timestamp = now();
  const page: BookmarkPage = {
    id: createId(),
    name: trimmedName,
    type: "custom",
    bookmarkIds: [],
    parentId,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  state.pages.push(page);
  return page;
}

/**
 * Rename an existing page/folder in state.
 */
export function renamePageInState(
  state: TimberState,
  pageId: string,
  name: string
): void {
  const page = state.pages.find((item) => item.id === pageId);
  if (!page) {
    throw new Error("Page not found.");
  }

  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new Error("Page name cannot be empty.");
  }

  page.name = trimmedName;
  page.updatedAt = now();
}

/**
 * clone the bookmark whenever it is already placed in another folder or pinned to root so "Add to folder" never re-links two folders to one Bookmark
 */
export function addBookmarkToPageInState(
  state: TimberState,
  pageId: string,
  bookmarkId: string
): void {
  const page = state.pages.find((item) => item.id === pageId);
  const bookmark = state.bookmarks.find((item) => item.id === bookmarkId);

  if (!page || page.type !== "custom") {
    throw new Error("Custom page not found.");
  }
  if (!bookmark) {
    throw new Error("Bookmark not found.");
  }

  page.bookmarkIds ??= [];
  if (page.bookmarkIds.includes(bookmarkId)) {
    return;
  }

  const isInAnotherFolder = state.pages.some(
    (other) =>
      other.type === "custom" &&
      other.id !== pageId &&
      Boolean(other.bookmarkIds?.includes(bookmarkId))
  );
  const isPinnedToRoot = Boolean(state.rootBookmarkIds?.includes(bookmarkId));

  let idToInsert = bookmarkId;
  if (isInAnotherFolder || isPinnedToRoot) {
    const timestamp = now();
    const cloned: Bookmark = {
      id: createId(),
      url: bookmark.url,
      normalizedUrl: bookmark.normalizedUrl,
      title: bookmark.title,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    state.bookmarks.push(cloned);
    idToInsert = cloned.id;
  }

  page.bookmarkIds.push(idToInsert);
  page.updatedAt = now();
}

/**
 * Remove a bookmark reference from a custom folder page without deleting the bookmark itself.
 */
export function removeBookmarkFromPageInState(
  state: TimberState,
  pageId: string,
  bookmarkId: string
): void {
  const page = state.pages.find((item) => item.id === pageId);
  if (!page || page.type !== "custom") {
    throw new Error("Custom page not found.");
  }

  page.bookmarkIds = page.bookmarkIds?.filter((id) => id !== bookmarkId);
  page.updatedAt = now();
}

/**
 * Save a custom folder's direct child ordering ("bk:<id>" and "sf:<id>" keys).
 */
export function setFolderChildOrderInState(
  state: TimberState,
  folderId: string,
  order: string[]
): void {
  const page = state.pages.find((item) => item.id === folderId);
  if (!page || page.type !== "custom") {
    throw new Error("Custom page not found.");
  }

  page.childOrder = order;
  page.updatedAt = now();
}

/**
 * Collect a custom folder ID and the IDs of all nested sub-folders at any depth inside it.
 */
function collectFolderSubtreeIds(
  state: TimberState,
  rootPageId: string
): Set<string> {
  const toDelete = new Set<string>([rootPageId]);
  let grew = true;

  while (grew) {
    grew = false;
    for (const candidate of state.pages) {
      if (
        candidate.type === "custom" &&
        candidate.parentId &&
        toDelete.has(candidate.parentId) &&
        !toDelete.has(candidate.id)
      ) {
        toDelete.add(candidate.id);
        grew = true;
      }
    }
  }

  return toDelete;
}

/**
 * Delete a custom folder, all nested sub-folders, and only bookmarks not referenced elsewhere.
 */
export function deletePageInState(state: TimberState, pageId: string): void {
  const page = state.pages.find((item) => item.id === pageId);
  if (!page || page.type !== "custom") {
    throw new Error("Only custom pages can be deleted.");
  }

  const toDelete = collectFolderSubtreeIds(state, pageId);
  const candidateBookmarkIds = new Set<string>();

  for (const deletedId of toDelete) {
    const deletedPage = state.pages.find((item) => item.id === deletedId);
    for (const id of deletedPage?.bookmarkIds ?? []) {
      candidateBookmarkIds.add(id);
    }
  }

  // 1. Remove the deleted folder subtree first
  state.pages = state.pages.filter((item) => !toDelete.has(item.id));

  // 2. Collect every bookmark ID still referenced by root or surviving custom folders
  const stillReferencedIds = new Set<string>(state.rootBookmarkIds ?? []);
  for (const surviving of state.pages) {
    if (surviving.type === "custom") {
      for (const id of surviving.bookmarkIds ?? []) {
        stillReferencedIds.add(id);
      }
    }
  }

  // 3. Only garbage-collect bookmarks that are no longer referenced anywhere else
  const orphanedIds = new Set<string>();
  for (const id of candidateBookmarkIds) {
    if (!stillReferencedIds.has(id)) {
      orphanedIds.add(id);
    }
  }

  if (orphanedIds.size > 0) {
    state.bookmarks = state.bookmarks.filter(
      (item) => !orphanedIds.has(item.id)
    );
    state.bookmarkSources = state.bookmarkSources.filter(
      (item) => !orphanedIds.has(item.bookmarkId)
    );
  }

  // 4. Clean up parent folder's childOrder entry for the deleted subfolder
  if (page.parentId) {
    const parent = state.pages.find((item) => item.id === page.parentId);
    if (parent?.childOrder) {
      parent.childOrder = parent.childOrder.filter(
        (key) => key !== `sf:${pageId}`
      );
      parent.updatedAt = now();
    }
  }

  if (state.activePageId && toDelete.has(state.activePageId)) {
    const fallback = state.pages.find((item) => item.type === "all");
    if (fallback) state.activePageId = fallback.id;
  }
}

/**
 * Return all Bookmark records belonging to the specified "all", "source", or "custom" page.
 */
export function getBookmarksForPageInState(
  state: TimberState,
  pageId: string
): Bookmark[] {
  const page = state.pages.find((item) => item.id === pageId);
  if (!page) {
    throw new Error("Page not found.");
  }

  switch (page.type) {
    case "all":
      return state.bookmarks;

    case "source": {
      if (!page.sourceId) return [];
      const ids = new Set(
        state.bookmarkSources
          .filter((item) => item.sourceId === page.sourceId)
          .map((item) => item.bookmarkId)
      );
      return state.bookmarks.filter((bookmark) => ids.has(bookmark.id));
    }

    case "custom": {
      const ids = new Set(page.bookmarkIds ?? []);
      return state.bookmarks.filter((bookmark) => ids.has(bookmark.id));
    }
  }
}
