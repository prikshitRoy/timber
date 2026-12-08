/**
 * Coordinator rendering the folder "⋮" ActionSheetModal and its follow-up modals
 * (Add Link to Folder, Add Sub-folder, Rename Folder, and Delete Folder confirmation).
 */

import { useState } from "react";
import type { Bookmark, BookmarkPage } from "@timber/core";
import type { BulkLinkEditInput } from "../state/folder-bulk-mutations";
import {
  formatDeleteFolderDescription,
  summarizeFolderContents,
  type FolderDeletionSummary,
} from "../state/folder-item-mutations";
import type { LayoutSortDirection } from "../state/layout-ordering-mutations";
import type { AddMobileLinkInput } from "../state/mobile-mutations";
import ActionSheetModal, { type ActionSheetItem } from "./ActionSheetModal";
import AddLinkModal from "./AddLinkModal";
import BulkFolderLinksModal from "./BulkFolderLinksModal";
import ConfirmDialog from "./ConfirmDialog";
import FolderNameModal from "./FolderNameModal";

type ActiveFolderSubModal =
  | { kind: "addLink"; folder: BookmarkPage }
  | { kind: "addSubFolder"; folder: BookmarkPage }
  | { kind: "editLinks"; folderId: string }
  | { kind: "rename"; folder: BookmarkPage }
  | { kind: "delete"; folder: BookmarkPage };

interface FolderActionModalsProps {
  menuFolder: BookmarkPage | null;
  folders: BookmarkPage[];
  bookmarksById: Map<string, Bookmark>;
  onCloseMenu: () => void;
  onCreateLink: (input: AddMobileLinkInput) => boolean;
  onCreateFolder: (name: string, parentId?: string) => boolean;
  onRenameFolder: (folderId: string, name: string) => boolean;
  onDeleteFolder: (folderId: string) => boolean;
  onSaveFolderLinkEdits: (
    folderId: string,
    edits: BulkLinkEditInput[]
  ) => boolean;
  onDeleteFolderLinks: (
    folderId: string,
    bookmarkIds: string[],
    alsoDeleteFolder: boolean
  ) => boolean;
  onCopyFolderLinks: (urls: string[]) => void;
  onSortFolder: (folderId: string, direction: LayoutSortDirection) => boolean;
  onStartReorderFolder: (folderId: string) => void;
}

function formatFolderSubtitle(summary: FolderDeletionSummary): string {
  const { subFolderCount, linkCount } = summary;
  if (subFolderCount === 0 && linkCount === 0) {
    return "Empty folder";
  }

  const parts: string[] = [];
  if (subFolderCount > 0) {
    parts.push(
      `${subFolderCount} ${subFolderCount === 1 ? "sub-folder" : "sub-folders"}`
    );
  }
  if (linkCount > 0) {
    parts.push(`${linkCount} ${linkCount === 1 ? "link" : "links"}`);
  }
  return parts.join(" · ");
}

/**
 * Render the active folder action sheet or follow-up folder management modal.
 */
