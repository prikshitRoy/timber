/**
 * Unit tests for native browser bookmark diffing, selective sync application,
 * empty folder syncing, and full-replace legacy sync isolation.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createEmptyTestState } from "../../testing/test-state-factory.ts";
import {
    addBookmarkToRootInState,
    createManualLinkInState,
    updateBookmarkInState,
} from "./bookmark-mutations.ts";
import { addBookmarkToPageInState, createPageInState } from "./folder-mutations.ts";
import {
    applySyncDiffInState,
    computeSyncDiffInState,
    ensureNativeFoldersInState,
    syncNativeBookmarksInState,
} from "./sync-mutations.ts";

describe("computeSyncDiffInState and applySyncDiffInState", () => {
    it("preserves user-renamed titles in existing folders while adding duplicate URLs in new folders/root with browser titles", () => {
        const state = createEmptyTestState("brave", "source-1");
        const folderA = createPageInState(state, "Folder A");
        const customLink = createManualLinkInState(
            state,
            "https://example.com",
            "My Custom Title"
        );
        addBookmarkToPageInState(state, folderA.id, customLink.id);

        const nativeBookmarks = [
            {
                nativeBookmarkId: "n-1",
                url: "https://example.com/",
                title: "Browser Title A",
                folderPath: ["Bookmarks bar", "Folder A"],
            },
            {
                nativeBookmarkId: "n-2",
                url: "https://example.com",
                title: "Browser Title B",
                folderPath: ["Bookmarks bar", "Folder B"],
            },
            {
                nativeBookmarkId: "n-3",
                url: "https://EXAMPLE.com",
                title: "Browser Root Title",
                folderPath: ["Bookmarks bar"],
            },
        ];

        const diff = computeSyncDiffInState(state, "source-1", nativeBookmarks);
        assert.deepEqual(
            diff.additions.map((a) => a.native.nativeBookmarkId),
            ["n-2", "n-3"]
        );

        const summary = applySyncDiffInState(state, "source-1", nativeBookmarks, {
            acceptedNativeIds: ["n-2", "n-3"],
        });

        assert.equal(summary.uniqueAdded, 2);
        assert.equal(state.bookmarks.length, 3);
        assert.equal(
            state.bookmarks.find((b) => b.id === customLink.id)?.title,
            "My Custom Title"
        );

        const folderB = state.pages.find(
            (p) => p.type === "custom" && p.name === "Folder B"
        );
        const folderBBookmark = state.bookmarks.find(
            (b) => b.id === folderB?.bookmarkIds?.[0]
        );
        assert.equal(folderBBookmark?.title, "Browser Title B");

        const rootBookmark = state.bookmarks.find(
            (b) => b.id === state.rootBookmarkIds?.[0]
        );
        assert.equal(rootBookmark?.title, "Browser Root Title");

        // Re-scanning the exact same tree finds zero new additions.
        const nextDiff = computeSyncDiffInState(state, "source-1", nativeBookmarks);
        assert.equal(nextDiff.additions.length, 0);
    });

    it("ignores invalid URLs and collapses duplicate URLs inside the same browser folder during scan", () => {
        const state = createEmptyTestState("brave", "source-1");
        const nativeBookmarks = [
            {
                nativeBookmarkId: "n-bad",
                url: "javascript:void(0)",
                title: "Bookmarklet",
                folderPath: ["Bookmarks bar", "Tools"],
            },
            {
                nativeBookmarkId: "n-1",
                url: "https://same.example.com",
                title: "First",
                folderPath: ["Bookmarks bar", "Tools"],
            },
            {
                nativeBookmarkId: "n-2",
                url: "https://SAME.example.com/",
                title: "Second Same Folder",
                folderPath: ["Bookmarks bar", "Tools"],
            },
        ];

        const diff = computeSyncDiffInState(state, "source-1", nativeBookmarks);
        assert.deepEqual(
            diff.additions.map((item) => item.native.nativeBookmarkId),
            ["n-1"]
        );
    });
});

describe("ensureNativeFoldersInState", () => {
    it("creates missing nested browser folders without removing Timber-only folders", () => {
        const state = createEmptyTestState("brave", "source-1");
        createPageInState(state, "Timber Only");

        const created = ensureNativeFoldersInState(state, [
            ["Bookmarks bar"],
            ["Bookmarks bar", "Dev", "Rust"],
            ["Bookmarks bar", "Dev", "Rust"],
        ]);

        assert.equal(created, 1);
        const customNames = state.pages
            .filter((p) => p.type === "custom")
            .map((p) => p.name);
        assert.deepEqual(customNames, ["Timber Only", "Dev", "Rust"]);
    });
});

describe("syncNativeBookmarksInState (legacy sync)", () => {
    it("isolates duplicate native URLs, keeps Timber title edits, and retains manual root links", () => {
        const state = createEmptyTestState("brave", "source-1");
        const manualRoot = createManualLinkInState(
            state,
            "https://manual.example.com",
            "Manual Root"
        );
        addBookmarkToRootInState(state, manualRoot.id);

        const initialSummary = syncNativeBookmarksInState(state, "source-1", [
            {
                nativeBookmarkId: "n-1",
                url: "https://example.com",
                title: "First",
                folderPath: ["Bookmarks bar", "A"],
            },
            {
                nativeBookmarkId: "n-2",
                url: "https://example.com/",
                title: "Second",
                folderPath: ["Bookmarks bar", "B"],
            },
        ]);

        assert.equal(initialSummary.uniqueAdded, 2);
        assert.equal(state.bookmarks.length, 3);

        const firstSource = state.bookmarkSources.find(
            (occ) => occ.nativeBookmarkId === "n-1"
        );
        assert.ok(firstSource);
        updateBookmarkInState(state, firstSource.bookmarkId, {
            title: "Edited In Timber",
        });

        // Re-sync with n-2 removed from browser and n-1 unchanged.
        const secondSummary = syncNativeBookmarksInState(state, "source-1", [
            {
                nativeBookmarkId: "n-1",
                url: "https://example.com",
                title: "First",
                folderPath: ["Bookmarks bar", "A"],
            },
        ]);

        assert.equal(secondSummary.associationsRemoved, 1);
        assert.equal(
            state.bookmarks.find((b) => b.id === firstSource.bookmarkId)?.title,
            "Edited In Timber"
        );
        assert.equal(
            state.bookmarks.some((b) => b.id === manualRoot.id),
            true
        );
        assert.equal(state.bookmarks.length, 2);
    });
});
