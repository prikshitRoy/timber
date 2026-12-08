/**
 * Pure builders and validators for exporting Timber mobile bookmarks to JSON or Netscape HTML.
 */

import {
    backupFileName,
    createBackup,
    exportBookmarksHtml,
    type BackupExportFormat,
    type TimberState,
} from "@timber/core";

export interface MobileBackupExportPayload {
    format: BackupExportFormat;
    filename: string;
    mimeType: string;
    content: string;
}

export type NativeExportStatus = "saved" | "cancelled" | "error";

export interface NativeExportResult {
    requestId: string;
    status: NativeExportStatus;
    displayName?: string;
    message?: string;
}

export type NativeImportStatus = "loaded" | "cancelled" | "error";

export interface NativeImportResult {
    requestId: string;
    status: NativeImportStatus;
    displayName?: string;
    message?: string;
}

/**
 * Check whether the mobile state contains at least one bookmark or custom folder to export.
 */
export function hasExportableCatalogData(state: TimberState | null): boolean {
    if (!state) return false;
    if (state.bookmarks.length > 0) return true;
    return state.pages.some((page) => page.type === "custom");
}

/**
 * Serialize TimberState into a downloadable JSON backup or Netscape HTML bookmark payload.
 */
export function buildMobileExportPayload(
    state: TimberState | null,
    format: BackupExportFormat,
    date: Date = new Date()
): MobileBackupExportPayload {
    if (!hasExportableCatalogData(state) || !state) {
        throw new Error("There are no bookmarks or folders to export.");
    }

    const filename = backupFileName(format, date);

    if (format === "json") {
        return {
            format,
            filename,
            mimeType: "application/json",
            content: JSON.stringify(createBackup(state), null, 2),
        };
    }

    return {
        format,
        filename,
        mimeType: "text/html",
        content: exportBookmarksHtml(state),
    };
}

/**
 * Validate a raw event detail payload emitted by the Android ExportBridge.
 */
export function parseNativeExportResult(raw: unknown): NativeExportResult | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }

    const record = raw as Record<string, unknown>;
    const requestId =
        typeof record.requestId === "string" ? record.requestId.trim() : "";
    const status = record.status;

    if (
        !requestId ||
        (status !== "saved" && status !== "cancelled" && status !== "error")
    ) {
        return null;
    }

    const displayName =
        typeof record.displayName === "string" && record.displayName.trim()
            ? record.displayName.trim()
            : undefined;
    const message =
        typeof record.message === "string" && record.message.trim()
            ? record.message.trim()
            : undefined;

    return {
        requestId,
        status,
        displayName,
        message,
    };
}

/**
 * Validate a raw event detail payload emitted by the Android native file opener.
 */
export function parseNativeImportResult(raw: unknown): NativeImportResult | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }

    const record = raw as Record<string, unknown>;
    const requestId =
        typeof record.requestId === "string" ? record.requestId.trim() : "";
    const status = record.status;

    if (
        !requestId ||
        (status !== "loaded" && status !== "cancelled" && status !== "error")
    ) {
        return null;
    }

    const displayName =
        typeof record.displayName === "string" && record.displayName.trim()
            ? record.displayName.trim()
            : undefined;
    const message =
        typeof record.message === "string" && record.message.trim()
            ? record.message.trim()
            : undefined;

    return {
        requestId,
        status,
        displayName,
        message,
    };
}

/**
 * Build a user-facing confirmation message after a backup export completes.
 */
export function formatExportSuccessMessage(
    format: BackupExportFormat,
    filename: string
): string {
    return format === "json"
        ? `Backup saved as "${filename}".`
        : `Bookmarks HTML saved as "${filename}".`;
}
