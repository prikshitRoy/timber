/**
 * LocalStorage persistence for the mobile app's custom background image.
 */

import { normalizeStoredBackgroundImage } from "./background-validation";

const MOBILE_BACKGROUND_STORAGE_KEY = "timber.mobile.background.v1";

/**
 * Load the persisted custom background image (URL or base64 data URL), or null if unset/invalid.
 */
export function loadMobileBackgroundImage(): string | null {
    if (typeof window === "undefined") return null;

    try {
        return normalizeStoredBackgroundImage(
            window.localStorage.getItem(MOBILE_BACKGROUND_STORAGE_KEY)
        );
    } catch {
        return null;
    }
}

/**
 * Save or clear the custom background image in localStorage, surfacing quota failures clearly.
 */
export function saveMobileBackgroundImage(
    backgroundImage: string | null
): void {
    if (typeof window === "undefined") return;

    try {
        if (!backgroundImage) {
            window.localStorage.removeItem(MOBILE_BACKGROUND_STORAGE_KEY);
            return;
        }

        window.localStorage.setItem(MOBILE_BACKGROUND_STORAGE_KEY, backgroundImage);
    } catch {
        throw new Error(
            "Could not save background image locally (device storage quota exceeded). Try a smaller image or use an image URL."
        );
    }
}
