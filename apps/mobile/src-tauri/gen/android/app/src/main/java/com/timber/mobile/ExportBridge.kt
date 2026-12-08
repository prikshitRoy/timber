package com.timber.mobile

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import org.json.JSONObject
import java.io.FileOutputStream

/**
 * WebView JavaScript bridge for saving and opening UTF-8 backup files through
 * Android's Storage Access Framework (ACTION_CREATE_DOCUMENT / ACTION_OPEN_DOCUMENT).
 */
class ExportBridge(private val activity: ComponentActivity) {

  private data class PendingExport(
    val requestId: String,
    val filename: String,
    val content: String
  )

  private val exportLock = Any()
  private var pendingExport: PendingExport? = null

  private val importLock = Any()
  private var pendingImportRequestId: String? = null
  private val importedContents = HashMap<String, String>()

  private var webViewRef: WebView? = null

  // Launchers must be registered unconditionally during Activity construction before STARTED.
  private val createDocumentLauncher: ActivityResultLauncher<Intent> =
    activity.registerForActivityResult(
      ActivityResultContracts.StartActivityForResult()
    ) { result ->
      handleCreateDocumentResult(result.resultCode, result.data)
    }

  private val openDocumentLauncher: ActivityResultLauncher<Intent> =
    activity.registerForActivityResult(
      ActivityResultContracts.StartActivityForResult()
    ) { result ->
      handleOpenDocumentResult(result.resultCode, result.data)
    }

  fun attachWebView(webView: WebView) {
    webViewRef = webView
  }

  fun detachWebView() {
    webViewRef = null
    synchronized(exportLock) {
      pendingExport = null
    }
    synchronized(importLock) {
      pendingImportRequestId = null
      importedContents.clear()
    }
  }

