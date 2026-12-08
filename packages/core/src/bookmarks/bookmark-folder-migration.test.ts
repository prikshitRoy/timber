/**
 * Unit tests for one-time legacy folderPath migration combined with shared-ID splitting.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    createEmptyTestState,
    createTestBookmark,
} from "../testing/test-state-factory.ts";
import { migrateFoldersFromPaths } from "./bookmark-folder-migration.ts";
import { splitSharedBookmarkInstancesInState } from "./operations/bookmark-instances.ts";

describe("migrateFoldersFromPaths", () => {
    it("builds nested custom folders from legacy folderPaths and splits shared bookmark IDs cleanly", () => {
        const state = createEmptyTestState("brave", "source-1");
        state.foldersMigrated = false;
        state.bookmarks = [
            createTestBookmark({
                id: "legacy-b1",
                url: "https://rust-lang.org",
                title: "Rust",
            }),
        ];
        state.bookmarkSources = [
            {
                id: "occ-1",
                bookmarkId: "legacy-b1",
                sourceId: "source-1",
                nativeBookmarkId: "n-1",
                title: "Rust",
                folderPath: ["Bookmarks bar", "Dev", "Systems"],
            },
            {
                id: "occ-2",
                bookmarkId: "legacy-b1",
                sourceId: "source-1",
                nativeBookmarkId: "n-2",
                title: "Rust Docs",
                folderPath: ["Bookmarks bar", "Reading"],
            },
            {
                id: "occ-root",
                bookmarkId: "legacy-b1",
                sourceId: "source-1",
                nativeBookmarkId: "n-3",
                title: "Rust Root",
                folderPath: ["Bookmarks bar"],
            },
        ];

        migrateFoldersFromPaths(state);
        splitSharedBookmarkInstancesInState(state);

        const systems = state.pages.find(
            (p) => p.type === "custom" && p.name === "Systems"
        );
        const reading = state.pages.find(
            (p) => p.type === "custom" && p.name === "Reading"
        );

        assert.ok(systems && reading);
        assert.equal(systems.bookmarkIds?.length, 1);
        assert.equal(reading.bookmarkIds?.length, 1);
        assert.notEqual(systems.bookmarkIds?.[0], reading.bookmarkIds?.[0]);
        assert.equal(state.bookmarks.length, 2);
    });
});
