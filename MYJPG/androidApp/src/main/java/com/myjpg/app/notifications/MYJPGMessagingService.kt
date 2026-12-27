package com.myjpg.app.notifications

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.myjpg.app.MainActivity
import com.myjpg.app.R
import org.json.JSONObject

class MYJPGMessagingService : FirebaseMessagingService() {

    companion object {
        const val PREFS_NAME = "myjpg_push_prefs"
        const val KEY_FCM_TOKEN = "fcm_token"
        const val EXTRA_DEEP_LINK = "extra_myjpg_deep_link"
        const val EXTRA_CATEGORY = "extra_myjpg_category"
        const val EXTRA_ENTITY_ID = "extra_myjpg_entity_id"
        const val EXTRA_NOTIFICATION_ID = "extra_myjpg_notification_id"
        const val EXTRA_TYPE = "extra_myjpg_type"

        @Volatile
        var tokenListener: ((String) -> Unit)? = null

        @Volatile var receiptListener: ((JSONObject) -> Unit)? = null

        fun getSavedToken(context: Context): String? =
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_FCM_TOKEN, null)

        fun saveToken(context: Context, token: String) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_FCM_TOKEN, token)
                .apply()
        }

        fun clearToken(context: Context) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .remove(KEY_FCM_TOKEN)
                .apply()
        }
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        saveToken(applicationContext, token)
        tokenListener?.invoke(token)
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getString("uid", "").isNullOrBlank() && prefs.contains("installationKey")) {
            val scheduler = getSystemService(android.app.job.JobScheduler::class.java)
            scheduler.schedule(android.app.job.JobInfo.Builder(4103,
                android.content.ComponentName(this, TokenRotationJob::class.java))
                .setRequiredNetworkType(android.app.job.JobInfo.NETWORK_TYPE_ANY).build())
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        NotificationChannels.createAll(applicationContext)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val data = message.data
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val recipient = data["recipientUid"] ?: return
        if (recipient != prefs.getString("uid", null)) return
        if ((data["expiresAt"]?.toLongOrNull() ?: Long.MAX_VALUE) <= System.currentTimeMillis()) return
        val channelId = NotificationChannels.deliveryChannel(this, data["channelId"], data["type"])
        val title = message.notification?.title ?: data["title"] ?: "MYJPG"
        val body = message.notification?.body ?: data["body"] ?: ""
        if (title.isBlank() && body.isBlank()) return

        val notificationIdStr = data["notificationId"] ?: message.messageId ?: System.currentTimeMillis().toString()
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_DEEP_LINK, data["deepLink"] ?: "/home")
            putExtra(EXTRA_CATEGORY, data["category"] ?: "")
            putExtra(EXTRA_ENTITY_ID, data["entityId"] ?: "")
            putExtra(EXTRA_NOTIFICATION_ID, notificationIdStr)
            putExtra(EXTRA_TYPE, data["type"] ?: "")
            putExtra("recipientUid", data["recipientUid"])
        }

        if (Build.VERSION.SDK_INT >= 29) intent.identifier = notificationIdStr
        val requestCode = notificationIdStr.hashCode()
        val pendingIntent = PendingIntent.getActivity(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val isEmergency = data["urgent"]?.toBoolean() ?: (channelId == NotificationChannels.EMERGENCY_SAFETY ||
            channelId == NotificationChannels.DISASTER_ALERTS ||
            channelId in setOf(NotificationChannels.BLOOD_REQUESTS, NotificationChannels.BLOOD, NotificationChannels.WEATHER_UPDATES, NotificationChannels.EMERGENCY))

        val actionLabel = when (channelId) {
            NotificationChannels.EMERGENCY, NotificationChannels.WEATHER_UPDATES -> "View alert"
            NotificationChannels.COMMUNITY -> "View discussion"
            NotificationChannels.HEALTH -> "View camp"
            NotificationChannels.JOBS -> "View job"
            NotificationChannels.RECOMMENDATIONS -> "Explore nearby"
            else -> "View update"
        }
        val groupKey = "myjpg-group-$channelId"
        val builder = NotificationCompat.Builder(this, channelId)
            .setGroup(groupKey)
            .setSmallIcon(R.drawable.ic_stat_myjpg)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setOnlyAlertOnce(true)
            .setColor(0xff176ada.toInt())
            .setWhen(message.sentTime.takeIf { it > 0 } ?: System.currentTimeMillis())
            .addAction(R.drawable.ic_stat_myjpg, actionLabel, pendingIntent)
            .setPriority(if (isEmergency) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)

        runCatching {
            val manager = NotificationManagerCompat.from(this)
            if (!manager.areNotificationsEnabled()) return
            if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(channelId)?.importance == 0) return
            val recent = prefs.getStringSet("recent", emptySet()).orEmpty()
            val key = data["recipientUid"].orEmpty() + "/" + notificationIdStr
            if (key in recent) return
            manager.notify(notificationIdStr, 0, builder.build())
            prefs.edit().putStringSet("recent", (recent.toList().takeLast(99) + key).toSet())
                .putLong("lastReceipt", System.currentTimeMillis()).apply()
            val count = manager.activeNotifications.count { it.notification.group == groupKey && it.tag != groupKey }
            if (count > 1) {
                val inboxIntent = Intent(this, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    putExtra(EXTRA_DEEP_LINK, "/notifications")
                    putExtra("recipientUid", recipient)
                }
                val inbox = PendingIntent.getActivity(this, groupKey.hashCode(), inboxIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                manager.notify(groupKey, 0, NotificationCompat.Builder(this, channelId)
                    .setSmallIcon(R.drawable.ic_stat_myjpg)
                    .setContentTitle("MYJPG")
                    .setContentText("$count updates")
                    .setGroup(groupKey)
                    .setGroupSummary(true)
                    .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
                    .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                    .setAutoCancel(true)
                    .setContentIntent(inbox)
                    .build())
            }
            receiptListener?.invoke(JSONObject(data as Map<*, *>).put("title", title).put("body", body))
            if (data["category"] == "news" && data["urgent"] != "true") {
                val picture = data["imageUrl"]?.let { verifiedNewsPhoto(it) }
                if (picture != null && prefs.getString("uid", null) == data["recipientUid"] &&
                    manager.activeNotifications.any { it.tag == notificationIdStr }) {
                    builder.setStyle(NotificationCompat.BigPictureStyle().bigPicture(picture).setSummaryText(body))
                    manager.notify(notificationIdStr, 0, builder.build())
                }
            }

        }
    }

    private fun verifiedNewsPhoto(raw: String): android.graphics.Bitmap? = runCatching {
        val url = java.net.URL(raw)
        val hosts = setOf("uttarbangasambad.com", "www.uttarbangasambad.com", "www.sangbadpratidin.in", "sangbadpratidin.in")
        if (url.protocol != "https" || url.host !in hosts || url.userInfo != null || url.port !in setOf(-1, 443)) return null
        val connection = url.openConnection() as javax.net.ssl.HttpsURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 900
            connection.readTimeout = 900
            val deadline = android.os.SystemClock.elapsedRealtime() + 2200
            if (connection.responseCode != 200 || connection.contentType?.startsWith("image/") != true) return null
            val output = java.io.ByteArrayOutputStream()
            connection.inputStream.use { input ->
                val buffer = ByteArray(8192)
                while (true) {
                    if (android.os.SystemClock.elapsedRealtime() > deadline) return null
                    val count = input.read(buffer)
                    if (count < 0) break
                    if (output.size() + count > 524288) return null
                    output.write(buffer, 0, count)
                }
            }
            val bytes = output.toByteArray()
            val options = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
            if (options.outWidth !in 1..8192 || options.outHeight !in 1..8192) return null
            options.inJustDecodeBounds = false
            while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize.coerceAtLeast(1) > 1024) {
                options.inSampleSize = options.inSampleSize.coerceAtLeast(1) * 2
            }
            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
        } finally { connection.disconnect() }
    }.getOrNull()

}

