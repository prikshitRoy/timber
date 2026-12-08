/**
 * Main mobile bookmark list rendering either filtered search results or ordered root tiles
 * with touch pointer-drag reordering when Edit Layout mode is active.
 */

import { useMemo } from "react";
import type { Bookmark, BookmarkPage, RootTile } from "@timber/core";
import { useVerticalPointerDrag } from "../hooks/useVerticalPointerDrag";
import type { BookmarkActionLocation } from "../state/bookmark-item-mutations";
import BookmarkRow from "./BookmarkRow";
import FolderItem from "./FolderItem";

interface CatalogListProps {
  query: string;
  searchResults: Bookmark[];
  rootTiles: RootTile[];
  folders: BookmarkPage[];
  bookmarksById: Map<string, Bookmark>;
  defaultBrowserLabel: string;
  isEditingRootLayout: boolean;
  editingFolderId: string | null;
  onStopEditingFolder: () => void;
  onReorderRoot: (nextOrder: string[]) => void;
  onReorderFolder: (folderId: string, nextOrder: string[]) => void;
  onOpenUrl: (url: string) => void;
  onChooseBrowser: (bookmark: Bookmark) => void;
  onCopyUrl: (url: string) => void;
  onOpenBookmarkActions: (
    bookmark: Bookmark,
    location: BookmarkActionLocation
  ) => void;
  onOpenFolderActions: (folder: BookmarkPage) => void;
}

/**
 * Render matching bookmarks when a search query is active, or the root folder/bookmark list otherwise.
 */
export default function CatalogList({
  query,
  searchResults,
  rootTiles,
  folders,
  bookmarksById,
  defaultBrowserLabel,
  isEditingRootLayout,
  editingFolderId,
  onStopEditingFolder,
  onReorderRoot,
  onReorderFolder,
  onOpenUrl,
  onChooseBrowser,
  onCopyUrl,
  onOpenBookmarkActions,
  onOpenFolderActions,
}: CatalogListProps) {
  const hasActiveQuery = query.trim().length > 0 && !isEditingRootLayout;

  const rootTileKeys = useMemo(
    () => rootTiles.map((tile) => tile.key),
    [rootTiles]
  );

  const tilesByKey = useMemo(() => {
    const map = new Map<string, RootTile>();
    for (const tile of rootTiles) {
      map.set(tile.key, tile);
    }
    return map;
  }, [rootTiles]);

  const {
    orderedKeys,
    draggingKey,
    registerItemRef,
    createDragStartHandler,
  } = useVerticalPointerDrag({
    isEnabled: isEditingRootLayout,
    itemKeys: rootTileKeys,
    onCommitOrder: onReorderRoot,
  });

  if (hasActiveQuery) {
    if (searchResults.length === 0) {
      return (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            No bookmarks found
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Try a different title or URL search term.
          </p>
        </div>
      );
    }

    return (
      <section className="flex flex-col gap-2">
        <p className="px-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {searchResults.length} matching bookmark
          {searchResults.length === 1 ? "" : "s"}
        </p>

        {searchResults.map((bookmark) => (
          <BookmarkRow
            key={bookmark.id}
            bookmark={bookmark}
            defaultBrowserLabel={defaultBrowserLabel}
            onOpenUrl={onOpenUrl}
            onChooseBrowser={onChooseBrowser}
            onCopyUrl={onCopyUrl}
            onOpenActions={(bm) =>
              onOpenBookmarkActions(bm, { kind: "search" })
            }
          />
        ))}
      </section>
    );
  }

  const visibleTiles = isEditingRootLayout
    ? orderedKeys
        .map((key) => tilesByKey.get(key))
        .filter((tile): tile is RootTile => tile !== undefined)
    : rootTiles;

  return (
    <section className="flex flex-col gap-2.5">
      {visibleTiles.map((tile) => (
        <div key={tile.key} ref={registerItemRef(tile.key)}>
          {tile.kind === "folder" ? (
            <FolderItem
              folder={tile.page}
              allFolders={folders}
              bookmarksById={bookmarksById}
              defaultBrowserLabel={defaultBrowserLabel}
              editingFolderId={isEditingRootLayout ? null : editingFolderId}
              onStopEditingFolder={onStopEditingFolder}
              onReorderFolder={onReorderFolder}
              onOpenUrl={onOpenUrl}
              onChooseBrowser={onChooseBrowser}
              onCopyUrl={onCopyUrl}
              onOpenBookmarkActions={onOpenBookmarkActions}
              onOpenFolderActions={onOpenFolderActions}
              onDragStart={
                isEditingRootLayout
                  ? createDragStartHandler(tile.key)
                  : undefined
              }
              isDragging={draggingKey === tile.key}
            />
          ) : (
            <BookmarkRow
              bookmark={tile.bookmark}
              defaultBrowserLabel={defaultBrowserLabel}
              onOpenUrl={onOpenUrl}
              onChooseBrowser={onChooseBrowser}
              onCopyUrl={onCopyUrl}
              onOpenActions={(bm) =>
                onOpenBookmarkActions(bm, { kind: "root" })
              }
              onDragStart={
                isEditingRootLayout
                  ? createDragStartHandler(tile.key)
                  : undefined
              }
              isDragging={draggingKey === tile.key}
            />
          )}
        </div>
      ))}
    </section>
  );
}
