/**
 * Unit tests for mobile folder rename, reference-safe cascade delete,
 * subtree content summarization, and confirmation copy formatting.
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
    deleteFolderInMobileState,
    formatDeleteFolderDescription,
    renameFolderInMobileState,
    summarizeFolderContents,
} from "./folder-item-mutations.ts";

describe("renameFolderInMobileState", () => {
    it("renames a custom folder and trims whitespace without mutating input state", () => {
        // Arrange
        const state = createEmptyTestState();
        state.pages.push(createTestFolder({ id: "f-work", name: "Work" }));

        // Act
        const { nextState, folderName } = renameFolderInMobileState(state, {
            folderId: "f-work",
            name: "  Engineering  ",
        });

        // Assert
        assert.equal(folderName, "Engineering");
        assert.equal(
            nextState.pages.find((p) => p.id === "f-work")?.name,
            "Engineering"
        );
        assert.equal(
            state.pages.find((p) => p.id === "f-work")?.name,
            "Work"
        );
    });

    it("throws when state is null", () => {
        // Arrange / Act / Assert
        assert.throws(
            () =>
                renameFolderInMobileState(null, {
                    folderId: "f-work",
                    name: "Renamed",
                }),
            /Bookmark catalog is empty/
        );
    });

    it("throws when the new folder name is blank or whitespace-only", () => {
        // Arrange
        const state = createEmptyTestState();
        state.pages.push(createTestFolder({ id: "f-work", name: "Work" }));

        // Act / Assert
        assert.throws(
            () =>
                renameFolderInMobileState(state, {
                    folderId: "f-work",
                    name: "   ",
                }),
            /Folder name is required/
        );
    });

    it("throws when the target folder does not exist", () => {
        // Arrange
        const state = createEmptyTestState();

        // Act / Assert
        assert.throws(
            () =>
                renameFolderInMobileState(state, {
                    folderId: "missing-id",
                    name: "Renamed",
                }),
            /Folder not found/
        );
    });

    it("refuses to rename the built-in system All Bookmarks page", () => {
        // Arrange
        const state = createEmptyTestState();
        const allPageId = state.pages[0].id;

        // Act / Assert
        assert.throws(
            () =>
                renameFolderInMobileState(state, {
                    folderId: allPageId,
                    name: "Hacked",
                }),
            /Folder not found/
        );
    });
});

describe("deleteFolderInMobileState", () => {
    it("deletes a top-level folder, its orphaned bookmarks, and its rootOrder entry without mutating input state", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", url: "https://a.example", title: "A" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-work", name: "Work", bookmarkIds: ["b-1"] }),
            createTestFolder({ id: "f-keep", name: "Keep" })
        );
        state.rootOrder = [
            `${ROOT_FOLDER_KEY_PREFIX}f-work`,
            `${ROOT_FOLDER_KEY_PREFIX}f-keep`,
        ];

        // Act
        const { nextState, deletedFolderName } = deleteFolderInMobileState(
            state,
            "f-work"
        );

        // Assert
        assert.equal(deletedFolderName, "Work");
        assert.equal(
            nextState.pages.some((p) => p.id === "f-work"),
            false
        );
        assert.deepEqual(nextState.bookmarks, []);
        assert.deepEqual(nextState.rootOrder, [
            `${ROOT_FOLDER_KEY_PREFIX}f-keep`,
        ]);
        assert.equal(
            state.pages.some((p) => p.id === "f-work"),
            true
        );
        assert.equal(state.bookmarks.length, 1);
    });

    it("cascade-deletes nested sub-folders and cleans up the parent childOrder", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-deep", url: "https://deep.example", title: "Deep" }),
        ];
        state.pages.push(
            createTestFolder({
                id: "f-parent",
                name: "Parent",
                childOrder: ["sf:f-child", "sf:f-sibling"],
            }),
            createTestFolder({
                id: "f-child",
                name: "Child",
                parentId: "f-parent",
            }),
            createTestFolder({
                id: "f-grandchild",
                name: "Grandchild",
                parentId: "f-child",
                bookmarkIds: ["b-deep"],
            }),
            createTestFolder({
                id: "f-sibling",
                name: "Sibling",
                parentId: "f-parent",
            })
        );

        // Act
        const { nextState } = deleteFolderInMobileState(state, "f-child");

        // Assert
        const remainingCustomIds = nextState.pages
            .filter((p) => p.type === "custom")
            .map((p) => p.id);
        assert.deepEqual(remainingCustomIds, ["f-parent", "f-sibling"]);
        assert.deepEqual(nextState.bookmarks, []);
        assert.deepEqual(
            nextState.pages.find((p) => p.id === "f-parent")?.childOrder,
            ["sf:f-sibling"]
        );
    });

    it("preserves bookmarks still referenced by root or surviving folders", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-root", url: "https://root.example", title: "Root Copy" }),
            createTestBookmark({ id: "b-shared", url: "https://shared.example", title: "Shared" }),
            createTestBookmark({ id: "b-only", url: "https://only.example", title: "Only Here" }),
        ];
        state.rootBookmarkIds = ["b-root"];
        state.pages.push(
            createTestFolder({
                id: "f-delete",
                name: "To Delete",
                bookmarkIds: ["b-root", "b-shared", "b-only"],
            }),
            createTestFolder({
                id: "f-survive",
                name: "Surviving",
                bookmarkIds: ["b-shared"],
            })
        );

        // Act
        const { nextState } = deleteFolderInMobileState(state, "f-delete");

        // Assert
        assert.deepEqual(
            nextState.bookmarks.map((b) => b.id),
            ["b-root", "b-shared"]
        );
    });

    it("throws when state is null", () => {
        // Arrange / Act / Assert
        assert.throws(
            () => deleteFolderInMobileState(null, "f-work"),
            /Bookmark catalog is empty/
        );
    });

    it("throws when the target folder is missing or is a system page", () => {
        // Arrange
        const state = createEmptyTestState();
        const allPageId = state.pages[0].id;

        // Act / Assert
        assert.throws(
            () => deleteFolderInMobileState(state, "missing-id"),
            /Folder not found/
        );
        assert.throws(
            () => deleteFolderInMobileState(state, allPageId),
            /Folder not found/
        );
    });
});

describe("summarizeFolderContents", () => {
    it("returns zero counts for an empty folder", () => {
        // Arrange
        const folders = [createTestFolder({ id: "f-empty", name: "Empty" })];

        // Act
        const summary = summarizeFolderContents("f-empty", folders);

        // Assert
        assert.deepEqual(summary, { subFolderCount: 0, linkCount: 0 });
    });

    it("counts nested sub-folders across depths and unique bookmark IDs within the subtree", () => {
        // Arrange
        const folders = [
            createTestFolder({
                id: "f-root",
                name: "Projects",
                bookmarkIds: ["b-1", "b-2"],
            }),
            createTestFolder({
                id: "f-sub-1",
                name: "Frontend",
                parentId: "f-root",
                bookmarkIds: ["b-2", "b-3"],
            }),
            createTestFolder({
                id: "f-sub-2",
                name: "CSS",
                parentId: "f-sub-1",
                bookmarkIds: ["b-4"],
            }),
            createTestFolder({
                id: "f-other",
                name: "Unrelated",
                bookmarkIds: ["b-99"],
            }),
        ];

        // Act
        const summary = summarizeFolderContents("f-root", folders);

        // Assert
        assert.deepEqual(summary, { subFolderCount: 2, linkCount: 4 });
    });

    it("returns zero counts when the folderId does not exist", () => {
        // Arrange
        const folders = [
            createTestFolder({ id: "f-1", name: "Work", bookmarkIds: ["b-1"] }),
        ];

        // Act
        const summary = summarizeFolderContents("missing-id", folders);

        // Assert
        assert.deepEqual(summary, { subFolderCount: 0, linkCount: 0 });
    });
});

describe("formatDeleteFolderDescription", () => {
    it("formats confirmation copy for an empty folder", () => {
        // Arrange / Act
        const message = formatDeleteFolderDescription("Reading", {
            subFolderCount: 0,
            linkCount: 0,
        });

        // Assert
        assert.equal(
            message,
            'Delete empty folder "Reading"? This can\'t be undone.'
        );
    });

    it("formats singular copy for one link only", () => {
        // Arrange / Act
        const message = formatDeleteFolderDescription("Reading", {
            subFolderCount: 0,
            linkCount: 1,
        });

        // Assert
        assert.equal(
            message,
            'Delete "Reading" and 1 link inside it? Copies saved in other folders or root will stay intact.'
        );
    });

    it("formats plural copy for sub-folders only", () => {
        // Arrange / Act
        const message = formatDeleteFolderDescription("Projects", {
            subFolderCount: 2,
            linkCount: 0,
        });

        // Assert
        assert.equal(
            message,
            'Delete "Projects" and 2 nested sub-folders? This can\'t be undone.'
        );
    });

    it("formats combined copy for nested sub-folders and links", () => {
        // Arrange / Act
        const message = formatDeleteFolderDescription("Projects", {
            subFolderCount: 1,
            linkCount: 3,
        });

        // Assert
        assert.equal(
            message,
            'Delete "Projects", 1 nested sub-folder, and 3 links inside them? Copies saved in other folders or root will stay intact.'
        );
    });
});
