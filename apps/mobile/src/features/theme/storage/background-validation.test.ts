/**
 * Unit tests for mobile background image validation, downscale math,
 * CSS url() escaping, and Android native image-picker payload parsing.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    MAX_BACKGROUND_DATA_URL_LENGTH,
    buildCssBackgroundUrl,
    computeResizedDimensions,
    normalizeStoredBackgroundImage,
    parseNativeImagePickResult,
    validateBackgroundImageValue,
} from "./background-validation.ts";

describe("validateBackgroundImageValue", () => {
    it("accepts and trims valid http and https image URLs", () => {
        // Arrange / Act
        const httpsResult = validateBackgroundImageValue(
            "  https://images.example.com/bg.jpg?w=1200  "
        );
        const httpResult = validateBackgroundImageValue(
            "http://local.test/wallpaper.png"
        );

        // Assert
        assert.equal(httpsResult, "https://images.example.com/bg.jpg?w=1200");
        assert.equal(httpResult, "http://local.test/wallpaper.png");
    });

    it("accepts valid base64 raster data URLs", () => {
        // Arrange
        const pngDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";

        // Act
        const result = validateBackgroundImageValue(`  ${pngDataUrl}  `);

        // Assert
        assert.equal(result, pngDataUrl);
    });

    it("rejects empty strings, unsupported protocols, and SVG data URLs", () => {
        // Arrange / Act / Assert
        assert.throws(
            () => validateBackgroundImageValue("   "),
            /Please enter an image URL/
        );
        assert.throws(
            () => validateBackgroundImageValue("javascript:alert(1)"),
            /valid http:\/\/ or https:\/\/ image URL/
        );
        assert.throws(
            () => validateBackgroundImageValue("file:///sdcard/photo.jpg"),
            /valid http:\/\/ or https:\/\/ image URL/
        );
        assert.throws(
            () =>
                validateBackgroundImageValue(
                    "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="
                ),
            /Unsupported image format/
        );
    });

    it("rejects base64 data URLs exceeding MAX_BACKGROUND_DATA_URL_LENGTH", () => {
        // Arrange
        const prefix = "data:image/jpeg;base64,";
        const oversized =
            prefix + "A".repeat(MAX_BACKGROUND_DATA_URL_LENGTH - prefix.length + 1);

        // Act / Assert
        assert.throws(
            () => validateBackgroundImageValue(oversized),
            /Image is too large to save locally/
        );
    });
});

describe("normalizeStoredBackgroundImage", () => {
    it("returns validated string for valid stored values and null for invalid ones", () => {
        // Arrange / Act / Assert
        assert.equal(
            normalizeStoredBackgroundImage("https://cdn.example.com/sky.webp"),
            "https://cdn.example.com/sky.webp"
        );
        assert.equal(normalizeStoredBackgroundImage(""), null);
        assert.equal(normalizeStoredBackgroundImage(null), null);
        assert.equal(normalizeStoredBackgroundImage(42), null);
        assert.equal(normalizeStoredBackgroundImage("javascript:void(0)"), null);
    });
});

describe("computeResizedDimensions", () => {
    it("preserves original dimensions when image is already within maxDimension", () => {
        // Arrange / Act
        const dims = computeResizedDimensions(1200, 800, 1600);

        // Assert
        assert.deepEqual(dims, { width: 1200, height: 800 });
    });

    it("scales down landscape and portrait images while preserving aspect ratio", () => {
        // Arrange / Act
        const landscape = computeResizedDimensions(4000, 3000, 1600);
        const portrait = computeResizedDimensions(2000, 4000, 1600);

        // Assert
        assert.deepEqual(landscape, { width: 1600, height: 1200 });
        assert.deepEqual(portrait, { width: 800, height: 1600 });
    });

    it("throws when dimensions or maxDimension are non-positive or non-finite", () => {
        // Arrange / Act / Assert
        assert.throws(() => computeResizedDimensions(0, 100), /positive numbers/);
        assert.throws(() => computeResizedDimensions(100, -5), /positive numbers/);
        assert.throws(
            () => computeResizedDimensions(100, 100, 0),
            /Max dimension must be a positive number/
        );
    });
});

describe("buildCssBackgroundUrl", () => {
    it("returns undefined for null and escapes quotes and backslashes for valid URLs", () => {
        // Arrange / Act / Assert
        assert.equal(buildCssBackgroundUrl(null), undefined);
        assert.equal(
            buildCssBackgroundUrl('https://example.com/a"b\\c.jpg'),
            'url("https://example.com/a\\"b\\\\c.jpg")'
        );
    });
});

describe("parseNativeImagePickResult", () => {
    it("parses loaded, cancelled, and error bridge payloads", () => {
        // Arrange / Act
        const loaded = parseNativeImagePickResult({
            requestId: "req-1",
            status: "loaded",
            displayName: "wallpaper.jpg",
        });
        const cancelled = parseNativeImagePickResult({
            requestId: "req-2",
            status: "cancelled",
        });
        const error = parseNativeImagePickResult({
            requestId: "req-3",
            status: "error",
            message: "Decode failed",
        });

        // Assert
        assert.deepEqual(loaded, {
            requestId: "req-1",
            status: "loaded",
            displayName: "wallpaper.jpg",
            message: undefined,
        });
        assert.deepEqual(cancelled, {
            requestId: "req-2",
            status: "cancelled",
            displayName: undefined,
            message: undefined,
        });
        assert.deepEqual(error, {
            requestId: "req-3",
            status: "error",
            displayName: undefined,
            message: "Decode failed",
        });
    });

    it("returns null for malformed or unknown status payloads", () => {
        // Arrange / Act / Assert
        assert.equal(parseNativeImagePickResult(null), null);
        assert.equal(parseNativeImagePickResult([]), null);
        assert.equal(parseNativeImagePickResult({ requestId: "", status: "loaded" }), null);
        assert.equal(
            parseNativeImagePickResult({ requestId: "req-1", status: "unknown" }),
            null
        );
    });
});
