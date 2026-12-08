"use client";

import { useRef, useState } from "react";
import type { BackupExportFormat, Bookmark, BookmarkPage } from "@timber/core";
import {
  AddLinkModal,
  BookmarkActionModals,
  CatalogList,
  ConfirmDialog,
  EmptyCatalogState,
  FolderActionModals,
  FolderNameModal,
  MobileHeader,
  SettingsModal,
  StatusBanner,
  copyBookmarkUrl,
  exportMobileBackupFile,
  formatExportSuccessMessage,
  hasNativeImportBridge,
  pickMobileBackupFileNative,
  useMobileBookmarkActions,
  useMobileFolderActions,
  useMobileLayoutActions,
  useSharedLinkIntent,
  useTimberCatalog,
  type BookmarkActionMenuTarget,
} from "@/features/bookmarks";
import {
  BrowserPickerModal,
  useMobileBrowsers,
  type InstalledBrowser,
} from "@/features/browsers";
import {
  buildCssBackgroundUrl,
  hasNativeImageBridge,
  pickMobileBackgroundImageNative,
  processWebBackgroundImageFile,
  useMobileTheme,
} from "@/features/theme";

// Tracks a pending destructive action awaiting explicit confirmation from the user.
type PendingConfirmation =
  | { kind: "clear" }
  | { kind: "replace"; fileName: string; text: string };

/**
 * Read a selected File immediately with a FileReader fallback for Android WebView content:// URIs.
 */
async function readSelectedFileText(file: File): Promise<string> {
  const text = await file.text();
  if (text.length > 0 || file.size === 0) {
    return text;
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () =>
      reject(new Error("Could not read the selected backup file."));
    reader.readAsText(file, "utf-8");
  });
}

/**
 * Main Android screen for importing Timber JSON backups, searching, and opening bookmarks.
 */
export default function Home() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const {
    themeMode,
    setThemeMode,
    backgroundImage,
    setBackgroundImage,
    clearBackgroundImage,
  } = useMobileTheme();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isPickingBackground, setIsPickingBackground] = useState(false);


  const [browserPickerBookmark, setBrowserPickerBookmark] =
    useState<Bookmark | null>(null);
  const {
    installedBrowsers,
    isBridgeAvailable,
    systemDefaultBrowser,
    effectiveDefaultBrowser,
    activePreferredPackage,
    defaultBrowserLabel,
    setPreferredPackage,
    refreshInstalledBrowsers,
    openInDefaultBrowser,
    openInSelectedBrowser,
  } = useMobileBrowsers();


  const [pendingConfirm, setPendingConfirm] =
    useState<PendingConfirmation | null>(null);
  const [isAddLinkOpen, setIsAddLinkOpen] = useState(false);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [bookmarkMenuTarget, setBookmarkMenuTarget] =
    useState<BookmarkActionMenuTarget | null>(null);
  const [folderMenuTarget, setFolderMenuTarget] = useState<BookmarkPage | null>(
    null
  );
  const [isEditingRootLayout, setIsEditingRootLayout] = useState(false);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);

  const {
    state,
    commitState,
    isLoaded,
    hasCatalogData,
    bookmarks,
    folders,
    bookmarksById,
    rootTiles,
    query,
    setQuery,
    searchResults,
    importMode,
    setImportMode,
    status,
    setStatus,
    error,
    setError,
    handleImportJsonText,
    handleClearCatalog,
  } = useTimberCatalog();

  const {
    handleCreateLink,
    handleCreateFolder,
    handleEditBookmark,
    handleAddBookmarkToFolder,
    handleRemoveBookmarkFromFolder,
    handleDeleteBookmarkInstance,
    handleDeleteBookmarkAll,
  } = useMobileBookmarkActions({
    state,
    commitState,
    setStatus,
    setError,
  });

  const {
    handleRenameFolder,
    handleDeleteFolder,
    handleSaveFolderLinkEdits,
    handleDeleteFolderLinks,
    handleCopyFolderLinks,
  } = useMobileFolderActions({
    state,
    commitState,
    setStatus,
    setError,
  });

  const {
    handleSortRoot,
    handleReorderRoot,
    handleSortFolder,
    handleReorderFolder,
  } = useMobileLayoutActions({
    state,
    commitState,
    setStatus,
    setError,
  });

  function handleToggleEditRootLayout() {
    setIsEditingRootLayout((prev) => {
      const next = !prev;
      if (next) {
        setEditingFolderId(null);
        setQuery("");
      }
      return next;
    });
  }

  function handleStartReorderFolder(folderId: string) {
    setIsEditingRootLayout(false);
    setQuery("");
    setEditingFolderId(folderId);
  }

  useSharedLinkIntent({
    isLoaded,
    state,
    folders,
    commitState,
    setStatus,
  });


  /**
   * Open a bookmark link in the user's preferred or mobile default browser and surface any error.
   */
  async function handleOpenBookmark(url: string) {
    try {
      setError("");
      await openInDefaultBrowser(url);
    } catch (openError) {
      setError(
        openError instanceof Error ? openError.message : "Failed to open link."
      );
    }
  }

  /**
   * Open the browser picker modal after refreshing the list of installed mobile browsers.
   */
  function handleChooseBrowser(bookmark: Bookmark) {
    refreshInstalledBrowsers();
    setBrowserPickerBookmark(bookmark);
  }

  /**
   * Open a bookmark link in a user-selected browser and optionally persist it as the default.
   */
  async function handleOpenInSelectedBrowser(
    url: string,
    browser: InstalledBrowser,
    shouldSetAsDefault: boolean
  ) {
    if (shouldSetAsDefault) {
      setPreferredPackage(browser.packageName);
      setStatus(`Default browser set to ${browser.label}.`);
    }

    try {
      setError("");
      await openInSelectedBrowser(url, browser.packageName);
    } catch (openError) {
      setError(
        openError instanceof Error ? openError.message : "Failed to open link."
      );
    }
  }

  /**
   * Export the current mobile catalog to a JSON backup or Netscape HTML file.
   */
  async function handleExportBackup(format: BackupExportFormat) {
    if (isExporting) return;

    setIsSettingsOpen(false);
    setIsExporting(true);
    setError("");

    try {
      const outcome = await exportMobileBackupFile(state, format);
      if (outcome.status === "saved") {
        setStatus(formatExportSuccessMessage(format, outcome.filename));
      }
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Failed to export bookmarks."
      );
    } finally {
      setIsExporting(false);
    }
  }

  /**
- Copy a bookmark URL to the Android clipboard and show a transient confirmation message.
   */
  async function handleCopyBookmark(url: string) {
    try {
      setError("");
      await copyBookmarkUrl(url);
      setStatus("Link copied to clipboard.");
    } catch (copyError) {
      setError(
        copyError instanceof Error
          ? copyError.message
          : "Failed to copy link."
      );
    }
  }

