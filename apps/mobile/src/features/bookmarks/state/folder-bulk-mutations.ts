/**
 * Pure validation, state-transition, and clipboard-formatting helpers for
 * bulk-editing, copying, and deleting bookmarks inside a mobile custom folder.
 */

import {
    ROOT_FOLDER_KEY_PREFIX,
    deleteBookmarkInstanceInState,
    deletePageInState,
    isSupportedBookmarkUrl,
    updateBookmarksInState,
    type BookmarkPage,
    type TimberState,
} from "@timber/core";
import { cloneOrCreateMobileState } from "./mobile-mutations.ts";

const FOLDER_BOOKMARK_KEY_PREFIX = "bk:";

export interface BulkLinkEditInput {
    id: string;
    title: string;
    url: string;
}

export interface BulkLinkValidationError {
    id: string;
    message: string;
}

export interface SaveFolderLinkEditsResult {
    nextState: TimberState;
    updatedCount: number;
}

export interface DeleteFolderLinksInput {
    folderId: string;
    bookmarkIds: string[];
    alsoDeleteFolder?: boolean;
}

export interface DeleteFolderLinksResult {
    nextState: TimberState;
    deletedCount: number;
    folderDeleted: boolean;
    folderName: string;
}

export interface ClipboardUrlsPayload {
    text: string;
    count: number;
}

/**
 * Validate and normalize staged bulk link edits, returning sanitized updates alongside per-row errors.
 */
export function validateBulkLinkEdits(edits: BulkLinkEditInput[]): {
    validUpdates: BulkLinkEditInput[];
    errors: BulkLinkValidationError[];
} {
    const validUpdates: BulkLinkEditInput[] = [];
    const errors: BulkLinkValidationError[] = [];

    for (const edit of edits) {
        const trimmedUrl = edit.url.trim();
        if (!isSupportedBookmarkUrl(trimmedUrl)) {
            errors.push({
                id: edit.id,
                message: "Please enter a valid http:// or https:// URL.",
            });
            continue;
        }

        validUpdates.push({
            id: edit.id,
            title: edit.title.trim() || trimmedUrl,
            url: trimmedUrl,
        });
    }

    return { validUpdates, errors };
}

/**
 * Batch-save validated title and URL edits for bookmarks belonging to a custom folder.
 */
export function saveFolderLinkEditsInMobileState(
    state: TimberState | null,
    folderId: string,
    edits: BulkLinkEditInput[]
): SaveFolderLinkEditsResult {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const targetFolder = findCustomFolder(state.pages, folderId.trim());
    if (!targetFolder) {
        throw new Error("Folder not found.");
    }

    const folderBookmarkIds = new Set(targetFolder.bookmarkIds ?? []);
    const relevantEdits = edits.filter((edit) => folderBookmarkIds.has(edit.id));

    const { validUpdates, errors } = validateBulkLinkEdits(relevantEdits);
    if (errors.length > 0) {
        const label = errors.length === 1 ? "link has an invalid" : "links have invalid";
        throw new Error(
            `${errors.length} ${label} http:// or https:// URL. Fix highlighted links before saving.`
        );
    }

    const nextState = cloneOrCreateMobileState(state);
    const bookmarksById = new Map(
        nextState.bookmarks.map((bookmark) => [bookmark.id, bookmark] as const)
    );

    // Only persist rows whose title or URL actually changed so unchanged timestamps stay intact.
    const changedUpdates = validUpdates.filter((update) => {
        const existing = bookmarksById.get(update.id);
        if (!existing) return false;
        return existing.title !== update.title || existing.url !== update.url;
    });

    if (changedUpdates.length > 0) {
        updateBookmarksInState(nextState, changedUpdates);
    }

    return {
        nextState,
        updatedCount: changedUpdates.length,
    };
}

/**
 * Remove selected bookmark instances from a folder (keeping copies elsewhere intact)
 * and optionally cascade-delete the folder itself.
 */
export function deleteFolderLinksInMobileState(
    state: TimberState | null,
    input: DeleteFolderLinksInput
): DeleteFolderLinksResult {
    if (!state) {
        throw new Error("Bookmark catalog is empty.");
    }

    const targetFolder = findCustomFolder(state.pages, input.folderId.trim());
    if (!targetFolder) {
        throw new Error("Folder not found.");
    }

    const folderBookmarkIds = new Set(targetFolder.bookmarkIds ?? []);
    const uniqueIdsToDelete = Array.from(new Set(input.bookmarkIds)).filter((id) =>
        folderBookmarkIds.has(id)
    );

    if (uniqueIdsToDelete.length === 0) {
        throw new Error("Select at least one link to delete.");
    }

    const nextState = cloneOrCreateMobileState(state);

    for (const bookmarkId of uniqueIdsToDelete) {
        deleteBookmarkInstanceInState(nextState, bookmarkId, {
            kind: "folder",
            folderId: targetFolder.id,
        });
    }

    const shouldDeleteFolder = Boolean(input.alsoDeleteFolder);

    if (shouldDeleteFolder) {
        deletePageInState(nextState, targetFolder.id);
        if (nextState.rootOrder) {
            const rootFolderKey = `${ROOT_FOLDER_KEY_PREFIX}${targetFolder.id}`;
            nextState.rootOrder = nextState.rootOrder.filter(
                (key) => key !== rootFolderKey
            );
        }
    } else {
        const survivingFolder = findCustomFolder(nextState.pages, targetFolder.id);
        if (survivingFolder?.childOrder) {
            const removedChildKeys = new Set(
                uniqueIdsToDelete.map((id) => `${FOLDER_BOOKMARK_KEY_PREFIX}${id}`)
            );
            survivingFolder.childOrder = survivingFolder.childOrder.filter(
                (key) => !removedChildKeys.has(key)
            );
        }
    }

    return {
        nextState,
        deletedCount: uniqueIdsToDelete.length,
        folderDeleted: shouldDeleteFolder,
        folderName: targetFolder.name,
    };
}

/**
 * Trim, filter, and join selected URLs into a newline-separated clipboard string.
 */
export function buildClipboardUrlsPayload(urls: string[]): ClipboardUrlsPayload {
    const cleanedUrls = urls
        .map((url) => url.trim())
        .filter((url) => url.length > 0);

    return {
        text: cleanedUrls.join("\n"),
        count: cleanedUrls.length,
    };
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
