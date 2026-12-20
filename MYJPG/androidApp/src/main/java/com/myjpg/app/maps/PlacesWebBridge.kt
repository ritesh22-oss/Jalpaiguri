package com.myjpg.app.maps

import android.content.Context
import android.util.Log
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.maps.model.LatLng
import com.google.android.libraries.places.api.Places
import com.google.android.libraries.places.api.model.*
import com.google.android.libraries.places.api.net.*
import com.myjpg.app.BuildConfig
import kotlinx.coroutines.tasks.await
import org.json.JSONArray
import org.json.JSONObject

class PlacesWebBridge(private val context: Context) {
    private val client by lazy {
        if (!Places.isInitialized()) Places.initializeWithNewPlacesApiEnabled(context, BuildConfig.MAPS_API_KEY)
        Places.createClient(context)
    }
    private val tokens = android.util.LruCache<String, AutocompleteSessionToken>(16)
    private val fields = listOf(Place.Field.ID, Place.Field.DISPLAY_NAME, Place.Field.LOCATION,
        Place.Field.FORMATTED_ADDRESS, Place.Field.ADDRESS_COMPONENTS, Place.Field.PRIMARY_TYPE_DISPLAY_NAME)

    suspend fun lookup(request: JSONObject): JSONObject {
        val p = request.getJSONObject("params")
        val lang = if (p.optString("languageCode") == "bn") "bn" else "en"
        val op = request.getString("operation")
        val id = request.getString("id")
        val result = JSONObject().put("id", id)
        try {
            if (op == "reverse") {
                val lat = p.getDouble("lat")
                val lng = p.getDouble("lng")
                val g = JalpaiguriGeocodingClient.reverseGeocode(LatLng(lat,lng), lang, context).getOrThrow()
                return result.put("value", JSONObject().put("success",true).put("lat",lat).put("lng",lng)
                    .put("title",g.title).put("name",g.formattedAddress).put("locality",g.locality)
                    .put("city",g.city).put("district",g.district).put("state",g.state).put("country","")
                    .put("road",g.roadName).put("pincode",g.postalCode).put("source","android-geocoder"))
            }
            val key = p.optString("sessionToken")
            val token = if (key.isEmpty()) null else tokens.get(key) ?: AutocompleteSessionToken.newInstance().also { tokens.put(key,it) }
            val value = when (op) {
                "autocomplete" -> {
                    val builder = FindAutocompletePredictionsRequest.builder().setQuery(p.getString("input"))
                    p.optJSONObject("origin")?.let {
                        val center = LatLng(it.getDouble("lat"),it.getDouble("lng"))
                        builder.setOrigin(center).setLocationBias(CircularBounds.newInstance(center,25000.0))
                    }
                    token?.let { builder.setSessionToken(it) }
                    val items = client.findAutocompletePredictions(builder.build()).await().autocompletePredictions.map {
                        JSONObject().put("placePrediction",JSONObject().put("placeId",it.placeId)
                            .put("text",text(it.getFullText(null).toString())).putOpt("distanceMeters",it.distanceMeters)
                            .put("structuredFormat",JSONObject().put("mainText",text(it.getPrimaryText(null).toString()))
                                .put("secondaryText",text(it.getSecondaryText(null).toString()))))
                    }
                    JSONObject().put("suggestions",JSONArray(items))
                }
                "details" -> {
                    val builder = FetchPlaceRequest.builder(p.getString("placeId"),fields)
                    token?.let { builder.setSessionToken(it); tokens.remove(key) }
                    place(client.fetchPlace(builder.build()).await().place)
                }
                "search" -> {
                    val builder = SearchByTextRequest.builder(p.getString("textQuery"),fields)
                        .setMaxResultCount(p.optInt("maxResultCount",10).coerceIn(1,20))
                    if (p.has("lat") && p.has("lng")) builder.setLocationBias(CircularBounds.newInstance(
                        LatLng(p.getDouble("lat"),p.getDouble("lng")),p.optDouble("radiusMeters",25000.0).coerceIn(1.0,50000.0)))
                    p.optString("includedType").takeIf { it.isNotBlank() }?.let { builder.setIncludedType(it) }
                    JSONObject().put("places",JSONArray(client.searchByText(builder.build()).await().places.map(::place)))
                }
                else -> error("Unknown map operation")
            }
            return result.put("value",value)
        } catch (e: Exception) {
            Log.w("MYJPG_Places", "$op failed, SDK status=" + (e as? ApiException)?.statusCode, e)
            return result.put("error", "Please retry the place lookup.")
        }
    }

    private fun text(value: String?) = JSONObject().put("text",value)
    private fun place(p: Place) = JSONObject().put("id",p.id).put("displayName",text(p.displayName))
        .put("formattedAddress",p.formattedAddress).put("primaryTypeDisplayName",text(p.primaryTypeDisplayName))
        .put("location",p.location?.let { JSONObject().put("latitude",it.latitude).put("longitude",it.longitude) })
        .put("addressComponents",JSONArray(p.addressComponents?.asList().orEmpty().map {
            JSONObject().put("longText",it.name).put("types",JSONArray(it.types))
        }))
}
