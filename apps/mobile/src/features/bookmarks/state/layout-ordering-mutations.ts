/**
 * Pure state-transition helpers for sorting (A-Z / Z-A) and persisting custom
 * drag-reordered layouts for root tiles and folder children in mobile TimberState.
 */

import {
    computeRootTiles,
    getOrderedFolderChildren,
    setFolderChildOrderInState,
    sortAlphabetically,
    tileLabel,
    type Bookmark,
    type BookmarkPage,
    type TimberState,
} from "@timber/core";
import { cloneOrCreateMobileState } from "./mobile-mutations.ts";

export type LayoutSortDirection = "asc" | "desc";

/**
 * Sort all top-level root folders and links alphabetically (A-Z or Z-A) and store in rootOrder.
 */
export function sortRootTilesInMobileState(
    state: TimberState | null,
    direction: LayoutSortDirection
): { nextState: TimberState; count: number } {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const nextState = cloneOrCreateMobileState(state);
    const tiles = computeRootTiles(nextState);
    const sortedKeys = sortAlphabetically(
        tiles.map((tile) => ({ key: tile.key, label: tileLabel(tile) })),
        direction
    );

    nextState.rootOrder = sortedKeys;
    return { nextState, count: sortedKeys.length };
}

/**
 * Persist a custom top-level rootOrder, filtering stale/duplicate keys and preserving any unlisted items.
 */
export function reorderRootTilesInMobileState(
    state: TimberState | null,
    proposedOrder: string[]
): { nextState: TimberState } {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const nextState = cloneOrCreateMobileState(state);
    const currentKeys = computeRootTiles(nextState).map((tile) => tile.key);
    nextState.rootOrder = normalizeOrderKeys(currentKeys, proposedOrder);

    return { nextState };
}

/**
 * Sort a custom folder's direct sub-folders and bookmarks alphabetically (A-Z or Z-A).
 */
export function sortFolderChildrenInMobileState(
    state: TimberState | null,
    folderId: string,
    direction: LayoutSortDirection
): { nextState: TimberState; folderName: string; count: number } {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const nextState = cloneOrCreateMobileState(state);
    const targetFolder = findCustomFolder(nextState.pages, folderId.trim());
    if (!targetFolder) {
        throw new Error("Folder not found.");
    }

    const children = resolveDirectFolderChildren(nextState, targetFolder);
    const sortedKeys = sortAlphabetically(children, direction);
    setFolderChildOrderInState(nextState, targetFolder.id, sortedKeys);

    return {
        nextState,
        folderName: targetFolder.name,
        count: sortedKeys.length,
    };
}

/**
 * Persist a custom childOrder for a folder, filtering stale/duplicate keys and preserving any unlisted children.
 */
export function reorderFolderChildrenInMobileState(
    state: TimberState | null,
    folderId: string,
    proposedOrder: string[]
): { nextState: TimberState } {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const nextState = cloneOrCreateMobileState(state);
    const targetFolder = findCustomFolder(nextState.pages, folderId.trim());
    if (!targetFolder) {
        throw new Error("Folder not found.");
    }

    const currentKeys = resolveDirectFolderChildren(nextState, targetFolder).map(
        (child) => child.key
    );
    const normalizedOrder = normalizeOrderKeys(currentKeys, proposedOrder);
    setFolderChildOrderInState(nextState, targetFolder.id, normalizedOrder);

    return { nextState };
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

function resolveDirectFolderChildren(
    state: TimberState,
    folder: BookmarkPage
) {
    const customFolders = state.pages.filter((page) => page.type === "custom");
    const bookmarksById = new Map<string, Bookmark>(
        state.bookmarks.map((bookmark) => [bookmark.id, bookmark] as const)
    );

    return getOrderedFolderChildren(folder, customFolders, bookmarksById);
}

// Keep only valid unique keys in proposed order, then append any omitted current keys so nothing is lost.
function normalizeOrderKeys(
    currentKeys: string[],
    proposedOrder: string[]
): string[] {
    const validSet = new Set(currentKeys);
    const seen = new Set<string>();
    const normalized: string[] = [];

    for (const key of proposedOrder) {
        if (validSet.has(key) && !seen.has(key)) {
            normalized.push(key);
            seen.add(key);
        }
    }

    for (const key of currentKeys) {
        if (!seen.has(key)) {
            normalized.push(key);
            seen.add(key);
        }
    }

    return normalized;
}
