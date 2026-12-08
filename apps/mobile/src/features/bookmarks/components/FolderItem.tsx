/**
 * Collapsible folder card that recursively renders nested sub-folders, ordered bookmark rows,
 * and touch pointer-drag reordering when its parent or its own contents are in Edit Layout mode.
 */

import { useMemo, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  getOrderedFolderChildren,
  type Bookmark,
  type BookmarkPage,
  type OrderedFolderChild,
} from "@timber/core";
import { useVerticalPointerDrag } from "../hooks/useVerticalPointerDrag";
import type { BookmarkActionLocation } from "../state/bookmark-item-mutations";
import BookmarkRow from "./BookmarkRow";
import DragHandleButton from "./DragHandleButton";

interface FolderItemProps {
  folder: BookmarkPage;
  allFolders: BookmarkPage[];
  bookmarksById: Map<string, Bookmark>;
  defaultBrowserLabel: string;
  editingFolderId: string | null;
  onStopEditingFolder: () => void;
  onReorderFolder: (folderId: string, nextOrder: string[]) => void;
  onOpenUrl: (url: string) => void;
  onChooseBrowser: (bookmark: Bookmark) => void;
  onCopyUrl: (url: string) => void;
  onOpenBookmarkActions: (
    bookmark: Bookmark,
    location: BookmarkActionLocation
  ) => void;
  onOpenFolderActions: (folder: BookmarkPage) => void;
  onDragStart?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  isDragging?: boolean;
}

/**
 * Render a folder header with item count badge, "⋮" actions, and expandable or reorderable contents.
 */
