package com.myjpg.app

import android.content.Context
import android.net.Uri
import android.util.Log
import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale

/**
 * Manages safe, SHA-256 verified OTA web-asset bundles under app-private storage.
 * Serves files on the SAME https://appassets.androidplatform.net origin so Firebase Auth,
 * IndexedDB, localStorage, cookies, cart, and native WebViewCompat bridges stay intact.
 *
 * Strictly forbids downloading or executing native Android binaries (APK/DEX/SO).
 */
class WebUpdateManager(private val context: Context) {
    private val baseDir = File(context.filesDir, "web_updates")
    private val releasesDir = File(baseDir, "releases")
    private val prefs = context.getSharedPreferences("myjpg_web_updates", Context.MODE_PRIVATE)

    companion object {
        private const val TAG = "MYJPG_WebUpdate"
        private const val APPROVED_ORIGIN = "https://jalpaiguri-9xup.vercel.app"
        private const val KEY_ACTIVE_ID = "active_release_id"
        private const val KEY_ACTIVE_SEQ = "active_release_seq"
        private const val KEY_ACTIVE_VER = "active_release_ver"
        private const val KEY_PREV_ID = "prev_release_id"
        private const val KEY_PREV_SEQ = "prev_release_seq"
        private const val KEY_PREV_VER = "prev_release_ver"
        private const val KEY_PENDING_CONFIRM = "pending_confirm_id"
        private const val KEY_ROLLED_BACK_FROM = "rolled_back_from"
    }

    init {
        releasesDir.mkdirs()
    }

    fun getInfo(): JSONObject = JSONObject().apply {
        put("isAndroidNative", true)
        put("versionName", BuildConfig.VERSION_NAME)
        put("versionCode", BuildConfig.VERSION_CODE)
        put("activeWebSequence", prefs.getInt(KEY_ACTIVE_SEQ, 0))
        put("activeWebVersion", prefs.getString(KEY_ACTIVE_VER, BuildConfig.VERSION_NAME) ?: BuildConfig.VERSION_NAME)
        val activeId = prefs.getString(KEY_ACTIVE_ID, null)
        put("activeReleaseId", activeId ?: JSONObject.NULL)
        val rolledBack = prefs.getString(KEY_ROLLED_BACK_FROM, null)
        put("rolledBackFrom", rolledBack ?: JSONObject.NULL)
        put("supportsOtaWebUpdate", true)
    }

    /** If a newly activated bundle is pending confirmation and crashes before markReady, roll back automatically. */
    fun checkPendingHealthRollback(): Boolean {
        val pendingId = prefs.getString(KEY_PENDING_CONFIRM, null) ?: return false
        Log.w(TAG, "Previous OTA release $pendingId did not confirm healthy boot; rolling back.")
        rollback(pendingId)
        return true
    }

    fun markReady(releaseSequence: Int) {
        val activeId = prefs.getString(KEY_ACTIVE_ID, null)
        if (activeId != null && releaseSequence >= prefs.getInt(KEY_ACTIVE_SEQ, 0)) {
            prefs.edit()
                .remove(KEY_PENDING_CONFIRM)
                .remove(KEY_ROLLED_BACK_FROM)
                .apply()
            cleanupOldReleases(keepActive = activeId, keepPrev = prefs.getString(KEY_PREV_ID, null))
        }
    }

    fun rollback(failedId: String? = null) {
        val prevId = prefs.getString(KEY_PREV_ID, null)
        val editor = prefs.edit().remove(KEY_PENDING_CONFIRM)
        if (failedId != null) editor.putString(KEY_ROLLED_BACK_FROM, failedId)
        if (prevId != null && File(releasesDir, prevId).isDirectory) {
            editor.putString(KEY_ACTIVE_ID, prevId)
            editor.putInt(KEY_ACTIVE_SEQ, prefs.getInt(KEY_PREV_SEQ, 0))
            editor.putString(KEY_ACTIVE_VER, prefs.getString(KEY_PREV_VER, BuildConfig.VERSION_NAME))
        } else {
            // Fall back to APK-bundled assets/www/
            editor.remove(KEY_ACTIVE_ID).putInt(KEY_ACTIVE_SEQ, 0)
        }
        editor.remove(KEY_PREV_ID).remove(KEY_PREV_SEQ).remove(KEY_PREV_VER).apply()
    }

    /** Attempts to serve a requested asset from the active OTA bundle before falling back to APK assets. */
    fun serveAsset(rawPath: String): WebResourceResponse? {
        val activeId = prefs.getString(KEY_ACTIVE_ID, null) ?: return null
        val safeRel = rawPath.removePrefix("/").removePrefix("assets/").removePrefix("www/")
        if (safeRel.isBlank() || safeRel.contains("..") || safeRel.startsWith("api/")) return null

        val activeRoot = File(releasesDir, activeId).canonicalFile
        val candidate = File(activeRoot, safeRel).canonicalFile
        if (!candidate.path.startsWith(activeRoot.path + File.separator) || !candidate.isFile) {
            return null
        }

        val mime = guessMime(safeRel)
        return WebResourceResponse(mime, "UTF-8", FileInputStream(candidate))
    }

