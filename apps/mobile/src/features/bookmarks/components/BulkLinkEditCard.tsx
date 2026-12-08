/**
 * Selectable inline-editable bookmark card rendered inside BulkFolderLinksModal.
 */

import type { BulkLinkEditInput } from "../state/folder-bulk-mutations";

interface BulkLinkEditCardProps {
  edit: BulkLinkEditInput;
  isSelected: boolean;
  errorMessage?: string;
  onToggleSelect: (bookmarkId: string) => void;
  onChangeField: (
    bookmarkId: string,
    field: "title" | "url",
    value: string
  ) => void;
  onCopySingle: (url: string) => void;
  onDeleteSingle: (bookmarkId: string) => void;
}

/**
 * Render one checkable bookmark row with inline title/URL inputs and quick Copy/Delete actions.
 */
export default function BulkLinkEditCard({
  edit,
  isSelected,
  errorMessage,
  onToggleSelect,
  onChangeField,
  onCopySingle,
  onDeleteSingle,
}: BulkLinkEditCardProps) {
  const hasError = Boolean(errorMessage);

  return (
    <div
      className={`rounded-xl border p-3 transition ${
        hasError
          ? "border-red-500/70 bg-red-500/5"
          : isSelected
            ? "border-teal-500/70 bg-teal-500/5"
            : "border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/60"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelect(edit.id)}
          aria-label={`Select ${edit.title || edit.url}`}
          className="mt-2.5 h-4 w-4 shrink-0 rounded accent-teal-600"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <input
            type="text"
            value={edit.title}
            onChange={(event) =>
              onChangeField(edit.id, "title", event.target.value)
            }
            placeholder="Link title"
            aria-label="Link title"
            className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none focus:border-teal-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />

          <input
            type="url"
            value={edit.url}
            onChange={(event) =>
              onChangeField(edit.id, "url", event.target.value)
            }
            placeholder="https://example.com"
            aria-label="Link URL"
            className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs text-zinc-800 outline-none dark:bg-zinc-900 dark:text-zinc-200 ${
              hasError
                ? "border-red-500 focus:border-red-500"
                : "border-zinc-300 focus:border-teal-500 dark:border-zinc-700"
            }`}
          />

          {errorMessage && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {errorMessage}
            </p>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-end gap-1.5 pl-6">
        <button
          type="button"
          disabled={!edit.url.trim()}
          onClick={() => onCopySingle(edit.url)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition active:bg-zinc-100 disabled:opacity-45 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:active:bg-zinc-800"
        >
          Copy
        </button>
        <button
          type="button"
          onClick={() => onDeleteSingle(edit.id)}
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-600 transition active:bg-red-500/20 dark:text-red-400"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
