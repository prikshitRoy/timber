/**
 * Unit tests for bookmark and folder domain mutations, deduplication, and cascading folder deletion.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createEmptyTestState } from "../testing/test-state-factory.ts";
import { normalizeBookmarkUrl } from "./bookmark-normalizer.ts";
import {
  countBookmarkInstancesInState,
  deleteAllBookmarksWithSameUrlInState,
  deleteBookmarkInstanceInState,
} from "./operations/bookmark-instances.ts";
import {
  addBookmarkToRootInState,
  createManualLinkInState,
  deleteBookmarksInState,
  removeNativeBookmarkInState,
  updateBookmarkInState,
  updateBookmarksInState,
  upsertNativeBookmarkInState,
} from "./operations/bookmark-mutations.ts";
import {
  addBookmarkToPageInState,
  createPageInState,
  deletePageInState,
  getBookmarksForPageInState,
  renamePageInState,
  setFolderChildOrderInState,
} from "./operations/folder-mutations.ts";
import {
  applySyncDiffInState,
  computeSyncDiffInState,
  ensureNativeFoldersInState,
} from "./operations/sync-mutations.ts";
import { computeRootTiles } from "./root-layout.ts";

describe("bookmark and folder mutations", () => {
  it("creates independent bookmarks for distinct native occurrences sharing a normalized URL", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");

    // Act
    const first = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-1",
      url: "https://github.com",
      title: "GitHub",
    });
    const duplicate = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-2",
      url: "https://GITHUB.com/",
      title: "GitHub Duplicate",
    });

    // Assert
    assert.notEqual(first.id, duplicate.id);
    assert.equal(state.bookmarks.length, 2);
    assert.equal(first.title, "GitHub");
    assert.equal(duplicate.title, "GitHub Duplicate");
    assert.equal(
      duplicate.normalizedUrl,
      normalizeBookmarkUrl("https://github.com")
    );
    assert.equal(state.bookmarkSources.length, 2);
  });

  it("removes only the removed native occurrence's bookmark while keeping the other copy", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");
    upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-1",
      url: "https://github.com",
      title: "GitHub",
    });
    const second = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-2",
      url: "https://github.com/",
      title: "GitHub 2",
    });

    // Act
    removeNativeBookmarkInState(state, "source-1", "native-1");

    // Assert
    assert.equal(state.bookmarks.length, 1);
    assert.equal(state.bookmarks[0]?.id, second.id);
    assert.equal(state.bookmarkSources.length, 1);
  });

  it("keeps a foldered bookmark visible on the root grid when added via addBookmarkToRootInState", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");
    const github = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-1",
      url: "https://github.com",
      title: "GitHub",
    });
    const folder = createPageInState(state, "Dev Tools");
    addBookmarkToPageInState(state, folder.id, github.id);

    // Act
    addBookmarkToRootInState(state, github.id);
    const rootTiles = computeRootTiles(state);

    // Assert
    const pageBookmarks = getBookmarksForPageInState(state, folder.id);
    assert.equal(pageBookmarks.length, 1);
    assert.equal(
      rootTiles.some(
        (tile) => tile.kind === "link" && tile.bookmark.id === github.id
      ),
      true
    );
  });

  it("recursively deletes nested sub-folders without deleting duplicate copies used by surviving folders", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");
    const sharedBookmark = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-1",
      url: "https://shared.example.com",
      title: "Shared",
    });
    const parentFolder = createPageInState(state, "Parent");
    const childFolder = createPageInState(state, "Child", parentFolder.id);
    const survivingFolder = createPageInState(state, "Surviving");

    addBookmarkToPageInState(state, childFolder.id, sharedBookmark.id);
    addBookmarkToPageInState(state, survivingFolder.id, sharedBookmark.id);

    // Act
    deletePageInState(state, parentFolder.id);

    // Assert
    const remainingFolderIds = state.pages
      .filter((page) => page.type === "custom")
      .map((page) => page.id);
    assert.deepEqual(remainingFolderIds, [survivingFolder.id]);
    assert.equal(state.bookmarks.length, 1);
    assert.equal(survivingFolder.bookmarkIds?.length, 1);
    assert.equal(
      state.bookmarks[0]?.id,
      survivingFolder.bookmarkIds?.[0]
    );
  });

  it("removes deleted bookmarks from catalog, sources, rootBookmarkIds, and custom folders", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");
    const bookmark = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-1",
      url: "https://delete-me.example.com",
      title: "Delete Me",
    });
    const folder = createPageInState(state, "Folder");
    addBookmarkToPageInState(state, folder.id, bookmark.id);
    addBookmarkToRootInState(state, bookmark.id);

    // Act
    deleteBookmarksInState(state, [bookmark.id]);

    // Assert
    assert.equal(state.bookmarks.length, 0);
    assert.equal(state.bookmarkSources.length, 0);
    assert.deepEqual(state.rootBookmarkIds, []);
    assert.deepEqual(folder.bookmarkIds, []);
  });

  it("deletes only the selected root or folder instance without removing other copies", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");
    const bookmark = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-1",
      url: "https://duplicate.example.com",
      title: "Duplicate Link",
    });
    const folderA = createPageInState(state, "Folder A");
    const folderB = createPageInState(state, "Folder B");
    addBookmarkToPageInState(state, folderA.id, bookmark.id);
    addBookmarkToPageInState(state, folderB.id, bookmark.id);
    addBookmarkToRootInState(state, bookmark.id);

    const folderBId = folderB.bookmarkIds?.[0];
    assert.ok(folderBId);
    assert.notEqual(folderBId, bookmark.id);
    assert.equal(countBookmarkInstancesInState(state, bookmark.id), 3);

    // Act 1: Delete only the root instance
    deleteBookmarkInstanceInState(state, bookmark.id, { kind: "root" });

    // Assert 1: Root instance is gone, both folder copies remain
    assert.equal(countBookmarkInstancesInState(state, bookmark.id), 2);
    assert.deepEqual(state.rootBookmarkIds, []);
    assert.deepEqual(folderA.bookmarkIds, [bookmark.id]);
    assert.deepEqual(folderB.bookmarkIds, [folderBId]);

    // Act 2: Delete only the Folder A instance
    deleteBookmarkInstanceInState(state, bookmark.id, {
      kind: "folder",
      folderId: folderA.id,
    });

    // Assert 2: Folder A copy is gone, Folder B copy remains
    assert.equal(countBookmarkInstancesInState(state, folderBId), 1);
    assert.deepEqual(folderA.bookmarkIds, []);
    assert.deepEqual(folderB.bookmarkIds, [folderBId]);
    assert.equal(state.bookmarks.length, 1);
  });

  it("keeps titles isolated per folder for duplicate URLs and deletes all copies by normalized URL", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");
    const folderA = createPageInState(state, "Work");
    const folderB = createPageInState(state, "Personal");

    const linkA = createManualLinkInState(state, "https://docs.example.com", "Work Docs");
    addBookmarkToPageInState(state, folderA.id, linkA.id);

    const linkB = createManualLinkInState(state, "https://DOCS.example.com/", "Personal Docs");
    addBookmarkToPageInState(state, folderB.id, linkB.id);

    // Act 1: Rename only Folder A's copy
    updateBookmarkInState(state, linkA.id, { title: "Renamed Work Docs" });

    // Assert 1: Folder B's copy keeps its own title
    assert.notEqual(linkA.id, linkB.id);
    assert.equal(state.bookmarks.find((b) => b.id === linkA.id)?.title, "Renamed Work Docs");
    assert.equal(state.bookmarks.find((b) => b.id === linkB.id)?.title, "Personal Docs");
    assert.equal(countBookmarkInstancesInState(state, linkA.id), 2);

    // Act 2: Delete all duplicates by normalized URL
    deleteAllBookmarksWithSameUrlInState(state, linkA.id);

    // Assert 2: Both copies are removed
    assert.equal(state.bookmarks.length, 0);
    assert.deepEqual(folderA.bookmarkIds, []);
    assert.deepEqual(folderB.bookmarkIds, []);
  });

  it("detects and adds browser bookmarks into a new or different folder with their own browser title", () => {
    // Arrange
    const state = createEmptyTestState("brave", "source-1");
    const existing = upsertNativeBookmarkInState(state, {
      sourceId: "source-1",
      nativeBookmarkId: "native-1",
      url: "https://example.com",
      title: "Custom Name in A",
      folderPath: ["Bookmarks bar", "Folder A"],
    });
    const folderA = createPageInState(state, "Folder A");
    addBookmarkToPageInState(state, folderA.id, existing.id);

    // Browser now also has the same URL inside "Folder B" (and an empty "Folder C")
    const nativeBookmarks = [
      {
        nativeBookmarkId: "native-1",
        url: "https://example.com",
        title: "Example",
        folderPath: ["Bookmarks bar", "Folder A"],
      },
      {
        nativeBookmarkId: "native-2",
        url: "https://example.com",
        title: "Example in B",
        folderPath: ["Bookmarks bar", "Folder B"],
      },
    ];

    // Act
    ensureNativeFoldersInState(state, [["Bookmarks bar", "Folder C"]]);
    const diff = computeSyncDiffInState(state, "source-1", nativeBookmarks);
    applySyncDiffInState(state, "source-1", nativeBookmarks, {
      acceptedNativeIds: diff.additions.map(
        (item) => item.native.nativeBookmarkId
      ),
    });

    // Assert
    assert.equal(diff.additions.length, 1);
    assert.equal(diff.additions[0]?.native.nativeBookmarkId, "native-2");

    const folderB = state.pages.find(
      (page) => page.type === "custom" && page.name === "Folder B"
    );
    const folderC = state.pages.find(
      (page) => page.type === "custom" && page.name === "Folder C"
    );
    assert.ok(folderB);
    assert.ok(folderC);
    assert.equal(folderB.bookmarkIds?.length, 1);
    assert.notEqual(folderB.bookmarkIds?.[0], existing.id);
    assert.equal(
      state.bookmarks.find((b) => b.id === folderB.bookmarkIds?.[0])?.title,
      "Example in B"
    );
    assert.equal(
      state.bookmarks.find((b) => b.id === existing.id)?.title,
      "Custom Name in A"
    );
    assert.deepEqual(folderA.bookmarkIds, [existing.id]);
  });

  it("keeps root-pinned copies, cleans parent childOrder, and resets activePageId when deleting a nested folder", () => {
    const state = createEmptyTestState("brave", "source-1");
    const rootLink = createManualLinkInState(
      state,
      "https://pinned.example.com",
      "Pinned"
    );
    addBookmarkToRootInState(state, rootLink.id);

    const parent = createPageInState(state, "Parent");
    const child = createPageInState(state, "Child", parent.id);
    addBookmarkToPageInState(state, child.id, rootLink.id);
    setFolderChildOrderInState(state, parent.id, [`sf:${child.id}`]);
    state.activePageId = child.id;

    deletePageInState(state, child.id);

    assert.deepEqual(parent.childOrder, []);
    assert.equal(state.activePageId, "page-all");
    assert.deepEqual(state.rootBookmarkIds, [rootLink.id]);
    assert.equal(state.bookmarks.length, 1);
    assert.equal(state.bookmarks[0]?.id, rootLink.id);
  });

  it("batch-updates only targeted bookmarks and validates folder renames", () => {
    const state = createEmptyTestState("brave", "source-1");
    const folderA = createPageInState(state, "Folder A");
    const folderB = createPageInState(state, "Folder B");
    const linkA = createManualLinkInState(state, "https://a.example.com", "A");
    const linkB = createManualLinkInState(state, "https://a.example.com", "B");
    addBookmarkToPageInState(state, folderA.id, linkA.id);
    addBookmarkToPageInState(state, folderB.id, linkB.id);

    updateBookmarksInState(state, [
      { id: linkA.id, title: "A Updated", url: "https://updated.example.com" },
    ]);
    renamePageInState(state, folderA.id, "  Renamed A  ");

    assert.equal(state.bookmarks.find((b) => b.id === linkA.id)?.title, "A Updated");
    assert.equal(state.bookmarks.find((b) => b.id === linkB.id)?.title, "B");
    assert.equal(folderA.name, "Renamed A");
    assert.throws(
      () => renamePageInState(state, folderA.id, "   "),
      /Page name cannot be empty/
    );
  });
});
