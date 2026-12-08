/**
 * Side-effect adapter for picking a local background image via Android's native
 * SAF ImagePickerBridge, with canvas downscaling fallback for browser web dev.
 */

import {
    MAX_BACKGROUND_DATA_URL_LENGTH,
    MAX_BACKGROUND_IMAGE_DIMENSION,
    computeResizedDimensions,
    parseNativeImagePickResult,
    validateBackgroundImageValue,
} from "../storage/background-validation";

interface NativeImageBridge {
    pickBackgroundImage: (requestId: string) => void;
    consumePickedImage: (requestId: string) => string | null;
}

declare global {
    interface Window {
        TimberAndroidImage?: Partial<NativeImageBridge>;
    }
}

export type MobileImagePickOutcome =
    | { status: "cancelled" }
    | { status: "loaded"; displayName: string; dataUrl: string };

const IMAGE_PICK_EVENT_NAME = "timber:image-pick-result";
const WEB_JPEG_QUALITY_STEPS = [0.82, 0.68, 0.55];

function isNativeImageBridge(
    bridge: Window["TimberAndroidImage"]
): bridge is NativeImageBridge {
    return Boolean(
        bridge &&
        typeof bridge.pickBackgroundImage === "function" &&
        typeof bridge.consumePickedImage === "function"
    );
}

function createRequestId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `img-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Check whether the Android native SAF image-picker bridge is available.
 */
export function hasNativeImageBridge(): boolean {
    return (
        typeof window !== "undefined" &&
        isNativeImageBridge(window.TimberAndroidImage)
    );
}

/**
 * Open Android's native image picker and return a downscaled JPEG data URL.
 */
export async function pickMobileBackgroundImageNative(): Promise<MobileImagePickOutcome> {
    if (typeof window === "undefined") {
        throw new Error("Image picker is only available in the app UI.");
    }

    const bridge = window.TimberAndroidImage;
    if (!isNativeImageBridge(bridge)) {
        throw new Error("Android native image picker is unavailable.");
    }

    const requestId = createRequestId();

    return new Promise<MobileImagePickOutcome>((resolve, reject) => {
        const handleResult = (event: Event) => {
            const customEvent = event as CustomEvent<unknown>;
            const parsed = parseNativeImagePickResult(customEvent.detail);
            if (!parsed || parsed.requestId !== requestId) return;

            window.removeEventListener(IMAGE_PICK_EVENT_NAME, handleResult);

            if (parsed.status === "cancelled") {
                resolve({ status: "cancelled" });
                return;
            }

            if (parsed.status === "error") {
                reject(new Error(parsed.message || "Failed to load selected image."));
                return;
            }

            try {
                // Invoke directly on the injected bridge object; detached Android WebView methods throw.
                const rawDataUrl = bridge.consumePickedImage(requestId);
                if (!rawDataUrl) {
                    reject(new Error("Could not read the selected image."));
                    return;
                }

                const validated = validateBackgroundImageValue(rawDataUrl);
                resolve({
                    status: "loaded",
                    displayName: parsed.displayName || "background.jpg",
                    dataUrl: validated,
                });
            } catch (consumeError) {
                reject(
                    consumeError instanceof Error
                        ? consumeError
                        : new Error("Failed to read picked image.")
                );
            }
        };

        window.addEventListener(IMAGE_PICK_EVENT_NAME, handleResult);

        try {
            bridge.pickBackgroundImage(requestId);
        } catch (bridgeError) {
            window.removeEventListener(IMAGE_PICK_EVENT_NAME, handleResult);
            reject(
                bridgeError instanceof Error
                    ? bridgeError
                    : new Error("Failed to launch Android image picker.")
            );
        }
    });
}

function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === "string") {
                resolve(reader.result);
            } else {
                reject(new Error("Could not read the selected image file."));
            }
        };
        reader.onerror = () =>
            reject(new Error("Failed to read the selected image file."));
        reader.readAsDataURL(file);
    });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () =>
            reject(new Error("The selected file is not a valid image."));
        image.src = src;
    });
}

/**
 * Downscale and JPEG-compress a browser-selected File for desktop web-dev fallback.
 */
export async function processWebBackgroundImageFile(
    file: File
): Promise<string> {
    const rawDataUrl = await readFileAsDataUrl(file);
    const image = await loadHtmlImage(rawDataUrl);

    const target = computeResizedDimensions(
        image.naturalWidth || image.width,
        image.naturalHeight || image.height,
        MAX_BACKGROUND_IMAGE_DIMENSION
    );

    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
        return validateBackgroundImageValue(rawDataUrl);
    }

    ctx.drawImage(image, 0, 0, target.width, target.height);

    for (const quality of WEB_JPEG_QUALITY_STEPS) {
        const candidate = canvas.toDataURL("image/jpeg", quality);
        if (candidate.length <= MAX_BACKGROUND_DATA_URL_LENGTH) {
            return validateBackgroundImageValue(candidate);
        }
    }

    throw new Error(
        "Image is too large to save locally. Try a smaller image or use an image URL."
    );
}