/**
   * Launch Android's native SAF document picker when available, or fall back to <input type="file">.
   */
  async function handleTriggerImport() {
    if (!hasNativeImportBridge()) {
      fileInputRef.current?.click();
      return;
    }

    if (isImporting) return;

    setIsSettingsOpen(false);
    setIsImporting(true);
    setError("");

    try {
      const outcome = await pickMobileBackupFileNative();
      if (outcome.status === "cancelled") return;

      if (importMode === "replace" && hasCatalogData) {
        setPendingConfirm({
          kind: "replace",
          fileName: outcome.fileName,
          text: outcome.text,
        });
        return;
      }

      handleImportJsonText(outcome.text);
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "Failed to import backup JSON file."
      );
    } finally {
      setIsImporting(false);
    }
  }

  /**
   * Read the chosen backup file immediately before clearing the input, then confirm Replace if needed.
   */
  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setIsSettingsOpen(false);

    try {
      setError("");
      const text = await readSelectedFileText(file);

      if (!text.trim()) {
        setError(
          `Could not read "${file.name}" (received 0 characters; file size ${file.size} bytes).`
        );
        return;
      }

      if (importMode === "replace" && hasCatalogData) {
        setPendingConfirm({ kind: "replace", fileName: file.name, text });
        return;
      }

      handleImportJsonText(text);
    } catch (readError) {
      setError(
        readError instanceof Error
          ? readError.message
          : "Failed to read the selected backup file."
      );
    } finally {
      // Reset only after reading finishes so Android WebView does not invalidate the File handle.
      input.value = "";
    }
  }

  /**
   * Execute the pending destructive action after explicit user confirmation.
   */
  function handleConfirmAction() {
    if (!pendingConfirm) return;

    if (pendingConfirm.kind === "clear") {
      handleClearCatalog();
    } else {
      handleImportJsonText(pendingConfirm.text);
    }

    setPendingConfirm(null);
  }

  /**
   * Launch Android's native SAF image picker or fall back to <input type="file"> on desktop web dev.
   */
  async function handlePickBackgroundImage() {
    if (!hasNativeImageBridge()) {
      bgFileInputRef.current?.click();
      return;
    }

    if (isPickingBackground) return;

    setIsPickingBackground(true);
    setError("");

    try {
      const outcome = await pickMobileBackgroundImageNative();
      if (outcome.status === "cancelled") return;

      setBackgroundImage(outcome.dataUrl);
      setStatus("Custom background image applied.");
    } catch (pickError) {
      setError(
        pickError instanceof Error
          ? pickError.message
          : "Failed to set background image."
      );
    } finally {
      setIsPickingBackground(false);
    }
  }

  /**
   * Process a browser-selected background image file on desktop web dev.
   */
  async function handleBackgroundFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setIsPickingBackground(true);
    setError("");

    try {
      const dataUrl = await processWebBackgroundImageFile(file);
      setBackgroundImage(dataUrl);
      setStatus("Custom background image applied.");
    } catch (fileError) {
      setError(
        fileError instanceof Error
          ? fileError.message
          : "Failed to set background image."
      );
    } finally {
      input.value = "";
      setIsPickingBackground(false);
    }
  }

  /**
   * Validate and persist a user-pasted background image URL.
   */
  function handleApplyBackgroundUrl(url: string): boolean {
    try {
      setError("");
      setBackgroundImage(url);
      setStatus("Custom background image applied.");
      return true;
    } catch (urlError) {
      setError(
        urlError instanceof Error
          ? urlError.message
          : "Failed to apply background image URL."
      );
      return false;
    }
  }

  /**
   * Remove the active custom background image and restore the solid theme.
   */
  function handleClearBackgroundImage() {
    clearBackgroundImage();
    setStatus("Background image removed.");
  }

  const backgroundLayerUrl = buildCssBackgroundUrl(backgroundImage);

  return (
    <>
      {backgroundLayerUrl && (
        <div
          aria-hidden="true"
          className="timber-bg-layer"
          style={{ backgroundImage: backgroundLayerUrl }}
        />
      )}

      <div className="timber-app-shell relative z-10 min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <MobileHeader
        bookmarkCount={bookmarks.length}
        folderCount={folders.length}
        query={query}
        onQueryChange={setQuery}
        onAddLink={() => setIsAddLinkOpen(true)}
        onCreateFolder={() => setIsCreateFolderOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        canReorderRoot={rootTiles.length >= 2}
        isEditingRootLayout={isEditingRootLayout}
        onToggleEditRootLayout={handleToggleEditRootLayout}
        onSortRoot={handleSortRoot}
      />

      <main className="safe-area-bottom mx-auto max-w-2xl px-4 pt-3">
        <StatusBanner
          status={status}
          error={error}
          onDismissStatus={() => setStatus("")}
          onDismissError={() => setError("")}
        />

        {!isLoaded ? (
          <p className="py-12 text-center text-xs text-zinc-500">
            Loading bookmarks...
          </p>
        ) : !hasCatalogData ? (
          <EmptyCatalogState
            onTriggerImport={() => void handleTriggerImport()}
            onAddLink={() => setIsAddLinkOpen(true)}
            onCreateFolder={() => setIsCreateFolderOpen(true)}
          />
        ) : (
          <CatalogList
            query={query}
            searchResults={searchResults}
            rootTiles={rootTiles}
            folders={folders}
            bookmarksById={bookmarksById}
            defaultBrowserLabel={defaultBrowserLabel}
            isEditingRootLayout={isEditingRootLayout}
            editingFolderId={editingFolderId}
            onStopEditingFolder={() => setEditingFolderId(null)}
            onReorderRoot={handleReorderRoot}
            onReorderFolder={handleReorderFolder}
            onOpenUrl={(url) => void handleOpenBookmark(url)}
            onChooseBrowser={handleChooseBrowser}
            onCopyUrl={(url) => void handleCopyBookmark(url)}
            onOpenBookmarkActions={(bookmark, location) =>
              setBookmarkMenuTarget({ bookmark, location })
            }
            onOpenFolderActions={(folder) => setFolderMenuTarget(folder)}
          />
        )}
      </main>
      
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={handleFileChange}
      />

      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handleBackgroundFileChange}
      />

      {isSettingsOpen && (
        <SettingsModal
          themeMode={themeMode}
          onThemeModeChange={setThemeMode}
          backgroundImage={backgroundImage}
          isPickingBackground={isPickingBackground}
          onPickBackgroundImage={() => void handlePickBackgroundImage()}
          onApplyBackgroundUrl={handleApplyBackgroundUrl}
          onClearBackgroundImage={handleClearBackgroundImage}
          installedBrowsers={installedBrowsers}
          systemDefaultBrowserLabel={systemDefaultBrowser?.label ?? null}
          preferredBrowserPackage={activePreferredPackage}
          onPreferredBrowserChange={setPreferredPackage}
          importMode={importMode}
          onImportModeChange={setImportMode}
          onTriggerImport={() => void handleTriggerImport()}
          onExportBackup={(format) => void handleExportBackup(format)}
          isExporting={isExporting}
          hasCatalogData={hasCatalogData}
          onClearCatalog={() => {
            setIsSettingsOpen(false);
            setPendingConfirm({ kind: "clear" });
          }}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {pendingConfirm && (
        <ConfirmDialog
          title={
            pendingConfirm.kind === "clear"
              ? "Clear all bookmarks?"
              : "Replace current bookmarks?"
          }
          description={
            pendingConfirm.kind === "clear"
              ? `This removes all ${bookmarks.length} bookmarks and ${folders.length} folders from this device. This can't be undone.`
              : `Importing "${pendingConfirm.fileName}" in Replace mode will overwrite your current ${bookmarks.length} bookmarks and ${folders.length} folders.`
          }
          confirmLabel={
            pendingConfirm.kind === "clear" ? "Clear All" : "Replace All"
          }
          isDanger
          onConfirm={handleConfirmAction}
          onCancel={() => setPendingConfirm(null)}
        />
      )}

      {browserPickerBookmark && (
        <BrowserPickerModal
          bookmark={browserPickerBookmark}
          browsers={installedBrowsers}
          isBridgeAvailable={isBridgeAvailable}
          effectiveDefaultBrowser={effectiveDefaultBrowser}
          defaultBrowserLabel={defaultBrowserLabel}
          hasCustomDefault={activePreferredPackage !== null}
          onOpenInDefault={(url) => void handleOpenBookmark(url)}
          onSelectBrowser={(url, browser, shouldSetAsDefault) =>
            void handleOpenInSelectedBrowser(url, browser, shouldSetAsDefault)
          }
          onClose={() => setBrowserPickerBookmark(null)}
        />
      )}

      {isAddLinkOpen && (
        <AddLinkModal
          folders={folders}
          onCreate={handleCreateLink}
          onClose={() => setIsAddLinkOpen(false)}
        />
      )}

      {isCreateFolderOpen && (
        <FolderNameModal
          title="New folder"
          submitLabel="Create Folder"
          onSubmit={(name) => handleCreateFolder(name)}
          onClose={() => setIsCreateFolderOpen(false)}
        />
      )}

      <BookmarkActionModals
        menuTarget={bookmarkMenuTarget}
        bookmarks={bookmarks}
        bookmarksById={bookmarksById}
        folders={folders}
        rootBookmarkIds={state?.rootBookmarkIds ?? []}
        onCloseMenu={() => setBookmarkMenuTarget(null)}
        onEditBookmark={handleEditBookmark}
        onAddBookmarkToFolder={handleAddBookmarkToFolder}
        onRemoveBookmarkFromFolder={handleRemoveBookmarkFromFolder}
        onDeleteBookmarkInstance={handleDeleteBookmarkInstance}
        onDeleteBookmarkAll={handleDeleteBookmarkAll}
        onCopyUrl={(url) => void handleCopyBookmark(url)}
      />
      
      <FolderActionModals
        menuFolder={folderMenuTarget}
        folders={folders}
        bookmarksById={bookmarksById}
        onCloseMenu={() => setFolderMenuTarget(null)}
        onCreateLink={handleCreateLink}
        onCreateFolder={handleCreateFolder}
        onRenameFolder={handleRenameFolder}
        onDeleteFolder={(folderId) => {
          if (editingFolderId === folderId) {
            setEditingFolderId(null);
          }
          return handleDeleteFolder(folderId);
        }}
        onSaveFolderLinkEdits={handleSaveFolderLinkEdits}
        onDeleteFolderLinks={(folderId, bookmarkIds, alsoDeleteFolder) => {
          if (alsoDeleteFolder && editingFolderId === folderId) {
            setEditingFolderId(null);
          }
          return handleDeleteFolderLinks(
            folderId,
            bookmarkIds,
            alsoDeleteFolder
          );
        }}
        onCopyFolderLinks={(urls) => void handleCopyFolderLinks(urls)}
        onSortFolder={handleSortFolder}
        onStartReorderFolder={handleStartReorderFolder}
      />

      </div>
    </>
  );
}
