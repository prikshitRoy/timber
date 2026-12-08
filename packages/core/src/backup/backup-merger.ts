/**
 * Non-destructive merge logic for combining a parsed backup into an existing TimberState.
 */

import type { Bookmark, BookmarkPage, TimberState } from "../types/timber.ts";
import type { MergeSummary } from "./backup.types.ts";

function resolveFolderInTarget(
  page: BookmarkPage,
  chain: Set<string>,
  target: TimberState,
  importedById: Map<string, BookmarkPage>,
  pageIdMap: Map<string, string>,
  createdPageIds: Set<string>,
  nowMs: number,
  onFolderCreated: () => void
): string {
  const cached = pageIdMap.get(page.id);
  if (cached) return cached;

  chain.add(page.id);

  const parent = page.parentId ? importedById.get(page.parentId) : undefined;
  const parentTargetId =
    parent && !chain.has(parent.id)
      ? resolveFolderInTarget(
        parent,
        chain,
        target,
        importedById,
        pageIdMap,
        createdPageIds,
        nowMs,
        onFolderCreated
      )
      : undefined;

  let match = target.pages.find(
    (candidate) =>
      candidate.type === "custom" &&
      candidate.parentId === parentTargetId &&
      candidate.name === page.name
  );

  if (!match) {
    match = {
      id: crypto.randomUUID(),
      name: page.name,
      type: "custom",
      bookmarkIds: [],
      parentId: parentTargetId,
      createdAt: nowMs,
      updatedAt: nowMs,
    };

    target.pages.push(match);
    createdPageIds.add(match.id);
    onFolderCreated();
  }

  pageIdMap.set(page.id, match.id);
  return match.id;
}

function mapOrderKey(
  key: string,
  folderBookmarkIdMap: Map<string, string>,
  pageIdMap: Map<string, string>
): string | null {
  if (key.startsWith("bk:")) {
    const mapped = folderBookmarkIdMap.get(key.slice(3));
    return mapped ? `bk:${mapped}` : null;
  }

  if (key.startsWith("sf:")) {
    const mapped = pageIdMap.get(key.slice(3));
    return mapped ? `sf:${mapped}` : null;
  }

  return null;
}

function getTargetRootUrls(
  target: TimberState,
  targetBookmarksById: Map<string, Bookmark>
): Set<string> {
  const folderedIds = new Set<string>();
  for (const page of target.pages) {
    if (page.type === "custom") {
      for (const id of page.bookmarkIds ?? []) folderedIds.add(id);
    }
  }

  const rootIds = new Set(target.rootBookmarkIds ?? []);
  const rootUrls = new Set<string>();

  for (const bookmark of targetBookmarksById.values()) {
    if (!folderedIds.has(bookmark.id) || rootIds.has(bookmark.id)) {
      rootUrls.add(bookmark.normalizedUrl);
    }
  }

  return rootUrls;
}

export function mergeBackupIntoState(
  target: TimberState,
  imported: TimberState
): MergeSummary {
  const nowMs = Date.now();
  let bookmarksAdded = 0;
  let foldersAdded = 0;

  const targetBookmarksById = new Map(
    target.bookmarks.map((item) => [item.id, item] as const)
  );
  const importedBookmarksById = new Map(
    imported.bookmarks.map((item) => [item.id, item] as const)
  );

  const importedFolders = imported.pages.filter(
    (page) => page.type === "custom"
  );
  const importedById = new Map(
    importedFolders.map((page) => [page.id, page] as const)
  );
  const pageIdMap = new Map<string, string>();
  const createdPageIds = new Set<string>();
  const perFolderBookmarkMap = new Map<string, Map<string, string>>();

  // 1. Merge folders and create independent bookmark instances per folder placement.
  for (const page of importedFolders) {
    const targetId = resolveFolderInTarget(
      page,
      new Set(),
      target,
      importedById,
      pageIdMap,
      createdPageIds,
      nowMs,
      () => {
        foldersAdded++;
      }
    );

    const targetPage = target.pages.find(
      (candidate) => candidate.id === targetId
    );
    if (!targetPage) continue;

    targetPage.bookmarkIds ??= [];

    const existingUrlToId = new Map<string, string>();
    for (const id of targetPage.bookmarkIds) {
      const bm = targetBookmarksById.get(id);
      if (bm) existingUrlToId.set(bm.normalizedUrl, bm.id);
    }

    const folderIdMap = new Map<string, string>();
    perFolderBookmarkMap.set(page.id, folderIdMap);

    for (const importedBookmarkId of page.bookmarkIds ?? []) {
      const importedBookmark = importedBookmarksById.get(importedBookmarkId);
      if (!importedBookmark) continue;

      const existingId = existingUrlToId.get(importedBookmark.normalizedUrl);
      if (existingId) {
        folderIdMap.set(importedBookmarkId, existingId);
        continue;
      }

      const created: Bookmark = {
        ...importedBookmark,
        id: crypto.randomUUID(),
      };
      target.bookmarks.push(created);
      targetBookmarksById.set(created.id, created);
      targetPage.bookmarkIds.push(created.id);
      targetPage.updatedAt = nowMs;

      existingUrlToId.set(created.normalizedUrl, created.id);
      folderIdMap.set(importedBookmarkId, created.id);
      bookmarksAdded++;
    }
  }

  // 2. Preserve custom child order only for newly created folders.
  for (const page of importedFolders) {
    const targetId = pageIdMap.get(page.id);
    if (!targetId || !createdPageIds.has(targetId) || !page.childOrder) {
      continue;
    }

    const targetPage = target.pages.find(
      (candidate) => candidate.id === targetId
    );
    const folderIdMap = perFolderBookmarkMap.get(page.id);

    if (targetPage && folderIdMap) {
      targetPage.childOrder = page.childOrder
        .map((key) => mapOrderKey(key, folderIdMap, pageIdMap))
        .filter((key): key is string => key !== null);
    }
  }

  // 3. Merge root-visible bookmarks (explicitly in rootBookmarkIds or unfoldered in imported).
  const importedFolderedIds = new Set<string>();
  for (const page of importedFolders) {
    for (const id of page.bookmarkIds ?? []) importedFolderedIds.add(id);
  }
  const importedRootIds = new Set(imported.rootBookmarkIds ?? []);
  const targetRootUrls = getTargetRootUrls(target, targetBookmarksById);

  for (const importedBookmark of imported.bookmarks) {
    const isImportedRoot =
      !importedFolderedIds.has(importedBookmark.id) ||
      importedRootIds.has(importedBookmark.id);
    if (!isImportedRoot) continue;
    if (targetRootUrls.has(importedBookmark.normalizedUrl)) continue;

    const created: Bookmark = {
      ...importedBookmark,
      id: crypto.randomUUID(),
    };
    target.bookmarks.push(created);
    targetBookmarksById.set(created.id, created);
    target.rootBookmarkIds ??= [];
    target.rootBookmarkIds.push(created.id);
    targetRootUrls.add(created.normalizedUrl);
    bookmarksAdded++;
  }

  return { bookmarksAdded, foldersAdded };
}
