/**
 * Unit tests for duplicate URL instance counting, single-instance deletion,
 * delete-all-by-URL, and legacy shared-ID splitting.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    createEmptyTestState,
    createTestBookmark,
    createTestFolder,
} from "../../testing/test-state-factory.ts";
import {
    countBookmarkInstances,
    countBookmarkInstancesInState,
    deleteAllBookmarksWithSameUrlInState,
    deleteBookmarkInstanceInState,
    splitSharedBookmarkInstancesInState,
} from "./bookmark-instances.ts";

describe("countBookmarkInstances", () => {
    it("counts all placements sharing the same normalizedUrl across root and folders", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", url: "https://example.com", title: "Work" }),
            createTestBookmark({ id: "b-2", url: "https://EXAMPLE.com/", title: "Personal" }),
            createTestBookmark({ id: "b-3", url: "https://example.com/", title: "Root Copy" }),
            createTestBookmark({ id: "b-other", url: "https://other.example.com", title: "Other" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-1", name: "Work", bookmarkIds: ["b-1"] }),
            createTestFolder({ id: "f-2", name: "Personal", bookmarkIds: ["b-2"] })
        );
        state.rootBookmarkIds = ["b-3", "b-other"];

        assert.equal(countBookmarkInstancesInState(state, "b-1"), 3);
        assert.equal(countBookmarkInstancesInState(state, "b-other"), 1);
        assert.equal(countBookmarkInstancesInState(state, "missing"), 0);
        // Fallback without bookmarks list still counts single-ID placements.
        assert.equal(
            countBookmarkInstances("b-1", state.pages, state.rootBookmarkIds),
            1
        );
    });
});

describe("deleteBookmarkInstanceInState", () => {
    it("deletes only the root copy and cleans rootOrder without touching folder copies", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-root", url: "https://example.com", title: "Root" }),
            createTestBookmark({ id: "b-folder", url: "https://example.com", title: "Folder" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-1", name: "Dev", bookmarkIds: ["b-folder"] })
        );
        state.rootBookmarkIds = ["b-root"];
        state.rootOrder = ["lk:b-root", "tf:f-1"];

        deleteBookmarkInstanceInState(state, "b-root", { kind: "root" });

        assert.deepEqual(state.rootBookmarkIds, []);
        assert.deepEqual(state.rootOrder, ["tf:f-1"]);
        assert.deepEqual(
            state.bookmarks.map((b) => b.id),
            ["b-folder"]
        );
    });

    it("deletes only the folder copy, cleans childOrder and bookmarkSources, and throws on missing folder", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", url: "https://example.com", title: "A" }),
            createTestBookmark({ id: "b-2", url: "https://example.com", title: "B" }),
        ];
        state.bookmarkSources = [
            {
                id: "occ-1",
                bookmarkId: "b-1",
                sourceId: "source-1",
                nativeBookmarkId: "n-1",
                title: "A",
                folderPath: ["Bookmarks bar", "Folder A"],
            },
        ];
        state.pages.push(
            createTestFolder({
                id: "f-1",
                name: "Folder A",
                bookmarkIds: ["b-1"],
                childOrder: ["bk:b-1", "sf:f-sub"],
            }),
            createTestFolder({ id: "f-2", name: "Folder B", bookmarkIds: ["b-2"] })
        );

        deleteBookmarkInstanceInState(state, "b-1", {
            kind: "folder",
            folderId: "f-1",
        });

        const folderA = state.pages.find((p) => p.id === "f-1");
        assert.deepEqual(folderA?.bookmarkIds, []);
        assert.deepEqual(folderA?.childOrder, ["sf:f-sub"]);
        assert.deepEqual(
            state.bookmarks.map((b) => b.id),
            ["b-2"]
        );
        assert.equal(state.bookmarkSources.length, 0);

        assert.throws(
            () =>
                deleteBookmarkInstanceInState(state, "b-2", {
                    kind: "folder",
                    folderId: "no-such-folder",
                }),
            /Custom page not found/
        );
    });
});

describe("deleteAllBookmarksWithSameUrlInState", () => {
    it("removes every independent copy matching normalizedUrl while preserving other URLs", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-1", url: "https://dup.example.com", title: "Copy 1" }),
            createTestBookmark({ id: "b-2", url: "https://DUP.example.com/", title: "Copy 2" }),
            createTestBookmark({ id: "b-keep", url: "https://keep.example.com", title: "Keep" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-1", name: "A", bookmarkIds: ["b-1", "b-keep"] }),
            createTestFolder({ id: "f-2", name: "B", bookmarkIds: ["b-2"] })
        );
        state.rootBookmarkIds = ["b-1"];

        deleteAllBookmarksWithSameUrlInState(state, "b-1");

        assert.deepEqual(
            state.bookmarks.map((b) => b.id),
            ["b-keep"]
        );
        assert.deepEqual(state.rootBookmarkIds, []);
        assert.deepEqual(
            state.pages.find((p) => p.id === "f-1")?.bookmarkIds,
            ["b-keep"]
        );
        assert.deepEqual(state.pages.find((p) => p.id === "f-2")?.bookmarkIds, []);
    });
});

describe("splitSharedBookmarkInstancesInState", () => {
    it("splits legacy shared IDs across root and folders, rewrites childOrder, and is idempotent", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "shared-1", url: "https://example.com", title: "Shared" }),
        ];
        state.rootBookmarkIds = ["shared-1"];
        state.pages.push(
            createTestFolder({
                id: "f-1",
                name: "Folder 1",
                bookmarkIds: ["shared-1"],
                childOrder: ["bk:shared-1"],
            }),
            createTestFolder({
                id: "f-2",
                name: "Folder 2",
                bookmarkIds: ["shared-1"],
            })
        );

        const firstPass = splitSharedBookmarkInstancesInState(state);
        const secondPass = splitSharedBookmarkInstancesInState(state);

        const f1Id = state.pages.find((p) => p.id === "f-1")?.bookmarkIds?.[0];
        const f2Id = state.pages.find((p) => p.id === "f-2")?.bookmarkIds?.[0];

        assert.equal(firstPass, true);
        assert.equal(secondPass, false);
        assert.equal(state.bookmarks.length, 3);
        assert.deepEqual(state.rootBookmarkIds, ["shared-1"]);
        assert.ok(f1Id && f2Id);
        assert.notEqual(f1Id, "shared-1");
        assert.notEqual(f2Id, "shared-1");
        assert.notEqual(f1Id, f2Id);
        assert.deepEqual(
            state.pages.find((p) => p.id === "f-1")?.childOrder,
            [`bk:${f1Id}`]
        );
    });

    it("keeps the first folder on the original ID when a shared bookmark is not pinned to root", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "shared-1", url: "https://example.com", title: "Shared" }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-1", name: "First", bookmarkIds: ["shared-1"] }),
            createTestFolder({ id: "f-2", name: "Second", bookmarkIds: ["shared-1"] })
        );

        assert.equal(splitSharedBookmarkInstancesInState(state), true);
        assert.deepEqual(
            state.pages.find((p) => p.id === "f-1")?.bookmarkIds,
            ["shared-1"]
        );
        const secondId = state.pages.find((p) => p.id === "f-2")?.bookmarkIds?.[0];
        assert.ok(secondId);
        assert.notEqual(secondId, "shared-1");
    });
});
