package com.timber.mobile

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * WebView JavaScript bridge for selecting, downscaling, and JPEG-compressing a local
 * background image through Android's Storage Access Framework (ACTION_OPEN_DOCUMENT).
 */
class ImagePickerBridge(private val activity: ComponentActivity) {

  private val pickLock = Any()
  private var pendingRequestId: String? = null
  private val pickedImages = HashMap<String, String>()

  private var webViewRef: WebView? = null

  // Launcher must be registered unconditionally during Activity construction before STARTED.
  private val pickImageLauncher: ActivityResultLauncher<Intent> =
    activity.registerForActivityResult(
      ActivityResultContracts.StartActivityForResult()
    ) { result ->
      handlePickImageResult(result.resultCode, result.data)
    }

  fun attachWebView(webView: WebView) {
    webViewRef = webView
  }

  fun detachWebView() {
    webViewRef = null
    synchronized(pickLock) {
      pendingRequestId = null
      pickedImages.clear()
    }
  }

  /**
   * Launch Android's native image picker for choosing a custom background image.
   */
  @JavascriptInterface
  fun pickBackgroundImage(requestId: String) {
    val accepted = synchronized(pickLock) {
      if (pendingRequestId != null) {
        false
      } else {
        pendingRequestId = requestId
        true
      }
    }

    if (!accepted) {
      dispatchEvent(
        requestId = requestId,
        status = "error",
        message = "Another image picker is already open."
      )
      return
    }

    activity.runOnUiThread {
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "image/*"
      }

      try {
        pickImageLauncher.launch(intent)
      } catch (_: ActivityNotFoundException) {
        clearPendingRequest(requestId)
        dispatchEvent(
          requestId = requestId,
          status = "error",
          message = "No gallery or file picker is available on this device."
        )
      } catch (error: Exception) {
        clearPendingRequest(requestId)
        dispatchEvent(
          requestId = requestId,
          status = "error",
          message = error.message ?: "Failed to open image picker."
        )
      }
    }
  }

  /**
   * Retrieve and clear the base64 JPEG data URL staged for a completed pickBackgroundImage request.
   */
  @JavascriptInterface
  fun consumePickedImage(requestId: String): String? {
    return synchronized(pickLock) {
      pickedImages.remove(requestId)
    }
  }

  private fun handlePickImageResult(resultCode: Int, data: Intent?) {
    val requestId = synchronized(pickLock) {
      val current = pendingRequestId
      pendingRequestId = null
      current
    } ?: return

    val targetUri = data?.data
    if (resultCode != Activity.RESULT_OK || targetUri == null) {
      dispatchEvent(requestId = requestId, status = "cancelled")
      return
    }

    Thread {
      try {
        val dataUrl = decodeAndCompressToDataUrl(targetUri)
        val displayName = queryDisplayName(targetUri) ?: "background.jpg"

        synchronized(pickLock) {
          pickedImages[requestId] = dataUrl
        }

        dispatchEvent(
          requestId = requestId,
          status = "loaded",
          displayName = displayName
        )
      } catch (error: Exception) {
        dispatchEvent(
          requestId = requestId,
          status = "error",
          message = error.message ?: "Could not process the selected image."
        )
      }
    }.start()
  }

  private fun decodeAndCompressToDataUrl(uri: Uri): String {
    val resolver = activity.contentResolver

    // Pass 1: read dimensions only so very large phone photos are subsampled safely.
    val boundsOptions = BitmapFactory.Options().apply {
      inJustDecodeBounds = true
    }
    // Check stream nullability before .use{} because decodeStream always returns null when inJustDecodeBounds is true.
    val boundsStream = resolver.openInputStream(uri)
      ?: throw IllegalStateException("Could not open the selected image.")
    boundsStream.use { stream ->
      BitmapFactory.decodeStream(stream, null, boundsOptions)
    }

    if (boundsOptions.outWidth <= 0 || boundsOptions.outHeight <= 0) {
      throw IllegalStateException("The selected file is not a supported image.")
    }

    val decodeOptions = BitmapFactory.Options().apply {
      inSampleSize = calculateInSampleSize(
        boundsOptions.outWidth,
        boundsOptions.outHeight,
        MAX_DIMENSION_PX
      )
    }

    val decoded = resolver.openInputStream(uri)?.use { stream ->
      BitmapFactory.decodeStream(stream, null, decodeOptions)
    } ?: throw IllegalStateException("Failed to decode the selected image.")

    val oriented = applyExifOrientation(uri, decoded)
    if (oriented !== decoded) {
      decoded.recycle()
    }

    val scaled = scaleDownIfNeeded(oriented, MAX_DIMENSION_PX)
    if (scaled !== oriented) {
      oriented.recycle()
    }

    try {
      for (quality in JPEG_QUALITY_STEPS) {
        val output = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, quality, output)
        val base64 = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
        val dataUrl = "data:image/jpeg;base64,$base64"
        if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
          return dataUrl
        }
      }
      throw IllegalStateException(
        "Image is still too large after compression. Try a simpler or smaller image."
      )
    } finally {
      scaled.recycle()
    }
  }

  private fun calculateInSampleSize(
    rawWidth: Int,
    rawHeight: Int,
    maxDimension: Int
  ): Int {
    var sampleSize = 1
    var longest = max(rawWidth, rawHeight)
    while (longest / 2 >= maxDimension) {
      sampleSize *= 2
      longest /= 2
    }
    return sampleSize
  }

  private fun applyExifOrientation(uri: Uri, bitmap: Bitmap): Bitmap {
    val orientation = try {
      activity.contentResolver.openInputStream(uri)?.use { stream ->
        ExifInterface(stream).getAttributeInt(
          ExifInterface.TAG_ORIENTATION,
          ExifInterface.ORIENTATION_NORMAL
        )
      } ?: ExifInterface.ORIENTATION_NORMAL
    } catch (_: Throwable) {
      ExifInterface.ORIENTATION_NORMAL
    }

    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
      else -> return bitmap
    }

    return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
  }

  private fun scaleDownIfNeeded(bitmap: Bitmap, maxDimension: Int): Bitmap {
    val longest = max(bitmap.width, bitmap.height)
    if (longest <= maxDimension) return bitmap

    val scale = maxDimension.toFloat() / longest.toFloat()
    val targetWidth = max(1, (bitmap.width * scale).roundToInt())
    val targetHeight = max(1, (bitmap.height * scale).roundToInt())
    return Bitmap.createScaledBitmap(bitmap, targetWidth, targetHeight, true)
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

  private fun clearPendingRequest(requestId: String) {
    synchronized(pickLock) {
      if (pendingRequestId == requestId) {
        pendingRequestId = null
      }
    }
  }

  private fun dispatchEvent(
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
        "window.dispatchEvent(new CustomEvent('$IMAGE_PICK_EVENT_NAME', { detail: JSON.parse($quotedPayload) }));",
        null
      )
    }
  }

  companion object {
    private const val IMAGE_PICK_EVENT_NAME = "timber:image-pick-result"
    private const val MAX_DIMENSION_PX = 1600
    private const val MAX_DATA_URL_LENGTH = 1_900_000
    private val JPEG_QUALITY_STEPS = intArrayOf(82, 68, 55)
  }
}
