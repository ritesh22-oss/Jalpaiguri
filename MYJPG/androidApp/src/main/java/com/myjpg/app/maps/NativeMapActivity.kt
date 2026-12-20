package com.myjpg.app.maps

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.maps.model.LatLng
import com.google.android.libraries.places.api.Places
import com.myjpg.app.BuildConfig

class NativeMapActivity : ComponentActivity() {

    companion object {
        const val EXTRA_CENTER_LAT = "extra_center_lat"
        const val EXTRA_CENTER_LNG = "extra_center_lng"
        const val EXTRA_DEST_LAT = "extra_dest_lat"
        const val EXTRA_DEST_LNG = "extra_dest_lng"
        const val EXTRA_DEST_NAME = "extra_dest_name"
        const val EXTRA_INITIAL_QUERY = "extra_initial_query"
        private const val GMP_SOLUTION_CHANNEL = "gmp_mcp_codeassist_v1_aistudio"
    }

    private val gps by lazy { com.myjpg.app.ForegroundGps(this) }
    private val timer = android.os.Handler(android.os.Looper.getMainLooper())
    private val expired = Runnable { finish() }
    private val polygon by lazy {
        val data = org.json.JSONArray(assets.open("www/municipal-polygon.json").bufferedReader().use { it.readText() })
        List(data.length()) { i -> data.getJSONArray(i).let { LatLng(it.getDouble(0), it.getDouble(1)) } }
    }
    private fun inside(point: LatLng, accuracy: Double = 0.0): Boolean {
        val east = 111320 * kotlin.math.cos(Math.toRadians(point.latitude))
        var result = false
        var previous = polygon.last()
        for (vertex in polygon) {
            val x = (previous.longitude - point.longitude) * east
            val y = (previous.latitude - point.latitude) * 111320
            val dx = (vertex.longitude - previous.longitude) * east
            val dy = (vertex.latitude - previous.latitude) * 111320
            val fraction = (-(x * dx + y * dy) / (dx * dx + dy * dy)).coerceIn(0.0, 1.0)
            if (kotlin.math.hypot(x + fraction * dx, y + fraction * dy) <= accuracy) return false
            if ((vertex.longitude > point.longitude) != (previous.longitude > point.longitude) &&
                point.latitude < (previous.latitude - vertex.latitude) * (point.longitude - vertex.longitude) /
                    (previous.longitude - vertex.longitude) + vertex.latitude) result = !result
            previous = vertex
        }
        return result
    }
    private var userGpsLocation by mutableStateOf<LatLng?>(null)
    private var centerRequest by mutableStateOf(0)
    private var recenterNext = false
    private val simulated get() = intent.hasExtra("simulatedLat")

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        // Configure Google Maps SDK & Places SDK (New) before rendering map
        val mapsKey = BuildConfig.MAPS_API_KEY
        if (mapsKey.isNotBlank() && !Places.isInitialized()) {
            Places.initializeWithNewPlacesApiEnabled(applicationContext, mapsKey)
        }

        if (simulated) {
            val selected = LatLng(intent.getDoubleExtra("simulatedLat", 0.0), intent.getDoubleExtra("simulatedLng", 0.0))
            if (!inside(selected)) { finish(); return }
            userGpsLocation = selected
        }

        val centerLat = intent.getDoubleExtra(EXTRA_CENTER_LAT, JalpaiguriGeoUtils.JALPAIGURI_CENTER.latitude)
        val centerLng = intent.getDoubleExtra(EXTRA_CENTER_LNG, JalpaiguriGeoUtils.JALPAIGURI_CENTER.longitude)
        val initialCenter = LatLng(centerLat, centerLng)

        val initialDestination = if (intent.hasExtra(EXTRA_DEST_LAT) && intent.hasExtra(EXTRA_DEST_LNG)) {
            MapPlaceItem(
                id = "intent-dest",
                name = intent.getStringExtra(EXTRA_DEST_NAME) ?: "Selected Destination",
                address = "",
                category = "Destination",
                latLng = LatLng(
                    intent.getDoubleExtra(EXTRA_DEST_LAT, centerLat),
                    intent.getDoubleExtra(EXTRA_DEST_LNG, centerLng)
                )
            )
        } else {
            null
        }

        val initialQuery = intent.getStringExtra(EXTRA_INITIAL_QUERY)

        setContent {
            val palette = if (androidx.compose.foundation.isSystemInDarkTheme())
                androidx.compose.material3.darkColorScheme() else androidx.compose.material3.lightColorScheme()
            MaterialTheme(colorScheme = palette) {
                if (userGpsLocation == null) androidx.compose.material3.CircularProgressIndicator()
                else JalpaiguriMapScreen(
                    initialCenter = initialCenter,
                    initialDestination = initialDestination,
                    initialQuery = initialQuery,
                    userGpsLocation = userGpsLocation,
                    centerRequest = centerRequest,
                    onRecenterGps = {
                        if (simulated) { setResult(RESULT_OK); finish() }
                        else { recenterNext = true; fetchDeviceGps() }
                    },
                    onBack = { finish() }
                )
            }
        }
    }

    private fun checkLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun fetchDeviceGps() {
        if (!checkLocationPermission()) { finish(); return }
        timer.removeCallbacks(expired)
        timer.postDelayed(expired, 20000)
        gps.start({ fix ->
            val point = LatLng(fix.latitude, fix.longitude)
            if (!inside(point, fix.accuracy.toDouble())) { finish() }
            else {
                userGpsLocation = point
                if (recenterNext) { centerRequest++; recenterNext = false }
                timer.removeCallbacks(expired)
                timer.postDelayed(expired, (fix.time + 60000 - System.currentTimeMillis()).coerceAtLeast(0))
            }
        }, { finish() })
    }

    override fun onStart() {
        super.onStart()
        if (!simulated) fetchDeviceGps()
    }

    override fun onStop() {
        gps.stop()
        timer.removeCallbacks(expired)
        if (!simulated) userGpsLocation = null
        super.onStop()
    }
}