  /**
   * Launch Android's native "Save as" picker for a UTF-8 text export payload.
   */
  @JavascriptInterface
  fun saveTextFile(
    requestId: String,
    filename: String,
    mimeType: String,
    content: String
  ) {
    val safeFilename = filename.trim().ifEmpty { "timber-backup.json" }
    val safeMimeType = mimeType.trim().ifEmpty { "application/octet-stream" }

    val accepted = synchronized(exportLock) {
      if (pendingExport != null) {
        false
      } else {
        pendingExport = PendingExport(requestId, safeFilename, content)
        true
      }
    }

    if (!accepted) {
      dispatchEvent(
        eventName = EXPORT_EVENT_NAME,
        requestId = requestId,
        status = "error",
        message = "Another export is already in progress."
      )
      return
    }

    activity.runOnUiThread {
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = safeMimeType
        putExtra(Intent.EXTRA_TITLE, safeFilename)
      }

      try {
        createDocumentLauncher.launch(intent)
      } catch (_: ActivityNotFoundException) {
        clearPendingExport(requestId)
        dispatchEvent(
          eventName = EXPORT_EVENT_NAME,
          requestId = requestId,
          status = "error",
          message = "No file manager is available to save files on this device."
        )
      } catch (error: Exception) {
        clearPendingExport(requestId)
        dispatchEvent(
          eventName = EXPORT_EVENT_NAME,
          requestId = requestId,
          status = "error",
          message = error.message ?: "Failed to open file save dialog."
        )
      }
    }
  }

  /**
   * Launch Android's native document picker and read the selected UTF-8 backup file.
   */
  @JavascriptInterface
  fun openTextFile(requestId: String) {
    val accepted = synchronized(importLock) {
      if (pendingImportRequestId != null) {
        false
      } else {
        pendingImportRequestId = requestId
        true
      }
    }

    if (!accepted) {
      dispatchEvent(
        eventName = IMPORT_EVENT_NAME,
        requestId = requestId,
        status = "error",
        message = "Another file picker is already open."
      )
      return
    }

    activity.runOnUiThread {
      // Use "*/*" because some Android OEM file managers index .json as application/octet-stream.
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "*/*"
      }

      try {
        openDocumentLauncher.launch(intent)
      } catch (_: ActivityNotFoundException) {
        clearPendingImport(requestId)
        dispatchEvent(
          eventName = IMPORT_EVENT_NAME,
          requestId = requestId,
          status = "error",
          message = "No file manager is available to open files on this device."
        )
      } catch (error: Exception) {
        clearPendingImport(requestId)
        dispatchEvent(
          eventName = IMPORT_EVENT_NAME,
          requestId = requestId,
          status = "error",
          message = error.message ?: "Failed to open file picker."
        )
      }
    }
  }

  /**
   * Retrieve and clear the UTF-8 file content staged for a completed openTextFile request.
   */
  @JavascriptInterface
  fun consumeImportedContent(requestId: String): String? {
    return synchronized(importLock) {
      importedContents.remove(requestId)
    }
  }

  private fun handleCreateDocumentResult(resultCode: Int, data: Intent?) {
    val pending = synchronized(exportLock) {
      val current = pendingExport
      pendingExport = null
      current
    } ?: return

    val targetUri = data?.data
    if (resultCode != Activity.RESULT_OK || targetUri == null) {
      dispatchEvent(
        eventName = EXPORT_EVENT_NAME,
        requestId = pending.requestId,
        status = "cancelled"
      )
      return
    }

    Thread {
      try {
        writeUtf8WithTruncate(targetUri, pending.content.toByteArray(Charsets.UTF_8))

        val resolvedName = queryDisplayName(targetUri) ?: pending.filename
        dispatchEvent(
          eventName = EXPORT_EVENT_NAME,
          requestId = pending.requestId,
          status = "saved",
          displayName = resolvedName
        )
      } catch (error: Exception) {
        dispatchEvent(
          eventName = EXPORT_EVENT_NAME,
          requestId = pending.requestId,
          status = "error",
          message = error.message ?: "Failed to write backup file."
        )
      }
    }.start()
  }

  private fun handleOpenDocumentResult(resultCode: Int, data: Intent?) {
    val requestId = synchronized(importLock) {
      val current = pendingImportRequestId
      pendingImportRequestId = null
      current
    } ?: return

    val targetUri = data?.data
    if (resultCode != Activity.RESULT_OK || targetUri == null) {
      dispatchEvent(
        eventName = IMPORT_EVENT_NAME,
        requestId = requestId,
        status = "cancelled"
      )
      return
    }

    Thread {
      try {
        val stream = activity.contentResolver.openInputStream(targetUri)
          ?: throw IllegalStateException("Could not open the selected file for reading.")

        val content = stream.bufferedReader(Charsets.UTF_8).use { reader ->
          reader.readText().removePrefix("\uFEFF")
        }

        val resolvedName = queryDisplayName(targetUri) ?: "timber-backup.json"
        synchronized(importLock) {
          importedContents[requestId] = content
        }

        dispatchEvent(
          eventName = IMPORT_EVENT_NAME,
          requestId = requestId,
          status = "loaded",
          displayName = resolvedName
        )
      } catch (error: Exception) {
        dispatchEvent(
          eventName = IMPORT_EVENT_NAME,
          requestId = requestId,
          status = "error",
          message = error.message ?: "Failed to read the selected backup file."
        )
      }
    }.start()
  }

  private fun writeUtf8WithTruncate(uri: Uri, bytes: ByteArray) {
    val resolver = activity.contentResolver
    try {
      resolver.openOutputStream(uri, "wt")?.use { output ->
        output.write(bytes)
        output.flush()
        return
      }
    } catch (_: Exception) {
      // Some Android document providers reject "wt"; fall back to explicit truncation.
    }

    val pfd = try {
      resolver.openFileDescriptor(uri, "w")
    } catch (_: Exception) {
      null
    }

    if (pfd != null) {
      pfd.use { descriptor ->
        FileOutputStream(descriptor.fileDescriptor).use { fos ->
          try {
            fos.channel.truncate(0)
          } catch (_: Exception) {
            // Non-seekable stream (pipe/cloud provider); write directly.
          }
          fos.write(bytes)
          fos.flush()
        }
      }
      return
    }

    val fallback = resolver.openOutputStream(uri)
      ?: throw IllegalStateException("Could not open destination file for writing.")
    fallback.use { output ->
      output.write(bytes)
      output.flush()
    }
  }

  private fun queryDisplayName(uri: Uri): String? {
    return try {
      activity.contentResolver.query(
        uri,
        arrayOf(OpenableColumns.DISPLAY_NAME),
        null,
        null,
        null
      )?.use { cursor ->
        if (cursor.moveToFirst()) {
          val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (index >= 0) cursor.getString(index)?.trim()?.takeIf { it.isNotEmpty() } else null
        } else {
          null
        }
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun clearPendingExport(requestId: String) {
    synchronized(exportLock) {
      if (pendingExport?.requestId == requestId) {
        pendingExport = null
      }
    }
  }

  private fun clearPendingImport(requestId: String) {
    synchronized(importLock) {
      if (pendingImportRequestId == requestId) {
        pendingImportRequestId = null
      }
    }
  }

  private fun dispatchEvent(
    eventName: String,
    requestId: String,
    status: String,
    displayName: String? = null,
    message: String? = null
  ) {
    val wv = webViewRef ?: return
    val payload = JSONObject().apply {
      put("requestId", requestId)
      put("status", status)
      if (!displayName.isNullOrBlank()) put("displayName", displayName)
      if (!message.isNullOrBlank()) put("message", message)
    }
    val quotedPayload = JSONObject.quote(payload.toString())

    wv.post {
      wv.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('$eventName', { detail: JSON.parse($quotedPayload) }));",
        null
      )
    }
  }

  companion object {
    private const val EXPORT_EVENT_NAME = "timber:export-result"
    private const val IMPORT_EVENT_NAME = "timber:import-result"
  }
}
