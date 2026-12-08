/**
 * React hook providing mobile root and folder sort (A-Z / Z-A) and custom
 * drag-reorder persistence handlers backed by pure layout mutations.
 */

import { useCallback } from "react";
import type { TimberState } from "@timber/core";
import {
    reorderFolderChildrenInMobileState,
    reorderRootTilesInMobileState,
    sortFolderChildrenInMobileState,
    sortRootTilesInMobileState,
    type LayoutSortDirection,
} from "../state/layout-ordering-mutations";

interface UseMobileLayoutActionsParams {
    state: TimberState | null;
    commitState: (nextState: TimberState) => void;
    setStatus: (status: string) => void;
    setError: (error: string) => void;
}

/**
 * Create handlers for sorting and reordering top-level root tiles and folder contents on mobile.
 */
export function useMobileLayoutActions({
    state,
    commitState,
    setStatus,
    setError,
}: UseMobileLayoutActionsParams) {
    /**
     * Sort top-level root folders and bookmarks A-Z or Z-A.
     */
    const handleSortRoot = useCallback(
        (direction: LayoutSortDirection): boolean => {
            try {
                setError("");
                const { nextState } = sortRootTilesInMobileState(state, direction);
                commitState(nextState);
                setStatus(
                    direction === "asc"
                        ? "Sorted root items A–Z."
                        : "Sorted root items Z–A."
                );
                return true;
            } catch (sortError) {
                setError(
                    sortError instanceof Error
                        ? sortError.message
                        : "Failed to sort root items."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    /**
     * Persist a custom drag-reordered top-level root layout.
     */
    const handleReorderRoot = useCallback(
        (nextOrder: string[]): boolean => {
            try {
                setError("");
                const { nextState } = reorderRootTilesInMobileState(state, nextOrder);
                commitState(nextState);
                setStatus("Saved root layout order.");
                return true;
            } catch (reorderError) {
                setError(
                    reorderError instanceof Error
                        ? reorderError.message
                        : "Failed to save root layout order."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    /**
     * Sort a folder's direct sub-folders and links A-Z or Z-A.
     */
    const handleSortFolder = useCallback(
        (folderId: string, direction: LayoutSortDirection): boolean => {
            try {
                setError("");
                const { nextState, folderName } = sortFolderChildrenInMobileState(
                    state,
                    folderId,
                    direction
                );
                commitState(nextState);
                setStatus(
                    direction === "asc"
                        ? `Sorted "${folderName}" A–Z.`
                        : `Sorted "${folderName}" Z–A.`
                );
                return true;
            } catch (sortError) {
                setError(
                    sortError instanceof Error
                        ? sortError.message
                        : "Failed to sort folder."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    /**
     * Persist a custom drag-reordered direct child layout inside a folder.
     */
    const handleReorderFolder = useCallback(
        (folderId: string, nextOrder: string[]): boolean => {
            try {
                setError("");
                const { nextState } = reorderFolderChildrenInMobileState(
                    state,
                    folderId,
                    nextOrder
                );
                commitState(nextState);
                setStatus("Saved folder order.");
                return true;
            } catch (reorderError) {
                setError(
                    reorderError instanceof Error
                        ? reorderError.message
                        : "Failed to save folder order."
                );
                return false;
            }
        },
        [state, commitState, setStatus, setError]
    );

    return {
        handleSortRoot,
        handleReorderRoot,
        handleSortFolder,
        handleReorderFolder,
    };
}
