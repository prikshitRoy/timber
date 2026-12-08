/**
 * Unit tests for mobile root and folder alphabetical sorting and custom order persistence.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    ROOT_FOLDER_KEY_PREFIX,
    ROOT_LINK_KEY_PREFIX,
    createEmptyTestState,
    createTestBookmark,
    createTestFolder,
} from "@timber/core";
import {
    reorderFolderChildrenInMobileState,
    reorderRootTilesInMobileState,
    sortFolderChildrenInMobileState,
    sortRootTilesInMobileState,
} from "./layout-ordering-mutations.ts";

describe("sortRootTilesInMobileState", () => {
    it("sorts top-level folders and root bookmarks A-Z without mutating input state", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-zeta", url: "https://z.example", title: "Zeta" }),
            createTestBookmark({ id: "b-alpha", url: "https://a.example", title: "Alpha" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-mid", name: "Middle" }),
            createTestFolder({ id: "f-nested", name: "AAA Nested", parentId: "f-mid" })
        );
        state.rootOrder = [
            `${ROOT_LINK_KEY_PREFIX}b-zeta`,
            `${ROOT_FOLDER_KEY_PREFIX}f-mid`,
            `${ROOT_LINK_KEY_PREFIX}b-alpha`,
        ];

        // Act
        const { nextState, count } = sortRootTilesInMobileState(state, "asc");

        // Assert
        assert.equal(count, 3);
        assert.deepEqual(nextState.rootOrder, [
            `${ROOT_LINK_KEY_PREFIX}b-alpha`,
            `${ROOT_FOLDER_KEY_PREFIX}f-mid`,
            `${ROOT_LINK_KEY_PREFIX}b-zeta`,
        ]);
        assert.deepEqual(state.rootOrder, [
            `${ROOT_LINK_KEY_PREFIX}b-zeta`,
            `${ROOT_FOLDER_KEY_PREFIX}f-mid`,
            `${ROOT_LINK_KEY_PREFIX}b-alpha`,
        ]);
    });

    it("sorts top-level root items Z-A", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", url: "https://a.example", title: "Alpha" }),
        ];
        state.pages.push(createTestFolder({ id: "f-1", name: "Zebra" }));

        // Act
        const { nextState } = sortRootTilesInMobileState(state, "desc");

        // Assert
        assert.deepEqual(nextState.rootOrder, [
            `${ROOT_FOLDER_KEY_PREFIX}f-1`,
            `${ROOT_LINK_KEY_PREFIX}b-1`,
        ]);
    });

    it("throws when state is null", () => {
        // Arrange / Act / Assert
        assert.throws(
            () => sortRootTilesInMobileState(null, "asc"),
            /Bookmark catalog is empty/
        );
    });
});

describe("reorderRootTilesInMobileState", () => {
    it("persists a custom rootOrder while stripping unknown or duplicate keys and keeping omitted tiles", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", url: "https://a.example", title: "Alpha" }),
            createTestBookmark({ id: "b-2", url: "https://b.example", title: "Beta" }),
        ];
        state.pages.push(createTestFolder({ id: "f-1", name: "Work" }));

        // Act
        const { nextState } = reorderRootTilesInMobileState(state, [
            `${ROOT_FOLDER_KEY_PREFIX}f-1`,
            "lk:stale-id",
            `${ROOT_FOLDER_KEY_PREFIX}f-1`,
            `${ROOT_LINK_KEY_PREFIX}b-2`,
        ]);

        // Assert
        assert.deepEqual(nextState.rootOrder, [
            `${ROOT_FOLDER_KEY_PREFIX}f-1`,
            `${ROOT_LINK_KEY_PREFIX}b-2`,
            `${ROOT_LINK_KEY_PREFIX}b-1`,
        ]);
    });

    it("throws when state is null", () => {
        // Arrange / Act / Assert
        assert.throws(
            () => reorderRootTilesInMobileState(null, []),
            /Bookmark catalog is empty/
        );
    });
});

describe("sortFolderChildrenInMobileState", () => {
    it("sorts direct sub-folders and bookmarks inside a folder A-Z and Z-A without mutating input state", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-docs", url: "https://docs.example", title: "Docs" }),
            createTestBookmark({ id: "b-api", url: "https://api.example", title: "API" }),
        ];
        state.pages.push(
            createTestFolder({
                id: "f-work",
                name: "Work",
                bookmarkIds: ["b-docs", "b-api"],
            }),
            createTestFolder({
                id: "f-design",
                name: "Design",
                parentId: "f-work",
            })
        );

        // Act
        const ascResult = sortFolderChildrenInMobileState(state, "f-work", "asc");
        const descResult = sortFolderChildrenInMobileState(state, "f-work", "desc");

        // Assert
        assert.equal(ascResult.folderName, "Work");
        assert.equal(ascResult.count, 3);
        assert.deepEqual(
            ascResult.nextState.pages.find((p) => p.id === "f-work")?.childOrder,
            ["bk:b-api", "sf:f-design", "bk:b-docs"]
        );
        assert.deepEqual(
            descResult.nextState.pages.find((p) => p.id === "f-work")?.childOrder,
            ["bk:b-docs", "sf:f-design", "bk:b-api"]
        );
        assert.equal(
            state.pages.find((p) => p.id === "f-work")?.childOrder,
            undefined
        );
    });

    it("throws when folderId is missing or targets the system All Bookmarks page", () => {
        // Arrange
        const state = createEmptyTestState();
        const allPageId = state.pages[0].id;

        // Act / Assert
        assert.throws(
            () => sortFolderChildrenInMobileState(state, "missing", "asc"),
            /Folder not found/
        );
        assert.throws(
            () => sortFolderChildrenInMobileState(state, allPageId, "asc"),
            /Folder not found/
        );
    });
});

describe("reorderFolderChildrenInMobileState", () => {
    it("persists a custom childOrder while ignoring invalid keys and retaining omitted children", () => {
        // Arrange
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", url: "https://1.example", title: "One" }),
            createTestBookmark({ id: "b-2", url: "https://2.example", title: "Two" }),
        ];
        state.pages.push(
            createTestFolder({
                id: "f-work",
                name: "Work",
                bookmarkIds: ["b-1", "b-2"],
            }),
            createTestFolder({
                id: "f-sub",
                name: "Sub",
                parentId: "f-work",
            })
        );

        // Act
        const { nextState } = reorderFolderChildrenInMobileState(state, "f-work", [
            "sf:f-sub",
            "bk:nonexistent",
            "bk:b-2",
        ]);

        // Assert
        assert.deepEqual(
            nextState.pages.find((p) => p.id === "f-work")?.childOrder,
            ["sf:f-sub", "bk:b-2", "bk:b-1"]
        );
    });

    it("throws when state is null or folder does not exist", () => {
        // Arrange
        const state = createEmptyTestState();

        // Act / Assert
        assert.throws(
            () => reorderFolderChildrenInMobileState(null, "f-1", []),
            /Bookmark catalog is empty/
        );
        assert.throws(
            () => reorderFolderChildrenInMobileState(state, "missing", []),
            /Folder not found/
        );
    });
});