    /** Downloads & verifies a published web release manifest + all changed files over trusted HTTPS. */
    fun downloadAndActivate(manifestJson: JSONObject): JSONObject {
        val origin = manifestJson.optString("approvedOrigin", "").trimEnd('/')
        val manifestUrl = manifestJson.optString("assetsManifestUrl", "")
        val minNative = manifestJson.optInt("minimumNativeVersionCode", 0)
        val releaseId = manifestJson.optString("releaseId", "")
        val releaseSeq = manifestJson.optInt("releaseSequence", 0)
        val webVersion = manifestJson.optString("webVersion", BuildConfig.VERSION_NAME)

        require(origin == APPROVED_ORIGIN) { "Untrusted update origin." }
        require(manifestUrl.startsWith("$APPROVED_ORIGIN/")) { "Untrusted manifest URL." }
        require(releaseId.matches(Regex("^[A-Za-z0-9._-]{4,80}$"))) { "Invalid release ID." }
        require(minNative <= BuildConfig.VERSION_CODE) { "Requires a newer Android APK ($minNative)." }
        require(releaseSeq > prefs.getInt(KEY_ACTIVE_SEQ, 0)) { "Already running this or a newer web release." }

        val assetManifest = JSONObject(fetchBytes(manifestUrl).toString(Charsets.UTF_8))
        val files = assetManifest.getJSONArray("files")
        require(files.length() > 0) { "Asset manifest is empty." }

        val tempDir = File(releasesDir, "${releaseId}.tmp")
        if (tempDir.exists()) tempDir.deleteRecursively()
        tempDir.mkdirs()

        try {
            val prevActiveId = prefs.getString(KEY_ACTIVE_ID, null)
            val prevRoot = prevActiveId?.let { File(releasesDir, it) }

            for (i in 0 until files.length()) {
                val item = files.getJSONObject(i)
                val relPath = item.getString("path").removePrefix("/")
                val expectedSha = item.getString("sha256").lowercase(Locale.US)
                require(!relPath.contains("..") && !relPath.endsWith(".apk") && !relPath.endsWith(".dex") && !relPath.endsWith(".so")) {
                    "Disallowed asset path in manifest."
                }
                val dest = File(tempDir, relPath)
                dest.parentFile?.mkdirs()

                // Reuse unchanged content-addressed file from active OTA bundle if SHA-256 matches
                val reusable = prevRoot?.let { File(it, relPath) }
                if (reusable != null && reusable.isFile && sha256Hex(reusable.readBytes()) == expectedSha) {
                    reusable.copyTo(dest, overwrite = true)
                    continue
                }

                val bytes = fetchBytes("$APPROVED_ORIGIN/$relPath")
                val actualSha = sha256Hex(bytes)
                require(actualSha == expectedSha) { "Integrity check failed for $relPath" }
                dest.writeBytes(bytes)
            }

            require(File(tempDir, "index.html").isFile) { "Downloaded release is missing index.html" }

            val finalDir = File(releasesDir, releaseId)
            if (finalDir.exists()) finalDir.deleteRecursively()
            check(tempDir.renameTo(finalDir)) { "Could not activate downloaded release." }

            val editor = prefs.edit()
            if (prevActiveId != null) {
                editor.putString(KEY_PREV_ID, prevActiveId)
                editor.putInt(KEY_PREV_SEQ, prefs.getInt(KEY_ACTIVE_SEQ, 0))
                editor.putString(KEY_PREV_VER, prefs.getString(KEY_ACTIVE_VER, BuildConfig.VERSION_NAME))
            }
            editor
                .putString(KEY_ACTIVE_ID, releaseId)
                .putInt(KEY_ACTIVE_SEQ, releaseSeq)
                .putString(KEY_ACTIVE_VER, webVersion)
                .putString(KEY_PENDING_CONFIRM, releaseId)
                .remove(KEY_ROLLED_BACK_FROM)
                .apply()

            return JSONObject().apply {
                put("activated", true)
                put("releaseId", releaseId)
                put("releaseSequence", releaseSeq)
                put("webVersion", webVersion)
            }
        } catch (err: Exception) {
            tempDir.deleteRecursively()
            throw err
        }
    }

    private fun cleanupOldReleases(keepActive: String, keepPrev: String?) {
        releasesDir.listFiles()?.forEach { f ->
            if (f.name != keepActive && f.name != keepPrev) {
                f.deleteRecursively()
            }
        }
    }

    private fun fetchBytes(urlString: String): ByteArray {
        val uri = Uri.parse(urlString)
        require(uri.scheme == "https" && "https://${uri.host}" == APPROVED_ORIGIN) { "Blocked non-approved update URL." }
        val conn = (URL(urlString).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 30_000
            requestMethod = "GET"
            useCaches = false
        }
        return conn.inputStream.use { it.readBytes() }.also {
            if (conn.responseCode !in 200..299) throw IllegalStateException("HTTP ${conn.responseCode} for $urlString")
            conn.disconnect()
        }
    }

    private fun sha256Hex(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    private fun guessMime(path: String): String = when {
        path.endsWith(".html") -> "text/html"
        path.endsWith(".js") || path.endsWith(".mjs") -> "application/javascript"
        path.endsWith(".css") -> "text/css"
        path.endsWith(".json") -> "application/json"
        path.endsWith(".svg") -> "image/svg+xml"
        path.endsWith(".png") -> "image/png"
        path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
        path.endsWith(".webp") -> "image/webp"
        path.endsWith(".woff2") -> "font/woff2"
        else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(path.substringAfterLast('.', "")) ?: "application/octet-stream"
    }
}
