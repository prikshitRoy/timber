/**
 * Unit tests for mobile bulk folder link validation, batch saving,
 * reference-safe multi-delete (with optional folder deletion), and clipboard URL formatting.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    ROOT_FOLDER_KEY_PREFIX,
    createEmptyTestState,
    createTestBookmark,
    createTestFolder,
} from "@timber/core";
import {
    buildClipboardUrlsPayload,
    deleteFolderLinksInMobileState,
    saveFolderLinkEditsInMobileState,
    validateBulkLinkEdits,
} from "./folder-bulk-mutations.ts";

describe("validateBulkLinkEdits", () => {
    it("normalizes valid edits and falls back to trimmed URL when title is blank", () => {
        // Arrange
        const edits = [
            { id: "b-1", title: "  Docs  ", url: "  https://docs.example.com  " },
            { id: "b-2", title: "   ", url: "http://local.test/path" },
        ];

        // Act
        const { validUpdates, errors } = validateBulkLinkEdits(edits);

        // Assert
        assert.deepEqual(errors, []);
        assert.deepEqual(validUpdates, [
            { id: "b-1", title: "Docs", url: "https://docs.example.com" },
            { id: "b-2", title: "http://local.test/path", url: "http://local.test/path" },
        ]);
    });

    it("collects per-row errors for empty or unsupported protocols", () => {
        // Arrange
        const edits = [
            { id: "b-ok", title: "Valid", url: "https://ok.example" },
            { id: "b-js", title: "Bad", url: "javascript:alert(1)" },
            { id: "b-empty", title: "Empty", url: "   " },
        ];

        // Act
        const { validUpdates, errors } = validateBulkLinkEdits(edits);

        // Assert
        assert.equal(validUpdates.length, 1);
        assert.deepEqual(
            errors.map((item) => item.id),
            ["b-js", "b-empty"]
        );
    });
});

describe("saveFolderLinkEditsInMobileState", () => {
    it("saves changed edits in a cloned state and ignores unchanged rows without mutating input", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", title: "Old Title", url: "https://old.example" }),
            createTestBookmark({ id: "b-2", title: "Same", url: "https://same.example" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-work", name: "Work", bookmarkIds: ["b-1", "b-2"] })
        );

        // Act
        const { nextState, updatedCount } = saveFolderLinkEditsInMobileState(
            state,
            "f-work",
            [
                { id: "b-1", title: "New Title", url: "https://new.example" },
                { id: "b-2", title: "Same", url: "https://same.example" },
            ]
        );

        // Assert
        assert.equal(updatedCount, 1);
        assert.equal(nextState.bookmarks[0].title, "New Title");
        assert.equal(nextState.bookmarks[0].url, "https://new.example");
        assert.equal(state.bookmarks[0].title, "Old Title");
    });

    it("ignores edit entries targeting bookmarks outside the specified folder", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-in", title: "Inside", url: "https://in.example" }),
            createTestBookmark({ id: "b-out", title: "Outside", url: "https://out.example" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-work", name: "Work", bookmarkIds: ["b-in"] }),
            createTestFolder({ id: "f-other", name: "Other", bookmarkIds: ["b-out"] })
        );

        // Act
        const { nextState, updatedCount } = saveFolderLinkEditsInMobileState(
            state,
            "f-work",
            [
                { id: "b-in", title: "Updated Inside", url: "https://in.example" },
                { id: "b-out", title: "Hacked Outside", url: "https://evil.example" },
            ]
        );

        // Assert
        assert.equal(updatedCount, 1);
        assert.equal(
            nextState.bookmarks.find((b) => b.id === "b-out")?.title,
            "Outside"
        );
    });

    it("throws without applying partial updates when any edited link URL is invalid", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", title: "First", url: "https://first.example" }),
            createTestBookmark({ id: "b-2", title: "Second", url: "https://second.example" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-work", name: "Work", bookmarkIds: ["b-1", "b-2"] })
        );

        // Act / Assert
        assert.throws(
            () =>
                saveFolderLinkEditsInMobileState(state, "f-work", [
                    { id: "b-1", title: "Updated", url: "https://first.example" },
                    { id: "b-2", title: "Broken", url: "not-a-url" },
                ]),
            /1 link has an invalid http:\/\/ or https:\/\/ URL/
        );
        assert.equal(state.bookmarks[0].title, "First");
    });

    it("throws when state is null or folder does not exist", () => {
        // Arrange
        const state = createEmptyTestState();
        const allPageId = state.pages[0].id;

        // Act / Assert
        assert.throws(
            () => saveFolderLinkEditsInMobileState(null, "f-1", []),
            /Bookmark catalog is empty/
        );
        assert.throws(
            () => saveFolderLinkEditsInMobileState(state, "missing", []),
            /Folder not found/
        );
        assert.throws(
            () => saveFolderLinkEditsInMobileState(state, allPageId, []),
            /Folder not found/
        );
    });
});

describe("deleteFolderLinksInMobileState", () => {
    it("removes selected links from the folder, cleans childOrder, and keeps copies referenced elsewhere", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-shared", title: "Shared", url: "https://shared.example" }),
            createTestBookmark({ id: "b-only", title: "Only Here", url: "https://only.example" }),
            createTestBookmark({ id: "b-keep", title: "Keep", url: "https://keep.example" }),
        ];
        state.rootBookmarkIds = ["b-shared"];
        state.pages.push(
            createTestFolder({
                id: "f-work",
                name: "Work",
                bookmarkIds: ["b-shared", "b-only", "b-keep"],
                childOrder: ["bk:b-shared", "bk:b-only", "bk:b-keep"],
            })
        );

        // Act — pass duplicate ID to confirm deduplication
        const result = deleteFolderLinksInMobileState(state, {
            folderId: "f-work",
            bookmarkIds: ["b-shared", "b-only", "b-only"],
            alsoDeleteFolder: false,
        });

        // Assert
        assert.equal(result.deletedCount, 2);
        assert.equal(result.folderDeleted, false);
        assert.equal(result.folderName, "Work");

        const updatedFolder = result.nextState.pages.find((p) => p.id === "f-work");
        assert.deepEqual(updatedFolder?.bookmarkIds, ["b-keep"]);
        assert.deepEqual(updatedFolder?.childOrder, ["bk:b-keep"]);
        assert.deepEqual(
            result.nextState.bookmarks.map((b) => b.id),
            ["b-shared", "b-keep"]
        );
        // Input state remains unmutated
        assert.equal(state.bookmarks.length, 3);
    });

    it("cascade-deletes the folder and cleans rootOrder when alsoDeleteFolder is true", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", title: "One", url: "https://one.example" }),
            createTestBookmark({ id: "b-root", title: "Root Copy", url: "https://root.example" }),
        ];
        state.rootBookmarkIds = ["b-root"];
        state.pages.push(
            createTestFolder({
                id: "f-work",
                name: "Work",
                bookmarkIds: ["b-1", "b-root"],
            }),
            createTestFolder({ id: "f-keep", name: "Keep" })
        );
        state.rootOrder = [
            `${ROOT_FOLDER_KEY_PREFIX}f-work`,
            `${ROOT_FOLDER_KEY_PREFIX}f-keep`,
        ];

        // Act
        const result = deleteFolderLinksInMobileState(state, {
            folderId: "f-work",
            bookmarkIds: ["b-1", "b-root"],
            alsoDeleteFolder: true,
        });

        // Assert
        assert.equal(result.deletedCount, 2);
        assert.equal(result.folderDeleted, true);
        assert.equal(
            result.nextState.pages.some((p) => p.id === "f-work"),
            false
        );
        assert.deepEqual(result.nextState.rootOrder, [
            `${ROOT_FOLDER_KEY_PREFIX}f-keep`,
        ]);
        assert.deepEqual(
            result.nextState.bookmarks.map((b) => b.id),
            ["b-root"]
        );
    });

    it("throws when no matching folder bookmark IDs are selected or folder is missing", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-other", title: "Other", url: "https://other.example" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-work", name: "Work", bookmarkIds: [] }),
            createTestFolder({ id: "f-other", name: "Other", bookmarkIds: ["b-other"] })
        );

        // Act / Assert
        assert.throws(
            () =>
                deleteFolderLinksInMobileState(state, {
                    folderId: "f-work",
                    bookmarkIds: ["b-other"],
                }),
            /Select at least one link to delete/
        );
        assert.throws(
            () =>
                deleteFolderLinksInMobileState(null, {
                    folderId: "f-work",
                    bookmarkIds: ["b-other"],
                }),
            /Bookmark catalog is empty/
        );
        assert.throws(
            () =>
                deleteFolderLinksInMobileState(state, {
                    folderId: "missing",
                    bookmarkIds: ["b-other"],
                }),
            /Folder not found/
        );
    });
});

describe("buildClipboardUrlsPayload", () => {
    it("trims URLs, drops blanks, and joins with newlines", () => {
        // Arrange
        const urls = ["  https://a.example  ", "", "   ", "https://b.example"];

        // Act
        const payload = buildClipboardUrlsPayload(urls);

        // Assert
        assert.deepEqual(payload, {
            text: "https://a.example\nhttps://b.example",
            count: 2,
        });
    });

    it("returns an empty payload when no valid URLs are provided", () => {
        // Arrange / Act
        const payload = buildClipboardUrlsPayload(["", "   "]);

        // Assert
        assert.deepEqual(payload, { text: "", count: 0 });
    });
});
