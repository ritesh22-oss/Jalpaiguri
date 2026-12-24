package com.myjpg.app

import android.app.Application
import com.myjpg.app.notifications.NotificationChannels

class MYJPGApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationChannels.createAll(this)
    }
}
