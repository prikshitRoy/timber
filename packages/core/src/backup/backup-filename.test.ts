/**
 * Unit tests for shared backup and HTML export filename formatting.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { backupFileName } from "./backup-filename.ts";

describe("backupFileName", () => {
    it("formats zero-padded local YYYY-MM-DD filenames for json and html exports", () => {
        const sampleDate = new Date(2026, 2, 5); // March 5, 2026 (local time)

        assert.equal(
            backupFileName("json", sampleDate),
            "timber-backup-2026-03-05.json"
        );
        assert.equal(
            backupFileName("html", sampleDate),
            "timber-bookmarks-2026-03-05.html"
        );
    });

    it("defaults to the current local date when no Date is provided", () => {
        assert.match(
            backupFileName("json"),
            /^timber-backup-\d{4}-\d{2}-\d{2}\.json$/
        );
        assert.match(
            backupFileName("html"),
            /^timber-bookmarks-\d{4}-\d{2}-\d{2}\.html$/
        );
    });
});
