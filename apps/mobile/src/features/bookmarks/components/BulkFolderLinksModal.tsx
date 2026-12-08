/**
 * Mobile sheet modal for bulk-editing titles/URLs, multi-select copying URLs,
 * and removing selected links (with optional folder deletion when removing all links).
 */

import { useEffect, useMemo, useState } from "react";
import {
  getOrderedFolderChildren,
  type Bookmark,
  type BookmarkPage,
} from "@timber/core";
import {
  validateBulkLinkEdits,
  type BulkLinkEditInput,
} from "../state/folder-bulk-mutations";
import ActionSheetModal from "./ActionSheetModal";
import BulkLinkEditCard from "./BulkLinkEditCard";
import ConfirmDialog from "./ConfirmDialog";

interface BulkFolderLinksModalProps {
  folder: BookmarkPage;
  folders: BookmarkPage[];
  bookmarksById: Map<string, Bookmark>;
  onSaveEdits: (folderId: string, edits: BulkLinkEditInput[]) => boolean;
  onCopyUrls: (urls: string[]) => void;
  onDeleteLinks: (
    folderId: string,
    bookmarkIds: string[],
    alsoDeleteFolder: boolean
  ) => boolean;
  onClose: () => void;
}

type PendingBulkDelete =
  | { kind: "partial"; ids: string[] }
  | { kind: "all"; ids: string[] };

/**
 * Render the bulk link editor sheet for a custom Timber folder.
 */