fun buildDeepLinkJson(intent: Intent?): JSONObject? {
    if (intent == null) return null
    val deepLink = intent.getStringExtra(MYJPGMessagingService.EXTRA_DEEP_LINK)
        ?.takeIf { it.isNotBlank() }
        ?: intent.getStringExtra("deepLink")?.takeIf { it.isNotBlank() }
        ?: return null
    val category = intent.getStringExtra(MYJPGMessagingService.EXTRA_CATEGORY)
        ?.takeIf { it.isNotBlank() }
        ?: intent.getStringExtra("category").orEmpty()
    val entityId = intent.getStringExtra(MYJPGMessagingService.EXTRA_ENTITY_ID)
        ?.takeIf { it.isNotBlank() }
        ?: intent.getStringExtra("entityId").orEmpty()
    val notificationId = intent.getStringExtra(MYJPGMessagingService.EXTRA_NOTIFICATION_ID)
        ?.takeIf { it.isNotBlank() }
        ?: intent.getStringExtra("notificationId").orEmpty()
    val type = intent.getStringExtra(MYJPGMessagingService.EXTRA_TYPE)
        ?.takeIf { it.isNotBlank() }
        ?: intent.getStringExtra("type").orEmpty()
    return JSONObject()
        .put("deepLink", deepLink)
        .put("recipientUid", intent.getStringExtra("recipientUid"))
        .put("category", category)
        .put("entityId", entityId)
        .put("notificationId", notificationId)
        .put("type", type)
}

