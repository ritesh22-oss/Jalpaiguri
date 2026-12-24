package com.myjpg.app.notifications

import android.app.job.JobParameters
import android.app.job.JobService
import com.myjpg.app.BuildConfig
import kotlinx.coroutines.*
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

class TokenRotationJob : JobService() {
    private var work: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        val prefs = getSharedPreferences(MYJPGMessagingService.PREFS_NAME, MODE_PRIVATE)
        val uid = prefs.getString("uid", null)?.takeIf { it.isNotBlank() } ?: return false
        val key = prefs.getString("installationKey", null) ?: return false
        val token = MYJPGMessagingService.getSavedToken(this) ?: return false
        work = CoroutineScope(Dispatchers.Main).launch {
            val retry = withContext(Dispatchers.IO) {
                runCatching {
                    val url = URL(BuildConfig.ROUTES_PROXY_BASE_URL + "/api/discover/devices/rotate")
                    val connection = url.openConnection() as HttpsURLConnection
                    try {
                        connection.instanceFollowRedirects = false
                        connection.connectTimeout = 8000
                        connection.readTimeout = 8000
                        connection.requestMethod = "POST"
                        connection.doOutput = true
                        connection.setRequestProperty("Authorization", "Installation " + key)
                        connection.setRequestProperty("Content-Type", "application/json")
                        connection.outputStream.use { it.write(JSONObject().put("uid", uid).put("token", token).toString().toByteArray()) }
                        val status = connection.responseCode
                        status == 429 || status >= 500
                    } finally { connection.disconnect() }
                }.getOrDefault(true)
            }
            jobFinished(params, retry)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        work?.cancel()
        return true
    }
}