export default function BulkFolderLinksModal({
  folder,
  folders,
  bookmarksById,
  onSaveEdits,
  onCopyUrls,
  onDeleteLinks,
  onClose,
}: BulkFolderLinksModalProps) {
  const orderedBookmarks = useMemo(
    () =>
      getOrderedFolderChildren(folder, folders, bookmarksById)
        .filter((child) => child.kind === "bookmark")
        .map((child) => child.bookmark),
    [folder, folders, bookmarksById]
  );

  const bookmarkIdsKey = orderedBookmarks.map((item) => item.id).join(",");

const [editsById, setEditsById] = useState(
    () =>
      new Map<string, BulkLinkEditInput>(
        orderedBookmarks.map((bookmark): [string, BulkLinkEditInput] => [
          bookmark.id,
          { id: bookmark.id, title: bookmark.title, url: bookmark.url },
        ])
      )
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [rowErrors, setRowErrors] = useState(() => new Map<string, string>());
  const [summaryError, setSummaryError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<PendingBulkDelete | null>(
    null
  );

  // Re-sync staged drafts when links are removed while preserving edits on remaining links.
  useEffect(() => {
    const validIds = new Set(orderedBookmarks.map((item) => item.id));

    setEditsById((current) => {
      const next = new Map<string, BulkLinkEditInput>();
      for (const bookmark of orderedBookmarks) {
        next.set(
          bookmark.id,
          current.get(bookmark.id) ?? {
            id: bookmark.id,
            title: bookmark.title,
            url: bookmark.url,
          }
        );
      }
      return next;
    });

    setSelectedIds((current) => {
      const next = new Set<string>();
      for (const id of current) {
        if (validIds.has(id)) next.add(id);
      }
      return next;
    });

    setRowErrors((current) => {
      const next = new Map<string, string>();
      for (const [id, message] of current.entries()) {
        if (validIds.has(id)) next.set(id, message);
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarkIdsKey]);

  const allSelected =
    orderedBookmarks.length > 0 &&
    selectedIds.size === orderedBookmarks.length;

  function handleChangeField(
    bookmarkId: string,
    field: "title" | "url",
    value: string
  ) {
    setEditsById((current) => {
      const next = new Map(current);
      const existing = next.get(bookmarkId) ?? {
        id: bookmarkId,
        title: "",
        url: "",
      };
      next.set(bookmarkId, { ...existing, [field]: value });
      return next;
    });

    if (field === "url" && rowErrors.has(bookmarkId)) {
      setRowErrors((current) => {
        const next = new Map(current);
        next.delete(bookmarkId);
        return next;
      });
      setSummaryError("");
    }
  }

  function handleToggleSelect(bookmarkId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(bookmarkId)) {
        next.delete(bookmarkId);
      } else {
        next.add(bookmarkId);
      }
      return next;
    });
  }

  function handleToggleAll() {
    setSelectedIds(
      allSelected
        ? new Set()
        : new Set(orderedBookmarks.map((bookmark) => bookmark.id))
    );
  }

  function handleCopySelected() {
    const urls = orderedBookmarks
      .filter((bookmark) => selectedIds.has(bookmark.id))
      .map((bookmark) => editsById.get(bookmark.id)?.url ?? bookmark.url)
      .filter((url) => url.trim().length > 0);

    if (urls.length > 0) {
      onCopyUrls(urls);
    }
  }

  function handleRequestDelete(ids: string[]) {
    if (ids.length === 0) return;

    const isRemovingAll = ids.length >= orderedBookmarks.length;
    setPendingDelete({ kind: isRemovingAll ? "all" : "partial", ids });
  }

  function executePendingDelete(alsoDeleteFolder: boolean) {
    if (!pendingDelete) return;

    const { ids } = pendingDelete;
    setPendingDelete(null);

    const deleted = onDeleteLinks(folder.id, ids, alsoDeleteFolder);
    if (deleted && alsoDeleteFolder) {
      onClose();
    }
  }

  function handleSave() {
    const stagedEdits = orderedBookmarks
      .map((bookmark) => editsById.get(bookmark.id))
      .filter((item): item is BulkLinkEditInput => item !== undefined);

    const { validUpdates, errors } = validateBulkLinkEdits(stagedEdits);
    if (errors.length > 0) {
      setRowErrors(new Map(errors.map((item) => [item.id, item.message])));
      setSummaryError(
        `Fix ${errors.length} invalid ${errors.length === 1 ? "URL" : "URLs"} before saving.`
      );
      return;
    }

    setRowErrors(new Map());
    setSummaryError("");

    const saved = onSaveEdits(folder.id, validUpdates);
    if (saved) {
      onClose();
    }
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-folder-links-title"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4 dark:bg-black/75"
      >
        <div
          onClick={(event) => event.stopPropagation()}
          className="safe-area-bottom flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl border border-zinc-200 bg-white px-4 pt-4 text-zinc-900 shadow-2xl sm:rounded-2xl sm:pb-4 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
            <div className="min-w-0">
              <h2
                id="bulk-folder-links-title"
                className="truncate text-base font-semibold"
              >
                Edit links — {folder.name}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {orderedBookmarks.length}{" "}
                {orderedBookmarks.length === 1 ? "link" : "links"}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-500 transition active:bg-zinc-100 dark:text-zinc-400 dark:active:bg-zinc-800"
            >
              Close
            </button>
          </div>

          {orderedBookmarks.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">
              No links left in this folder.
            </p>
          ) : (
            <>
              <div className="mt-3 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={handleToggleAll}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                  <span>
                    {selectedIds.size > 0
                      ? `${selectedIds.size} selected`
                      : "Select all"}
                  </span>
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={handleCopySelected}
                    className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition active:bg-zinc-100 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={() =>
                      handleRequestDelete(Array.from(selectedIds))
                    }
                    className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-semibold text-red-600 transition active:bg-red-500/20 disabled:opacity-45 dark:text-red-400"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
                {orderedBookmarks.map((bookmark) => {
                  const edit = editsById.get(bookmark.id);
                  if (!edit) return null;

                  return (
                    <BulkLinkEditCard
                      key={bookmark.id}
                      edit={edit}
                      isSelected={selectedIds.has(bookmark.id)}
                      errorMessage={rowErrors.get(bookmark.id)}
                      onToggleSelect={handleToggleSelect}
                      onChangeField={handleChangeField}
                      onCopySingle={(url) => onCopyUrls([url])}
                      onDeleteSingle={(id) => handleRequestDelete([id])}
                    />
                  );
                })}
              </div>
            </>
          )}

          {summaryError && (
            <p className="mt-2.5 text-xs font-medium text-red-600 dark:text-red-400">
              {summaryError}
            </p>
          )}

          <div className="mt-3 flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-700 transition active:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Close
            </button>
            <button
              type="button"
              disabled={orderedBookmarks.length === 0}
              onClick={handleSave}
              className="rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white transition active:bg-teal-700 disabled:opacity-45"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>

      {pendingDelete?.kind === "partial" && (
        <ConfirmDialog
          title={`Remove ${pendingDelete.ids.length} ${
            pendingDelete.ids.length === 1 ? "link" : "links"
          }?`}
          description={`Remove ${pendingDelete.ids.length} selected ${
            pendingDelete.ids.length === 1 ? "link" : "links"
          } from "${folder.name}"? Copies saved in other folders or root will stay intact.`}
          confirmLabel="Remove"
          isDanger
          onConfirm={() => executePendingDelete(false)}
          onCancel={() => setPendingDelete(null)}
        />
      )}

      {pendingDelete?.kind === "all" && (
        <ActionSheetModal
          title={`Remove all links from "${folder.name}"?`}
          subtitle="Choose whether to keep the empty folder or delete it too."
          actions={[
            {
              label: "Remove links only",
              description: "Keeps the folder empty; copies elsewhere stay intact.",
              onSelect: () => executePendingDelete(false),
            },
            {
              label: "Remove links & delete folder",
              description: "Deletes this folder and any nested sub-folders.",
              danger: true,
              onSelect: () => executePendingDelete(true),
            },
          ]}
          onClose={() => setPendingDelete(null)}
        />
      )}
    </>
  );
}
