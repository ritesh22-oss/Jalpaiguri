package com.myjpg.app.maps

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.remember
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapType
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.Polyline
import com.google.maps.android.compose.rememberCameraPositionState

@Composable
fun Map3DExplorerContainer(
    center: LatLng,
    zoom: Float = 16f,
    isSatellite: Boolean = false,
    selectedDestination: MapPlaceItem? = null,
    routePolylinePoints: List<LatLng> = emptyList(),
    onMapClick: (LatLng) -> Unit = {},
    onPlaceClick: (String, LatLng) -> Unit = { _, _ -> }
) {
    val cameraPositionState = rememberCameraPositionState {
        position = CameraPosition.Builder()
            .target(center)
            .zoom(zoom)
            .tilt(65f)
            .bearing(0f)
            .build()
    }

    LaunchedEffect(center, zoom) {
        cameraPositionState.position = CameraPosition.Builder()
            .target(center)
            .zoom(zoom)
            .tilt(65f)
            .bearing(0f)
            .build()
    }

    GoogleMap(
        modifier = Modifier.fillMaxSize(),
        cameraPositionState = cameraPositionState,
        properties = MapProperties(
            mapType = if (isSatellite) MapType.HYBRID else MapType.NORMAL,
            isBuildingEnabled = true
        ),
        uiSettings = MapUiSettings(
            tiltGesturesEnabled = true,
            rotationGesturesEnabled = true,
            zoomControlsEnabled = false
        ),
        onMapClick = onMapClick
    ) {
        if (selectedDestination != null) {
            Marker(
                state = remember(selectedDestination.latLng) { MarkerState(position = selectedDestination.latLng) },
                title = selectedDestination.name
            )
        }
        if (routePolylinePoints.size >= 2) {
            Polyline(
                points = routePolylinePoints,
                color = Color(0xFF007AFF),
                width = 12f
            )
        }
    }
}
