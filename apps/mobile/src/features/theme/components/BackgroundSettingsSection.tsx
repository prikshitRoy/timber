/**
 * Settings sub-section for choosing a custom mobile background image (local photo or URL),
 * previewing the active wallpaper, and clearing it back to the solid theme.
 */

import { useState, type FormEvent } from "react";
import { validateBackgroundImageValue } from "../storage/background-validation";

interface BackgroundSettingsSectionProps {
  backgroundImage: string | null;
  isPickingImage: boolean;
  onPickImageFile: () => void;
  onApplyImageUrl: (url: string) => boolean;
  onClearBackgroundImage: () => void;
}

/**
 * Render background image upload, URL entry, live preview, and removal controls inside SettingsModal.
 */
export default function BackgroundSettingsSection({
  backgroundImage,
  isPickingImage,
  onPickImageFile,
  onApplyImageUrl,
  onClearBackgroundImage,
}: BackgroundSettingsSectionProps) {
  const [urlInput, setUrlInput] = useState("");
  const [validationError, setValidationError] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);

  function handleSubmitUrl(event: FormEvent) {
    event.preventDefault();
    try {
      const validated = validateBackgroundImageValue(urlInput);
      setValidationError("");
      setPreviewFailed(false);
      if (onApplyImageUrl(validated)) {
        setUrlInput("");
      }
    } catch (error) {
      setValidationError(
        error instanceof Error
          ? error.message
          : "Please enter a valid http:// or https:// image URL."
      );
    }
  }

  return (
    <div className="mt-4 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800/80">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Background Image
        </span>
        {backgroundImage && (
          <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
            Frosted Glass Active
          </span>
        )}
      </div>

      {backgroundImage && (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
          {previewFailed ? (
            <p className="px-3 py-4 text-center text-xs text-amber-600 dark:text-amber-400">
              Preview could not load. Check that this image URL is reachable.
            </p>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={backgroundImage}
              src={backgroundImage}
              alt="Current custom background preview"
              onLoad={() => setPreviewFailed(false)}
              onError={() => setPreviewFailed(true)}
              className="h-24 w-full object-cover"
            />
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          disabled={isPickingImage}
          onClick={onPickImageFile}
          className="flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 transition active:bg-zinc-200 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:active:bg-zinc-800"
        >
          {isPickingImage ? "Loading..." : "Upload Image..."}
        </button>

        {backgroundImage && (
          <button
            type="button"
            onClick={() => {
              setPreviewFailed(false);
              onClearBackgroundImage();
            }}
            className="shrink-0 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 transition active:bg-red-500/20 dark:text-red-400"
          >
            Remove
          </button>
        )}
      </div>

      <form onSubmit={handleSubmitUrl} className="mt-2 flex items-center gap-2">
        <input
          type="url"
          value={urlInput}
          onChange={(event) => {
            setUrlInput(event.target.value);
            if (validationError) setValidationError("");
          }}
          placeholder="Or paste image URL (https://...)"
          aria-label="Background image URL"
          className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-teal-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder-zinc-500"
        />

        <button
          type="submit"
          disabled={!urlInput.trim()}
          className="shrink-0 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition active:bg-teal-700 disabled:opacity-45"
        >
          Apply
        </button>
      </form>

      {validationError && (
        <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
          {validationError}
        </p>
      )}
    </div>
  );
}
