/**
 * Unit tests for mobile JSON/HTML export payload building and native bridge result parsing.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    createEmptyTestState,
    createTestBookmark,
    createTestFolder,
    parseBackup,
} from "@timber/core";
import {
    buildMobileExportPayload,
    formatExportSuccessMessage,
    hasExportableCatalogData,
    parseNativeExportResult,
    parseNativeImportResult,
} from "./export-payload.ts";

describe("buildMobileExportPayload", () => {
    const fixedDate = new Date(2026, 11, 8); // 2026-12-08

    it("throws when state is null or has neither bookmarks nor custom folders", () => {
        assert.equal(hasExportableCatalogData(null), false);
        assert.throws(
            () => buildMobileExportPayload(null, "json", fixedDate),
            /no bookmarks or folders to export/i
        );

        const emptyState = createEmptyTestState();
        assert.equal(hasExportableCatalogData(emptyState), false);
        assert.throws(
            () => buildMobileExportPayload(emptyState, "html", fixedDate),
            /no bookmarks or folders to export/i
        );
    });

    it("builds a round-trippable JSON backup preserving independent duplicate URLs", () => {
        const state = createEmptyTestState();
        state.bookmarks = [
            createTestBookmark({
                id: "b-1",
                url: "https://example.com",
                title: "Work Title",
            }),
            createTestBookmark({
                id: "b-2",
                url: "https://example.com",
                title: "Personal Title",
            }),
        ];
        state.pages.push(
            createTestFolder({ id: "f-1", name: "Work", bookmarkIds: ["b-1"] }),
            createTestFolder({ id: "f-2", name: "Personal", bookmarkIds: ["b-2"] })
        );

        const payload = buildMobileExportPayload(state, "json", fixedDate);

        assert.equal(payload.filename, "timber-backup-2026-12-08.json");
        assert.equal(payload.mimeType, "application/json");

        const reparsed = parseBackup(payload.content);
        assert.equal(reparsed.skippedBookmarks, 0);
        assert.deepEqual(
            reparsed.state.bookmarks.map((b) => b.title),
            ["Work Title", "Personal Title"]
        );
    });

    it("builds a Netscape HTML export payload and allows folder-only catalogs", () => {
        const state = createEmptyTestState();
        state.pages.push(createTestFolder({ id: "f-1", name: "Reading List" }));

        const payload = buildMobileExportPayload(state, "html", fixedDate);

        assert.equal(payload.filename, "timber-bookmarks-2026-12-08.html");
        assert.equal(payload.mimeType, "text/html");
        assert.match(payload.content, /^<!DOCTYPE NETSCAPE-Bookmark-file-1>/);
        assert.equal(payload.content.includes("Reading List"), true);
    });
});

describe("parseNativeExportResult", () => {
    it("parses valid saved, cancelled, and error bridge payloads", () => {
        assert.deepEqual(
            parseNativeExportResult({
                requestId: "req-1",
                status: "saved",
                displayName: "my-backup.json",
            }),
            {
                requestId: "req-1",
                status: "saved",
                displayName: "my-backup.json",
                message: undefined,
            }
        );

        assert.deepEqual(
            parseNativeExportResult({
                requestId: "req-2",
                status: "cancelled",
            }),
            {
                requestId: "req-2",
                status: "cancelled",
                displayName: undefined,
                message: undefined,
            }
        );

        assert.deepEqual(
            parseNativeExportResult({
                requestId: "req-3",
                status: "error",
                message: "Disk full",
            }),
            {
                requestId: "req-3",
                status: "error",
                displayName: undefined,
                message: "Disk full",
            }
        );
    });

    it("returns null for malformed payloads or unknown statuses", () => {
        assert.equal(parseNativeExportResult(null), null);
        assert.equal(parseNativeExportResult("saved"), null);
        assert.equal(parseNativeExportResult({ requestId: "", status: "saved" }), null);
        assert.equal(
            parseNativeExportResult({ requestId: "req-1", status: "unknown" }),
            null
        );
    });
});

describe("parseNativeImportResult", () => {
    it("parses valid loaded, cancelled, and error native import payloads", () => {
        assert.deepEqual(
            parseNativeImportResult({
                requestId: "imp-1",
                status: "loaded",
                displayName: "timber-backup-2026-12-08.json",
            }),
            {
                requestId: "imp-1",
                status: "loaded",
                displayName: "timber-backup-2026-12-08.json",
                message: undefined,
            }
        );

        assert.deepEqual(
            parseNativeImportResult({
                requestId: "imp-2",
                status: "cancelled",
            }),
            {
                requestId: "imp-2",
                status: "cancelled",
                displayName: undefined,
                message: undefined,
            }
        );

        assert.equal(
            parseNativeImportResult({ requestId: "imp-3", status: "saved" }),
            null
        );
    });
});

describe("formatExportSuccessMessage", () => {
    it("formats distinct confirmation messages for json and html exports", () => {
        assert.equal(
            formatExportSuccessMessage("json", "timber-backup-2026-12-08.json"),
            'Backup saved as "timber-backup-2026-12-08.json".'
        );
        assert.equal(
            formatExportSuccessMessage("html", "timber-bookmarks-2026-12-08.html"),
            'Bookmarks HTML saved as "timber-bookmarks-2026-12-08.html".'
        );
    });
});