export default function FolderItem({
  folder,
  allFolders,
  bookmarksById,
  defaultBrowserLabel,
  editingFolderId,
  onStopEditingFolder,
  onReorderFolder,
  onOpenUrl,
  onChooseBrowser,
  onCopyUrl,
  onOpenBookmarkActions,
  onOpenFolderActions,
  onDragStart,
  isDragging = false,
}: FolderItemProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const orderedChildren = useMemo(
    () => getOrderedFolderChildren(folder, allFolders, bookmarksById),
    [folder, allFolders, bookmarksById]
  );

  const childKeys = useMemo(
    () => orderedChildren.map((child) => child.key),
    [orderedChildren]
  );

  const isReorderingChildren = editingFolderId === folder.id;

  const {
    orderedKeys,
    draggingKey,
    registerItemRef,
    createDragStartHandler,
  } = useVerticalPointerDrag({
    isEnabled: isReorderingChildren,
    itemKeys: childKeys,
    onCommitOrder: (nextOrder) => onReorderFolder(folder.id, nextOrder),
  });

  const childrenByKey = useMemo(() => {
    const map = new Map<string, OrderedFolderChild>();
    for (const child of orderedChildren) {
      map.set(child.key, child);
    }
    return map;
  }, [orderedChildren]);

  // Render a compact, collapsed draggable row whenever this folder's parent is in Edit Layout mode.
  if (onDragStart) {
    return (
      <div
        className={`timber-glass-card flex select-none items-center gap-1 rounded-xl border bg-white py-2 pl-1.5 pr-3.5 transition dark:bg-zinc-900/60 ${
          isDragging
            ? "scale-[1.01] border-teal-500 shadow-lg ring-2 ring-teal-500/30 dark:border-teal-400"
            : "border-zinc-200 shadow-sm dark:border-zinc-800 dark:shadow-none"
        }`}
      >
        <DragHandleButton
          label={folder.name}
          isDragging={isDragging}
          onPointerDown={onDragStart}
        />
        <span aria-hidden="true" className="shrink-0 text-base">
          📁
        </span>
        <span className="ml-1.5 min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {folder.name}
        </span>
        <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
          {orderedChildren.length}
        </span>
      </div>
    );
  }

  const isOpen = isExpanded || isReorderingChildren;
  const visibleChildren = isReorderingChildren
    ? orderedKeys
        .map((key) => childrenByKey.get(key))
        .filter((item): item is OrderedFolderChild => item !== undefined)
    : orderedChildren;

  return (
    <div
      className={`timber-glass-card rounded-xl border bg-white shadow-sm dark:bg-zinc-900/60 dark:shadow-none ${
        isReorderingChildren
          ? "border-teal-500/70 ring-1 ring-teal-500/20"
          : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      <div className="flex items-center gap-1 pr-1.5">
        <button
          type="button"
          onClick={() => {
            if (!isReorderingChildren) {
              setIsExpanded((prev) => !prev);
            }
          }}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-3.5 pr-1.5 text-left transition active:bg-zinc-100 dark:active:bg-zinc-800/60"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="w-3.5 shrink-0 text-xs text-zinc-500 dark:text-zinc-400"
            >
              {isOpen ? "▾" : "▸"}
            </span>
            <span aria-hidden="true" className="shrink-0 text-base">
              📁
            </span>
            <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {folder.name}
            </span>
          </div>

          <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {orderedChildren.length}
          </span>
        </button>

        {isReorderingChildren ? (
          <button
            type="button"
            onClick={onStopEditingFolder}
            className="mr-1 shrink-0 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition active:bg-teal-700"
          >
            Done
          </button>
        ) : (
          /* Keep folder actions as a sibling button to avoid nested interactive elements. */
          <button
            type="button"
            aria-label={`More actions for folder ${folder.name}`}
            onClick={() => onOpenFolderActions(folder)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base font-bold text-zinc-500 transition active:bg-zinc-100 active:text-zinc-900 dark:text-zinc-400 dark:active:bg-zinc-800 dark:active:text-zinc-100"
          >
            ⋮
          </button>
        )}
      </div>

      {isOpen && (
        <div className="timber-glass-subpanel flex flex-col gap-2 rounded-b-xl border-t border-zinc-200 bg-zinc-50/80 p-2.5 pl-4 dark:border-zinc-800/80 dark:bg-zinc-950/50">
          {isReorderingChildren && (
            <p className="px-1 text-xs font-medium text-teal-700 dark:text-teal-300">
              Drag ⋮⋮ handles to reorder items in this folder.
            </p>
          )}

          {visibleChildren.length === 0 ? (
            <p className="py-2 text-xs text-zinc-500">
              No bookmarks or sub-folders inside this folder.
            </p>
          ) : (
            visibleChildren.map((child) => (
              <div key={child.key} ref={registerItemRef(child.key)}>
                {child.kind === "folder" ? (
                  <FolderItem
                    folder={child.folder}
                    allFolders={allFolders}
                    bookmarksById={bookmarksById}
                    defaultBrowserLabel={defaultBrowserLabel}
                    editingFolderId={editingFolderId}
                    onStopEditingFolder={onStopEditingFolder}
                    onReorderFolder={onReorderFolder}
                    onOpenUrl={onOpenUrl}
                    onChooseBrowser={onChooseBrowser}
                    onCopyUrl={onCopyUrl}
                    onOpenBookmarkActions={onOpenBookmarkActions}
                    onOpenFolderActions={onOpenFolderActions}
                    onDragStart={
                      isReorderingChildren
                        ? createDragStartHandler(child.key)
                        : undefined
                    }
                    isDragging={draggingKey === child.key}
                  />
                ) : (
                  <BookmarkRow
                    bookmark={child.bookmark}
                    defaultBrowserLabel={defaultBrowserLabel}
                    onOpenUrl={onOpenUrl}
                    onChooseBrowser={onChooseBrowser}
                    onCopyUrl={onCopyUrl}
                    onOpenActions={(bm) =>
                      onOpenBookmarkActions(bm, {
                        kind: "folder",
                        folderId: folder.id,
                        folderName: folder.name,
                      })
                    }
                    onDragStart={
                      isReorderingChildren
                        ? createDragStartHandler(child.key)
                        : undefined
                    }
                    isDragging={draggingKey === child.key}
                  />
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
