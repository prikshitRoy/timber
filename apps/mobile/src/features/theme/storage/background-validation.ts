/**
 * Pure validation, dimension-scaling, CSS escaping, and native bridge-payload
 * helpers for custom mobile background images.
 */

import { isSupportedBookmarkUrl } from "@timber/core";

// Keep stored base64 data URLs comfortably inside Android WebView's ~5 MB localStorage quota.
export const MAX_BACKGROUND_DATA_URL_LENGTH = 2_000_000;

// Cap the longest edge when downscaling local device photos for fast rendering and low memory use.
export const MAX_BACKGROUND_IMAGE_DIMENSION = 1600;

// Restrict embedded data URLs to safe raster image MIME types (excludes SVG scripts).
const RASTER_DATA_URL_PATTERN =
    /^data:image\/(jpeg|jpg|png|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i;

export type NativeImagePickStatus = "loaded" | "cancelled" | "error";

export interface NativeImagePickResult {
    requestId: string;
    status: NativeImagePickStatus;
    displayName?: string;
    message?: string;
}

export interface ImageDimensions {
    width: number;
    height: number;
}

/**
 * Validate and normalize a user-supplied background image URL or base64 raster data URL.
 */
export function validateBackgroundImageValue(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) {
        throw new Error("Please enter an image URL or choose an image file.");
    }

    if (trimmed.toLowerCase().startsWith("data:")) {
        if (!RASTER_DATA_URL_PATTERN.test(trimmed)) {
            throw new Error(
                "Unsupported image format. Please choose a JPEG, PNG, WebP, GIF, or AVIF image."
            );
        }

        if (trimmed.length > MAX_BACKGROUND_DATA_URL_LENGTH) {
            throw new Error(
                "Image is too large to save locally. Try a smaller image or use an image URL."
            );
        }

        return trimmed;
    }

    if (/[\r\n]/.test(trimmed) || !isSupportedBookmarkUrl(trimmed)) {
        throw new Error("Please enter a valid http:// or https:// image URL.");
    }

    return trimmed;
}

/**
 * Sanitize an untrusted stored background value, returning null if empty or invalid.
 */
export function normalizeStoredBackgroundImage(raw: unknown): string | null {
    if (typeof raw !== "string") return null;

    try {
        return validateBackgroundImageValue(raw);
    } catch {
        return null;
    }
}

/**
 * Compute aspect-ratio-preserving target dimensions capped at `maxDimension` without upscaling.
 */
export function computeResizedDimensions(
    width: number,
    height: number,
    maxDimension: number = MAX_BACKGROUND_IMAGE_DIMENSION
): ImageDimensions {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        throw new Error("Image dimensions must be positive numbers.");
    }

    if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
        throw new Error("Max dimension must be a positive number.");
    }

    const longestSide = Math.max(width, height);
    if (longestSide <= maxDimension) {
        return {
            width: Math.round(width),
            height: Math.round(height),
        };
    }

    const scale = maxDimension / longestSide;
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    };
}

/**
 * Safely wrap a background image URL or data URL in a CSS `url("...")` value.
 */
export function buildCssBackgroundUrl(
    backgroundImage: string | null
): string | undefined {
    if (!backgroundImage) return undefined;

    // Escape backslashes and double quotes so arbitrary URLs cannot break out of CSS url("...").
    const escaped = backgroundImage.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    return `url("${escaped}")`;
}

/**
 * Parse a CustomEvent detail dispatched by the Android native SAF image picker bridge.
 */
export function parseNativeImagePickResult(
    detail: unknown
): NativeImagePickResult | null {
    if (typeof detail !== "object" || detail === null || Array.isArray(detail)) {
        return null;
    }

    const record = detail as Record<string, unknown>;
    const requestId =
        typeof record.requestId === "string" ? record.requestId.trim() : "";
    const status = record.status;

    if (!requestId) return null;
    if (status !== "loaded" && status !== "cancelled" && status !== "error") {
        return null;
    }

    return {
        requestId,
        status,
        displayName:
            typeof record.displayName === "string" ? record.displayName : undefined,
        message: typeof record.message === "string" ? record.message : undefined,
    };
}
