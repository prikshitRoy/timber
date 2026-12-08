/**
 * Unit tests for Netscape Bookmark HTML export with nested folders,
 * custom ordering, HTML escaping, and independent duplicate-URL titles.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    createEmptyTestState,
    createTestBookmark,
    createTestFolder,
} from "../testing/test-state-factory.ts";
import { exportBookmarksHtml } from "./bookmarks-html.ts";

describe("exportBookmarksHtml", () => {
    it("exports distinct titles for duplicate URLs across folders and escapes HTML entities", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({
                id: "b-work",
                url: "https://docs.example.com?a=1&b=2",
                title: "Work Docs",
            }),
            createTestBookmark({
                id: "b-personal",
                url: "https://docs.example.com?a=1&b=2",
                title: "Personal Docs",
            }),
            createTestBookmark({
                id: "b-root",
                url: "https://root.example.com",
                title: `Root & <"Home">`,
            }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-work", name: "Work", bookmarkIds: ["b-work"] }),
            createTestFolder({
                id: "f-personal",
                name: "Personal",
                bookmarkIds: ["b-personal"],
            })
        );
        state.rootBookmarkIds = ["b-root"];

        const html = exportBookmarksHtml(state);

        assert.match(html, /^<!DOCTYPE NETSCAPE-Bookmark-file-1>/);
        assert.equal(html.includes(">Work Docs</A>"), true);
        assert.equal(html.includes(">Personal Docs</A>"), true);
        assert.equal(
            html.includes('HREF="https://docs.example.com?a=1&amp;b=2"'),
            true
        );
        assert.equal(html.includes(">Root &amp; &lt;&quot;Home&quot;&gt;</A>"), true);
    });

    it("respects rootOrder and nested folder childOrder", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({ id: "b-root", url: "https://z.example.com", title: "Z Root" }),
            createTestBookmark({ id: "b-in", url: "https://a.example.com", title: "A Link" }),
        ];
        state.pages.push(
            createTestFolder({
                id: "f-parent",
                name: "A Folder",
                bookmarkIds: ["b-in"],
                childOrder: ["sf:f-child", "bk:b-in"],
            }),
            createTestFolder({
                id: "f-child",
                name: "Z Subfolder",
                parentId: "f-parent",
            })
        );
        state.rootBookmarkIds = ["b-root"];
        state.rootOrder = ["lk:b-root", "tf:f-parent"];

        const html = exportBookmarksHtml(state);

        assert.equal(html.indexOf("Z Root") < html.indexOf("A Folder"), true);
        assert.equal(html.indexOf("Z Subfolder") < html.indexOf("A Link"), true);
    });
});
