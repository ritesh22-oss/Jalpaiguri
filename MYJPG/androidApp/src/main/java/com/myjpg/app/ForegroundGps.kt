package com.myjpg.app

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.os.Looper
import android.os.SystemClock
import com.google.android.gms.location.*
import com.google.android.gms.tasks.CancellationTokenSource

class ForegroundGps(context: Context) {
    private val client = LocationServices.getFusedLocationProviderClient(context)
    private var callback: LocationCallback? = null
    private var cancel: CancellationTokenSource? = null

    @SuppressLint("MissingPermission")
    fun start(onFix: (Location) -> Unit, onFailure: () -> Unit) {
        stop()
        val token = CancellationTokenSource()
        cancel = token
        var newest = -1L
        fun accept(location: Location?) {
            if (cancel !== token) return
            if (location == null) {
                if (newest < 0) onFailure()
                return
            }
            if (location.elapsedRealtimeNanos < 0) {
                onFailure()
                return
            }
            if (location.elapsedRealtimeNanos <= newest) return
            val age = SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos
            if (age !in 0L until 60_000_000_000L || !location.hasAccuracy() || location.accuracy !in 0f..150f) {
                onFailure()
                return
            }
            newest = location.elapsedRealtimeNanos.coerceAtLeast(0L)
            onFix(location)
        }
        val updates = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) { accept(result.lastLocation) }
            override fun onLocationAvailability(value: LocationAvailability) {
                if (cancel === token && !value.isLocationAvailable && newest >= 0) onFailure()
            }
        }
        callback = updates
        val priority = Priority.PRIORITY_HIGH_ACCURACY
        val current = CurrentLocationRequest.Builder().setPriority(priority).setMaxUpdateAgeMillis(0).setDurationMillis(15000).build()
        client.getCurrentLocation(current, token.token).addOnSuccessListener(::accept)
            .addOnFailureListener { if (cancel === token && newest < 0) onFailure() }
        client.requestLocationUpdates(LocationRequest.Builder(priority, 5000).setMaxUpdateAgeMillis(0).build(), updates, Looper.getMainLooper())
            .addOnFailureListener { if (cancel === token) onFailure() }
    }

    fun stop() {
        cancel?.cancel()
        cancel = null
        callback?.let { client.removeLocationUpdates(it) }
        callback = null
    }
}
