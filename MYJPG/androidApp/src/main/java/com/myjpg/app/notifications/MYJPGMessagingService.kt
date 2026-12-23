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
        val channelId = NotificationChannels.resolveChannelId(data["channelId"])
        val title = message.notification?.title ?: data["title"] ?: "MYJPG"
        val body = message.notification?.body ?: data["body"] ?: ""
        if (title.isBlank() && body.isBlank()) return

        val notificationIdStr = data["notificationId"] ?: System.currentTimeMillis().toString()
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_DEEP_LINK, data["deepLink"] ?: "/home")
            putExtra(EXTRA_CATEGORY, data["category"] ?: "")
            putExtra(EXTRA_ENTITY_ID, data["entityId"] ?: "")
            putExtra(EXTRA_NOTIFICATION_ID, notificationIdStr)
            putExtra(EXTRA_TYPE, data["type"] ?: "")
        }

        val requestCode = notificationIdStr.hashCode()
        val pendingIntent = PendingIntent.getActivity(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val isEmergency = channelId == NotificationChannels.EMERGENCY_SAFETY ||
            channelId == NotificationChannels.DISASTER_ALERTS ||
            channelId == NotificationChannels.BLOOD_REQUESTS

        val builder = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_splash_icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(if (isEmergency) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(
                if (channelId == NotificationChannels.RECOMMENDATIONS ||
                    channelId == NotificationChannels.BLOOD_REQUESTS ||
                    channelId == NotificationChannels.SERVICE_REQUESTS
                )
                    NotificationCompat.VISIBILITY_PRIVATE
                else
                    NotificationCompat.VISIBILITY_PUBLIC
            )

        if (channelId == NotificationChannels.RECOMMENDATIONS) {
            builder.setSilent(true)
        }

        runCatching {
            NotificationManagerCompat.from(this).notify(requestCode, builder.build())
        }
    }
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
        .put("category", category)
        .put("entityId", entityId)
        .put("notificationId", notificationId)
        .put("type", type)
}

