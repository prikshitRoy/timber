/**
 * React hook providing mobile folder rename and cascade-delete handlers
 * backed by pure state mutations.
 */

import { useCallback } from "react";
import type { TimberState } from "@timber/core";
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

    return {
        handleRenameFolder,
        handleDeleteFolder,
    };
}
