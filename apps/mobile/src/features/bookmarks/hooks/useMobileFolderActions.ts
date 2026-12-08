/**
 * React hook providing mobile folder rename and cascade-delete handlers
 * backed by pure state mutations.
 */

import { useCallback } from "react";
import type { TimberState } from "@timber/core";
import { copyBookmarkUrl } from "../services/copy-bookmark";
import {
    buildClipboardUrlsPayload,
    deleteFolderLinksInMobileState,
    saveFolderLinkEditsInMobileState,
    type BulkLinkEditInput,
} from "../state/folder-bulk-mutations";
import {
    deleteFolderInMobileState,
    renameFolderInMobileState,
} from "../state/folder-item-mutations";

interface UseMobileFolderActionsParams {
    state: TimberState | null;
    commitState: (nextState: TimberState) => void;
    setStatus: (status: string) => void;
    setError: (error: string) => void;
}

/**
 * Create handlers for renaming and reference-safe deleting custom folders on mobile.
 */
export function useMobileFolderActions({
    state,
    commitState,
    setStatus,
    setError,
}: UseMobileFolderActionsParams) {
    /**
     * Rename an existing custom folder and persist the updated catalog locally.
     */
    const handleRenameFolder = useCallback(
        (folderId: string, name: string): boolean => {
            try {
                setError("");
                const { nextState, folderName } = renameFolderInMobileState(state, {
                    folderId,
                    name,
                });
                commitState(nextState);
                setStatus(`Renamed folder to "${folderName}".`);
                return true;
            } catch (renameError) {
                setError(
                    renameError instanceof Error
                        ? renameError.message
                        : "Failed to rename folder."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    /**
     * Cascade-delete a custom folder and its sub-folders without removing bookmarks referenced elsewhere.
     */
    const handleDeleteFolder = useCallback(
        (folderId: string): boolean => {
            try {
                setError("");
                const { nextState, deletedFolderName } = deleteFolderInMobileState(
                    state,
                    folderId
                );
                commitState(nextState);
                setStatus(`Deleted folder "${deletedFolderName}".`);
                return true;
            } catch (deleteError) {
                setError(
                    deleteError instanceof Error
                        ? deleteError.message
                        : "Failed to delete folder."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    /**
     * Batch-save inline title and URL edits for bookmarks inside a custom folder.
     */
    const handleSaveFolderLinkEdits = useCallback(
        (folderId: string, edits: BulkLinkEditInput[]): boolean => {
            try {
                setError("");
                const { nextState, updatedCount } =
                    saveFolderLinkEditsInMobileState(state, folderId, edits);
                if (updatedCount === 0) {
                    setStatus("No link changes to save.");
                    return true;
                }
                commitState(nextState);
                setStatus(
                    `Updated ${updatedCount} ${updatedCount === 1 ? "link" : "links"}.`
                );
                return true;
            } catch (saveError) {
                setError(
                    saveError instanceof Error
                        ? saveError.message
                        : "Failed to save link edits."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    /**
     * Remove selected link instances from a folder and optionally delete the folder itself.
     */
    const handleDeleteFolderLinks = useCallback(
        (
            folderId: string,
            bookmarkIds: string[],
            alsoDeleteFolder: boolean
        ): boolean => {
            try {
                setError("");
                const result = deleteFolderLinksInMobileState(state, {
                    folderId,
                    bookmarkIds,
                    alsoDeleteFolder,
                });
                commitState(result.nextState);
                setStatus(
                    result.folderDeleted
                        ? `Deleted folder "${result.folderName}".`
                        : `Removed ${result.deletedCount} ${result.deletedCount === 1 ? "link" : "links"
                        } from "${result.folderName}".`
                );
                return true;
            } catch (deleteError) {
                setError(
                    deleteError instanceof Error
                        ? deleteError.message
                        : "Failed to delete selected links."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    /**
     * Copy one or more newline-separated URLs from the bulk editor to the clipboard.
     */
    const handleCopyFolderLinks = useCallback(
        async (urls: string[]): Promise<void> => {
            const payload = buildClipboardUrlsPayload(urls);
            if (payload.count === 0) return;

            try {
                setError("");
                await copyBookmarkUrl(payload.text);
                setStatus(
                    `${payload.count} ${payload.count === 1 ? "link" : "links"
                    } copied to clipboard.`
                );
            } catch (copyError) {
                setError(
                    copyError instanceof Error
                        ? copyError.message
                        : "Failed to copy links."
                );
            }
        },
        [setStatus, setError]
    );

    return {
        handleRenameFolder,
        handleDeleteFolder,
        handleSaveFolderLinkEdits,
        handleDeleteFolderLinks,
        handleCopyFolderLinks,
    };
}
