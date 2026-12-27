package com.myjpg.app.notifications

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

object NotificationChannels {
    const val EMERGENCY_SAFETY = "myjpg_emergency_safety"
    const val DISASTER_ALERTS = "myjpg_disaster_alerts"
    const val WEATHER = "myjpg_weather_advisories"
    const val FLOOD = "myjpg_flood_waterlogging"
    const val QUAKES = "myjpg_earthquake_updates"
    const val BLOOD_REQUESTS = "myjpg_blood_requests"
    const val BLOOD_CAMPS = "myjpg_blood_camps"
    const val CITY_PULSE = "myjpg_city_pulse"
    const val GOVERNMENT_SCHEMES = "myjpg_government_schemes"
    const val KRISHI_ALERTS = "myjpg_krishi_alerts"
    const val SERVICE_REQUESTS = "myjpg_service_requests"
    const val RECOMMENDATIONS = "myjpg_recommendations"
    const val ACCOUNT_TRANSACTIONAL = "myjpg_account_transactional"

    const val EMERGENCY = "myjpg_emergency"
    const val WEATHER_UPDATES = "myjpg_weather"
    const val BLOOD = "myjpg_blood"
    const val COMMUNITY = "myjpg_community"
    const val HEALTH = "myjpg_health"
    const val NEWS = "myjpg_news"
    const val JOBS = "myjpg_jobs"
    const val GENERAL = "myjpg_general"
    const val GOVERNMENT = "myjpg_government"
    const val PERSONAL = "myjpg_personal"
    const val SYSTEM = "myjpg_system"

    fun createAll(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return

        val state = context.getSharedPreferences("myjpg_channel_migration", Context.MODE_PRIVATE)
        if (!state.contains("legacy")) {
            state.edit().putStringSet("legacy", manager.notificationChannels.map { it.id }.toSet()).apply()
        }
        val channels = listOf(
            NotificationChannel(EMERGENCY, "Emergency & Disaster Alerts", NotificationManager.IMPORTANCE_HIGH),
            NotificationChannel(WEATHER_UPDATES, "Weather & Flood Updates", NotificationManager.IMPORTANCE_HIGH),
            NotificationChannel(BLOOD, "Blood Donation & Requests", NotificationManager.IMPORTANCE_HIGH),
            NotificationChannel(COMMUNITY, "JPG Connect", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(HEALTH, "Healthcare & Vaccination Camps", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(NEWS, "Jalpaiguri News", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(JOBS, "Jobs & Applications", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(GENERAL, "General Updates", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(GOVERNMENT, "Government Announcements", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(PERSONAL, "Personal Updates", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(SYSTEM, "System Updates", NotificationManager.IMPORTANCE_DEFAULT),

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
            NotificationChannel(WEATHER, "Weather Advisories", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(FLOOD, "Flood and Waterlogging", NotificationManager.IMPORTANCE_HIGH),
            NotificationChannel(QUAKES, "Earthquake Updates", NotificationManager.IMPORTANCE_DEFAULT),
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
                "Nearby Recommendations",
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

    fun deliveryChannel(context: Context, raw: String?, type: String?): String {
        val current = resolveChannelId(raw)
        val prior = when (current) {
            EMERGENCY -> DISASTER_ALERTS
            WEATHER_UPDATES -> if (type?.contains("FLOOD") == true) FLOOD else WEATHER
            BLOOD -> if (type == "BLOOD_CAMP") BLOOD_CAMPS else BLOOD_REQUESTS
            NEWS -> CITY_PULSE
            else -> return current
        }
        val state = context.getSharedPreferences("myjpg_channel_migration", Context.MODE_PRIVATE)
        return if (prior in state.getStringSet("legacy", emptySet()).orEmpty()) prior else current
    }

    fun resolveChannelId(raw: String?): String = when (raw?.trim()) {
        EMERGENCY, WEATHER_UPDATES, BLOOD, COMMUNITY, HEALTH, NEWS, JOBS, GENERAL, GOVERNMENT, PERSONAL, SYSTEM,
        EMERGENCY_SAFETY,
        DISASTER_ALERTS, WEATHER, FLOOD, QUAKES,
        BLOOD_REQUESTS,
        BLOOD_CAMPS,
        CITY_PULSE,
        GOVERNMENT_SCHEMES,
        KRISHI_ALERTS,
        SERVICE_REQUESTS,
        RECOMMENDATIONS,
        ACCOUNT_TRANSACTIONAL -> raw.trim()
        else -> GENERAL
    }
}
