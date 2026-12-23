package com.myjpg.app.notifications

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

object NotificationChannels {
    const val EMERGENCY_SAFETY = "myjpg_emergency_safety"
    const val DISASTER_ALERTS = "myjpg_disaster_alerts"
    const val BLOOD_REQUESTS = "myjpg_blood_requests"
    const val BLOOD_CAMPS = "myjpg_blood_camps"
    const val CITY_PULSE = "myjpg_city_pulse"
    const val GOVERNMENT_SCHEMES = "myjpg_government_schemes"
    const val KRISHI_ALERTS = "myjpg_krishi_alerts"
    const val SERVICE_REQUESTS = "myjpg_service_requests"
    const val RECOMMENDATIONS = "myjpg_recommendations"
    const val ACCOUNT_TRANSACTIONAL = "myjpg_account_transactional"

    fun createAll(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return

        val channels = listOf(
            NotificationChannel(
                EMERGENCY_SAFETY,
                "Emergency and Safety",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Urgent safety alerts and emergency citizen advisories."
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            },
            NotificationChannel(
                DISASTER_ALERTS,
                "Weather and Disaster Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Official flood, river level, severe weather, and disaster warnings."
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            },
            NotificationChannel(
                BLOOD_REQUESTS,
                "Blood Requests",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Verified urgent blood donor requests around Jalpaiguri."
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                BLOOD_CAMPS,
                "Blood Donation Camps",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Verified local blood donation camps, reminders, and organizer updates."
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            },
            NotificationChannel(
                CITY_PULSE,
                "City Pulse Updates",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Local civic news, traffic, weather, and public notices."
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            },
            NotificationChannel(
                GOVERNMENT_SCHEMES,
                "Government Scheme Updates",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Verified schemes, scholarships, and public service updates."
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            },
            NotificationChannel(
                KRISHI_ALERTS,
                "Krishi Connect Advisories",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Tea and crop advisories, soil testing camps, and agricultural notices."
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            },
            NotificationChannel(
                SERVICE_REQUESTS,
                "Service Requests",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Updates on worker booking requests and home tutor inquiries."
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                RECOMMENDATIONS,
                "Personalized Recommendations",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Helpful nearby places and MYJPG discoveries (normal priority)."
                setBypassDnd(false)
                enableVibration(false)
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
            NotificationChannel(
                ACCOUNT_TRANSACTIONAL,
                "Account and Transactional Updates",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Account activity, saved listing updates, and confirmations."
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            }
        )

        manager.createNotificationChannels(channels)
    }

    fun resolveChannelId(raw: String?): String = when (raw?.trim()) {
        EMERGENCY_SAFETY,
        DISASTER_ALERTS,
        BLOOD_REQUESTS,
        BLOOD_CAMPS,
        CITY_PULSE,
        GOVERNMENT_SCHEMES,
        KRISHI_ALERTS,
        SERVICE_REQUESTS,
        RECOMMENDATIONS,
        ACCOUNT_TRANSACTIONAL -> raw.trim()
        else -> RECOMMENDATIONS
    }
}
