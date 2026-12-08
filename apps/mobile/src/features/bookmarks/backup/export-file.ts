/**
 * Side-effect adapter that exports Timber backups through Android's native
 * ACTION_CREATE_DOCUMENT bridge, with a browser Blob download fallback for local web dev.
 */

import type { BackupExportFormat, TimberState } from "@timber/core";
import {
    buildMobileExportPayload,
    parseNativeExportResult,
    parseNativeImportResult,
} from "./export-payload";

interface NativeFileBridge {
    saveTextFile: (
        requestId: string,
        filename: string,
        mimeType: string,
        content: string
    ) => void;
    openTextFile: (requestId: string) => void;
    consumeImportedContent: (requestId: string) => string | null;
}

declare global {
    interface Window {
        TimberAndroidExport?: Partial<NativeFileBridge>;
    }
}

function isNativeExportBridge(
    bridge: Window["TimberAndroidExport"]
): bridge is Pick<NativeFileBridge, "saveTextFile"> {
    return Boolean(bridge && typeof bridge.saveTextFile === "function");
}

function isNativeImportBridge(
    bridge: Window["TimberAndroidExport"]
): bridge is Pick<NativeFileBridge, "openTextFile" | "consumeImportedContent"> {
    return Boolean(
        bridge &&
        typeof bridge.openTextFile === "function" &&
        typeof bridge.consumeImportedContent === "function"
    );
}

export interface MobileExportOutcome {
    status: "saved" | "cancelled";
    filename: string;
}

export type MobileNativeImportOutcome =
    | { status: "cancelled" }
    | { status: "loaded"; fileName: string; text: string };

const EXPORT_EVENT_NAME = "timber:export-result";
const IMPORT_EVENT_NAME = "timber:import-result";
const REVOKE_URL_DELAY_MS = 1000;

function createRequestId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `export-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function triggerBrowserDownload(
    filename: string,
    mimeType: string,
    content: string
): void {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_URL_DELAY_MS);
}

/**
 * Export the current mobile TimberState as a JSON backup or Netscape HTML bookmark file.
 */
export async function exportMobileBackupFile(
    state: TimberState | null,
    format: BackupExportFormat
): Promise<MobileExportOutcome> {
    const payload = buildMobileExportPayload(state, format);

    if (typeof window === "undefined") {
        throw new Error("File export is only available in the app UI.");
    }

    const bridge = window.TimberAndroidExport;
    if (!isNativeExportBridge(bridge)) {
        triggerBrowserDownload(payload.filename, payload.mimeType, payload.content);
        return { status: "saved", filename: payload.filename };
    }

    const requestId = createRequestId();

    return new Promise<MobileExportOutcome>((resolve, reject) => {
        const handleResult = (event: Event) => {
            const customEvent = event as CustomEvent<unknown>;
            const parsed = parseNativeExportResult(customEvent.detail);
            if (!parsed || parsed.requestId !== requestId) return;

            window.removeEventListener(EXPORT_EVENT_NAME, handleResult);

            if (parsed.status === "error") {
                reject(new Error(parsed.message || "Failed to save export file."));
                return;
            }

            resolve({
                status: parsed.status,
                filename: parsed.displayName || payload.filename,
            });
        };

        window.addEventListener(EXPORT_EVENT_NAME, handleResult);

        try {
            // Invoke directly on the injected bridge object; detached Android WebView methods throw.
            bridge.saveTextFile(
                requestId,
                payload.filename,
                payload.mimeType,
                payload.content
            );
        } catch (bridgeError) {
            window.removeEventListener(EXPORT_EVENT_NAME, handleResult);
            reject(
                bridgeError instanceof Error
                    ? bridgeError
                    : new Error("Failed to launch Android file saver.")
            );
        }
    });
}

/**
 * Check whether the Android native SAF file-picker bridge is available.
 */
export function hasNativeImportBridge(): boolean {
    return (
        typeof window !== "undefined" &&
        isNativeImportBridge(window.TimberAndroidExport)
    );
}

/**
 * Open Android's native document picker and read the selected backup file as UTF-8 text.
 */
export async function pickMobileBackupFileNative(): Promise<MobileNativeImportOutcome> {
    if (typeof window === "undefined") {
        throw new Error("File import is only available in the app UI.");
    }

    const bridge = window.TimberAndroidExport;
    if (!isNativeImportBridge(bridge)) {
        throw new Error("Android native file picker is unavailable.");
    }

    const requestId = createRequestId();

    return new Promise<MobileNativeImportOutcome>((resolve, reject) => {
        const handleResult = (event: Event) => {
            const customEvent = event as CustomEvent<unknown>;
            const parsed = parseNativeImportResult(customEvent.detail);
            if (!parsed || parsed.requestId !== requestId) return;

            window.removeEventListener(IMPORT_EVENT_NAME, handleResult);

            if (parsed.status === "cancelled") {
                resolve({ status: "cancelled" });
                return;
            }

            if (parsed.status === "error") {
                reject(new Error(parsed.message || "Failed to read backup file."));
                return;
            }

            try {
                // Invoke directly on the injected bridge object; detached Android WebView methods throw.
                const text = bridge.consumeImportedContent(requestId);
                if (text === null || !text.trim()) {
                    reject(new Error("The selected backup file is empty."));
                    return;
                }

                resolve({
                    status: "loaded",
                    fileName: parsed.displayName || "timber-backup.json",
                    text,
                });
            } catch (consumeError) {
                reject(
                    consumeError instanceof Error
                        ? consumeError
                        : new Error("Failed to read imported backup content.")
                );
            }
        };

        window.addEventListener(IMPORT_EVENT_NAME, handleResult);

        try {
            // Invoke directly on the injected bridge object; detached Android WebView methods throw.
            bridge.openTextFile(requestId);
        } catch (bridgeError) {
            window.removeEventListener(IMPORT_EVENT_NAME, handleResult);
            reject(
                bridgeError instanceof Error
                    ? bridgeError
                    : new Error("Failed to launch Android file picker.")
            );
        }
    });
}
