/**
 * Shared local-date filename builder for Timber JSON backups and Netscape HTML exports.
 */

export type BackupExportFormat = "json" | "html";

/**
 * Build a local YYYY-MM-DD filename for a JSON backup or Netscape HTML bookmark export.
 */
export function backupFileName(
    format: BackupExportFormat,
    date: Date = new Date()
): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const base = format === "json" ? "timber-backup" : "timber-bookmarks";

    return `${base}-${year}-${month}-${day}.${format}`;
}