export default function FolderActionModals({
  menuFolder,
  folders,
  bookmarksById,
  onCloseMenu,
  onCreateLink,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onSaveFolderLinkEdits,
  onDeleteFolderLinks,
  onCopyFolderLinks,
  onSortFolder,
  onStartReorderFolder,
}: FolderActionModalsProps) {
  const [subModal, setSubModal] = useState<ActiveFolderSubModal | null>(null);

  function countDirectChildren(folder: BookmarkPage): number {
    const directSubFolders = folders.filter(
      (candidate) =>
        candidate.type === "custom" && candidate.parentId === folder.id
    ).length;
    return directSubFolders + (folder.bookmarkIds?.length ?? 0);
  }

  function buildActions(folder: BookmarkPage): ActionSheetItem[] {
    const actions: ActionSheetItem[] = [
      {
        label: "Add link here",
        description: "Save a new URL directly inside this folder.",
        onSelect: () => setSubModal({ kind: "addLink", folder }),
      },
      {
        label: "Add sub-folder",
        description: "Create a nested folder inside this folder.",
        onSelect: () => setSubModal({ kind: "addSubFolder", folder }),
      },
    ];

    if ((folder.bookmarkIds?.length ?? 0) > 0) {
      actions.push({
        label: "Edit links",
        description: "Inline edit, multi-select copy, or bulk delete links.",
        onSelect: () =>
          setSubModal({ kind: "editLinks", folderId: folder.id }),
      });
    }

    if (countDirectChildren(folder) >= 2) {
      actions.push(
        {
          label: "Reorder items",
          description: "Drag ⋮⋮ handles to customize item order.",
          onSelect: () => onStartReorderFolder(folder.id),
        },
        {
          label: "Sort A–Z",
          onSelect: () => onSortFolder(folder.id, "asc"),
        },
        {
          label: "Sort Z–A",
          onSelect: () => onSortFolder(folder.id, "desc"),
        }
      );
    }

    actions.push(
      {
        label: "Rename folder",
        onSelect: () => setSubModal({ kind: "rename", folder }),
      },
      {
        label: "Delete folder",
        danger: true,
        onSelect: () => setSubModal({ kind: "delete", folder }),
      }
    );

    return actions;
  }

  const menuSummary = menuFolder
    ? summarizeFolderContents(menuFolder.id, folders)
    : null;

  // Look up the live folder by ID so deleting links inside the modal refreshes immediately.
  const bulkEditFolder =
    subModal?.kind === "editLinks"
      ? folders.find((candidate) => candidate.id === subModal.folderId) ?? null
      : null;

  return (
    <>
      {menuFolder && menuSummary && (
        <ActionSheetModal
          title={menuFolder.name}
          subtitle={formatFolderSubtitle(menuSummary)}
          actions={buildActions(menuFolder)}
          onClose={onCloseMenu}
        />
      )}

      {subModal?.kind === "addLink" && (
        <AddLinkModal
          key={`add-link-${subModal.folder.id}`}
          folders={folders}
          lockedFolder={{
            id: subModal.folder.id,
            name: subModal.folder.name,
          }}
          onCreate={onCreateLink}
          onClose={() => setSubModal(null)}
        />
      )}

      {subModal?.kind === "addSubFolder" && (
        <FolderNameModal
          key={`add-sub-${subModal.folder.id}`}
          title="New sub-folder"
          description={`Inside "${subModal.folder.name}"`}
          submitLabel="Create Sub-folder"
          onSubmit={(name) => onCreateFolder(name, subModal.folder.id)}
          onClose={() => setSubModal(null)}
        />
      )}

      {bulkEditFolder && (
        <BulkFolderLinksModal
          key={`edit-links-${bulkEditFolder.id}`}
          folder={bulkEditFolder}
          folders={folders}
          bookmarksById={bookmarksById}
          onSaveEdits={onSaveFolderLinkEdits}
          onCopyUrls={onCopyFolderLinks}
          onDeleteLinks={onDeleteFolderLinks}
          onClose={() => setSubModal(null)}
        />
      )}

      {subModal?.kind === "rename" && (
        <FolderNameModal
          key={`rename-${subModal.folder.id}`}
          title="Rename folder"
          initialName={subModal.folder.name}
          submitLabel="Save Name"
          onSubmit={(name) => onRenameFolder(subModal.folder.id, name)}
          onClose={() => setSubModal(null)}
        />
      )}

      {subModal?.kind === "delete" && (
        <ConfirmDialog
          title="Delete folder?"
          description={formatDeleteFolderDescription(
            subModal.folder.name,
            summarizeFolderContents(subModal.folder.id, folders)
          )}
          confirmLabel="Delete Folder"
          isDanger
          onConfirm={() => {
            onDeleteFolder(subModal.folder.id);
            setSubModal(null);
          }}
          onCancel={() => setSubModal(null)}
        />
      )}
    </>
  );
}
