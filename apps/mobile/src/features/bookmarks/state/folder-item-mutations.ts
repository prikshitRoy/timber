/**
 * Pure state-transition and summary helpers for renaming and deleting custom folders
 * in mobile TimberState, delegating core tree mutations to @timber/core.
 */

import {
    ROOT_FOLDER_KEY_PREFIX,
    deletePageInState,
    renamePageInState,
    type BookmarkPage,
    type TimberState,
} from "@timber/core";
import { cloneOrCreateMobileState } from "./mobile-mutations.ts";

export interface RenameMobileFolderInput {
    folderId: string;
    name: string;
}

export interface FolderDeletionSummary {
    subFolderCount: number;
    linkCount: number;
}

/**
 * Rename an existing custom folder in a cloned TimberState without mutating the input.
 */
export function renameFolderInMobileState(
    state: TimberState | null,
    input: RenameMobileFolderInput
): { nextState: TimberState; folderName: string } {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const trimmedName = input.name.trim();
    if (!trimmedName) {
        throw new Error("Folder name is required.");
    }

    const trimmedFolderId = input.folderId.trim();
    const targetFolder = findCustomFolder(state.pages, trimmedFolderId);
    if (!targetFolder) {
        throw new Error("Folder not found.");
    }

    const nextState = cloneOrCreateMobileState(state);
    renamePageInState(nextState, targetFolder.id, trimmedName);

    return { nextState, folderName: trimmedName };
}

/**
 * Cascade-delete a custom folder and its nested sub-folders while preserving
 * bookmarks still referenced by root or surviving folders.
 */
export function deleteFolderInMobileState(
    state: TimberState | null,
    folderId: string
): { nextState: TimberState; deletedFolderName: string } {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const trimmedFolderId = folderId.trim();
    const targetFolder = findCustomFolder(state.pages, trimmedFolderId);
    if (!targetFolder) {
        throw new Error("Folder not found.");
    }

    const nextState = cloneOrCreateMobileState(state);
    deletePageInState(nextState, targetFolder.id);

    // Clean up any top-level rootOrder key left behind for the deleted folder.
    if (nextState.rootOrder) {
        const folderKey = `${ROOT_FOLDER_KEY_PREFIX}${targetFolder.id}`;
        nextState.rootOrder = nextState.rootOrder.filter(
            (key) => key !== folderKey
        );
    }

    return { nextState, deletedFolderName: targetFolder.name };
}

/**
 * Count nested sub-folders and unique bookmark IDs inside a folder subtree
 * so the delete confirmation dialog can preview the exact impact.
 */
export function summarizeFolderContents(
    folderId: string,
    folders: BookmarkPage[]
): FolderDeletionSummary {
    const rootFolder = findCustomFolder(folders, folderId.trim());
    if (!rootFolder) {
        return { subFolderCount: 0, linkCount: 0 };
    }

    const subtreeIds = collectSubtreeFolderIds(rootFolder.id, folders);
    const uniqueBookmarkIds = new Set<string>();

    for (const folder of folders) {
        if (!subtreeIds.has(folder.id)) continue;
        for (const bookmarkId of folder.bookmarkIds ?? []) {
            uniqueBookmarkIds.add(bookmarkId);
        }
    }

    return {
        subFolderCount: subtreeIds.size - 1,
        linkCount: uniqueBookmarkIds.size,
    };
}

/**
 * Build a clear user-facing confirmation message describing what deleting a folder removes.
 */
export function formatDeleteFolderDescription(
    folderName: string,
    summary: FolderDeletionSummary
): string {
    const { subFolderCount, linkCount } = summary;
    const subFolderLabel =
        subFolderCount === 1 ? "sub-folder" : "sub-folders";
    const linkLabel = linkCount === 1 ? "link" : "links";

    if (subFolderCount === 0 && linkCount === 0) {
        return `Delete empty folder "${folderName}"? This can't be undone.`;
    }

    if (subFolderCount === 0) {
        return `Delete "${folderName}" and ${linkCount} ${linkLabel} inside it? Copies saved in other folders or root will stay intact.`;
    }

    if (linkCount === 0) {
        return `Delete "${folderName}" and ${subFolderCount} nested ${subFolderLabel}? This can't be undone.`;
    }

    return `Delete "${folderName}", ${subFolderCount} nested ${subFolderLabel}, and ${linkCount} ${linkLabel} inside them? Copies saved in other folders or root will stay intact.`;
}

function findCustomFolder(
    pages: BookmarkPage[],
    folderId: string
): BookmarkPage | undefined {
    if (!folderId) return undefined;
    return pages.find(
        (page) => page.type === "custom" && page.id === folderId
    );
}

function collectSubtreeFolderIds(
    rootFolderId: string,
    folders: BookmarkPage[]
): Set<string> {
    const subtreeIds = new Set<string>([rootFolderId]);
    let grew = true;

    // Iterate until no deeper descendants remain; Set membership prevents infinite loops on cyclic data.
    while (grew) {
        grew = false;
        for (const candidate of folders) {
            if (
                candidate.type === "custom" &&
                candidate.parentId &&
                subtreeIds.has(candidate.parentId) &&
                !subtreeIds.has(candidate.id)
            ) {
                subtreeIds.add(candidate.id);
                grew = true;
            }
        }
    }

    return subtreeIds;
}
