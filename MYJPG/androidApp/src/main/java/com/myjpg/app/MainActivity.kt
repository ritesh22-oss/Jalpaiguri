package com.myjpg.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.location.Address
import android.location.Geocoder
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.ViewGroup
import android.webkit.*
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.firebase.messaging.FirebaseMessaging
import com.myjpg.app.auth.PhoneAuthManager
import com.myjpg.app.auth.GoogleAuthManager
import com.myjpg.app.maps.NativeMapActivity
import com.myjpg.app.notifications.MYJPGMessagingService
import com.myjpg.app.notifications.NotificationChannels
import com.myjpg.app.notifications.buildDeepLinkJson
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import android.os.Build
import java.util.Locale
import kotlin.coroutines.resume
import org.json.JSONObject

class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var phoneAuthManager: PhoneAuthManager
    private lateinit var googleAuthManager: GoogleAuthManager
    private lateinit var webViewAssetLoader: WebViewAssetLoader
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    @Volatile
    private var webContentReady = false
    private var hasTriedHostedFallback = false

    companion object {
        private const val TAG = "MYJPG_MainActivity"
        // Production web app URL hosted on Vercel or local assets
        const val WEB_APP_URL = "https://jalpaiguri-9xup.vercel.app/"
    }

    // App surface color matching React warm background
    private val appSurfaceColor = Color.parseColor("#FAF8F5")

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.GetMultipleContents()
    ) { uris ->
        filePathCallback?.onReceiveValue(uris.toTypedArray())
        filePathCallback = null
    }

    private val gps by lazy { ForegroundGps(this) }
    private var gpsId: String? = null
    private var gpsReply: androidx.webkit.JavaScriptReplyProxy? = null
    private var webPermissionResult: (() -> Unit)? = null
    private var permissionPending = false
    private var settingsPending = false
    private fun granted() = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        .any { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }

    private var pushPermissionReply: androidx.webkit.JavaScriptReplyProxy? = null
    private var pushPermissionReqId: String? = null
    private var pendingDeepLink: JSONObject? = null

    private fun hasNotificationPermission(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val reply = pushPermissionReply
        val reqId = pushPermissionReqId
        pushPermissionReply = null
        pushPermissionReqId = null
        reply?.postMessage(
            JSONObject()
                .put("id", reqId)
                .put("action", "requestPermission")
                .put("granted", granted)
                .toString()
        )
    }

    private fun handleNotificationIntent(intent: Intent?) {
        val payload = buildDeepLinkJson(intent) ?: return
        pendingDeepLink = payload
        intent?.removeExtra(MYJPGMessagingService.EXTRA_DEEP_LINK)
        intent?.removeExtra("deepLink")
        if (::webView.isInitialized && webContentReady) {
            runOnUiThread {
                webView.evaluateJavascript("window.onMYJPGDeepLink?.(${payload.toString()});", null)
            }
        }
    }

    private val locationPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        permissionPending = false
        webPermissionResult?.invoke()
        webPermissionResult = null
        if (granted()) startGps() else gpsError(1, "Location permission denied. Allow location in app settings.")
    }
    private val locationSettings = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        settingsPending = false
        if (locationEnabled()) startGps() else gpsError(2, "Enable device location and retry.")
    }
    private fun locationEnabled() = androidx.core.location.LocationManagerCompat.isLocationEnabled(
        getSystemService(LOCATION_SERVICE) as android.location.LocationManager)
    private fun gpsError(code: Int, message: String) {
        gpsReply?.postMessage(JSONObject().put("id", gpsId).put("error", JSONObject().put("code", code).put("message", message)).toString())
    }
    private fun startGps() {
        val id = gpsId ?: return
        if (!granted()) {
            if (!permissionPending) {
                permissionPending = true
                locationPermissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
            }
            return
        }
        if (!locationEnabled()) {
            gpsError(2, "Enable device location and retry.")
            return
        }
        gps.start({ fix ->
            if (gpsId == id) {
                val coords = JSONObject().put("latitude", fix.latitude).put("longitude", fix.longitude).put("accuracy", fix.accuracy.toDouble())
                gpsReply?.postMessage(JSONObject().put("id", id).put("coords", coords).put("timestamp", fix.time).toString())
            }
        }, { gpsError(2, "Unable to obtain a fresh precise location.") })
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        // Keep the branded system splash visible until the React app reports its first paint.
        // Loading the HTML document alone is not enough: its module bundle can still be loading.
        val splashScreen = installSplashScreen()
        splashScreen.setKeepOnScreenCondition { !webContentReady }
        splashScreen.setOnExitAnimationListener { splashViewProvider ->
            splashViewProvider.view
                .animate()
                .alpha(0f)
                .setDuration(220L)
                .withEndAction { splashViewProvider.remove() }
                .start()
        }

        super.onCreate(savedInstanceState)
        NotificationChannels.createAll(this)
        handleNotificationIntent(intent)
        configureSystemBars()

        googleAuthManager = GoogleAuthManager(this)
        webViewAssetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            // Public web assets use root URLs, while generated JS/CSS live under /assets/www/.
            .addPathHandler("/", WebViewAssetLoader.PathHandler { assetPath ->
                if (assetPath.startsWith("api/")) null
                else WebViewAssetLoader.AssetsPathHandler(this).handle("www/$assetPath")
            })
            .build()

        // Request Location Permissions at Startup

        webView = WebView(this).apply {
            setBackgroundColor(appSurfaceColor)
            clearCache(true)
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = false
                allowContentAccess = true
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                cacheMode = WebSettings.LOAD_NO_CACHE
                userAgentString = "${settings.userAgentString} MYJPGNativeApp/${BuildConfig.VERSION_NAME}"
            }

            addJavascriptInterface(AndroidGoogleAuthInterface(), "AndroidGoogleAuth")
            addJavascriptInterface(AndroidLocationInterface(), "AndroidLocation")

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return true
                    if (uri.scheme == "https" && uri.host == "appassets.androidplatform.net") return false
                    if (request.isForMainFrame && (uri.scheme == "https" || uri.scheme == "http")) {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    }
                    return true
                }

                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val response = request?.url?.let(webViewAssetLoader::shouldInterceptRequest) ?: return null
                    val headers = response.responseHeaders?.toMutableMap() ?: mutableMapOf()
                    headers["Access-Control-Allow-Origin"] = "*"
                    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS, HEAD"
                    headers["Access-Control-Allow-Headers"] = "*"
                    response.responseHeaders = headers
                    return response
                }

                @Deprecated("Deprecated in Java")
                override fun shouldInterceptRequest(view: WebView?, url: String?): WebResourceResponse? {
                    val response = url?.let(Uri::parse)?.let(webViewAssetLoader::shouldInterceptRequest) ?: return null
                    val headers = response.responseHeaders?.toMutableMap() ?: mutableMapOf()
                    headers["Access-Control-Allow-Origin"] = "*"
                    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS, HEAD"
                    headers["Access-Control-Allow-Headers"] = "*"
                    response.responseHeaders = headers
                    return response
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    Log.d(TAG, "WebView page loaded: $url")
                    markNativeWebView()
                }

                override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                    super.onReceivedError(view, request, error)
                    Log.e(TAG, "WebView error: ${error?.description} for ${request?.url}")
                    if (request?.isForMainFrame == true && !webContentReady) {
                        showStartupFailure()
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    return super.onConsoleMessage(consoleMessage)
                }

                override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                    val trusted = origin?.trimEnd('/') == "https://appassets.androidplatform.net"
                    if (!trusted || granted()) {
                        callback?.invoke(origin, trusted && granted(), false)
                    } else {
                        webPermissionResult = { callback?.invoke(origin, granted(), false) }
                        if (!permissionPending) {
                            permissionPending = true
                            locationPermissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                        }
                    }
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    this@MainActivity.filePathCallback = filePathCallback
                    filePickerLauncher.launch("*/*")
                    return true
                }
            }
        }

        phoneAuthManager = PhoneAuthManager(this) { event ->
            runOnUiThread {
                webView.evaluateJavascript("window.onMYJPGPhoneAuth?.($event);", null)
            }
        }
        // Origin-scoped bridge: third-party frames and external pages cannot invoke phone auth.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "MYJPGGps", setOf("https://appassets.androidplatform.net")) { _, message, _, mainFrame, reply ->
                if (!mainFrame) return@addWebMessageListener
                val data = runCatching { JSONObject(message.data.orEmpty()) }.getOrNull() ?: return@addWebMessageListener
                val id = data.optString("id")
                when (data.optString("action")) {
                    "settings" -> if (!settingsPending && !locationEnabled()) {
                        settingsPending = true
                        locationSettings.launch(Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS))
                    }
                    "start" -> { gps.stop(); gpsId = id; gpsReply = reply; startGps() }
                    "stop" -> if (id == gpsId) { gps.stop(); gpsId = null; gpsReply = null }
                }
            }
            val mapBridge = com.myjpg.app.maps.PlacesWebBridge(applicationContext)
            WebViewCompat.addWebMessageListener(webView, "MYJPGPlaces", setOf("https://appassets.androidplatform.net")) { _, message, _, mainFrame, reply ->
                if (mainFrame) lifecycleScope.launch {
                    val data = runCatching { JSONObject(message.data.orEmpty()) }.getOrNull() ?: return@launch
                    reply.postMessage(mapBridge.lookup(data).toString())
                }
            }
            WebViewCompat.addWebMessageListener(
                webView, "MYJPGPhoneAuth", setOf("https://appassets.androidplatform.net")
            ) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) {
                    try {
                        val data = JSONObject(message.data ?: "{}")
                        when (data.optString("action")) {
                            "send" -> phoneAuthManager.send(data.getString("phone"), data.getString("requestId"))
                            "verify" -> phoneAuthManager.verify(data.getString("code"), data.getString("requestId"))
                            "cancel" -> phoneAuthManager.cancel()
                        }
                    } catch (_: Exception) { /* Reject malformed bridge messages without logging credentials. */ }
                }
            }
            MYJPGMessagingService.tokenListener = { newToken ->
                runOnUiThread {
                    if (::webView.isInitialized) {
                        webView.evaluateJavascript("window.onMYJPGPushToken?.(${JSONObject.quote(newToken)});", null)
                    }
                }
            }
            WebViewCompat.addWebMessageListener(
                webView, "MYJPGPush", setOf("https://appassets.androidplatform.net")
            ) { _, message, _, isMainFrame, reply ->
                if (!isMainFrame) return@addWebMessageListener
                val data = runCatching { JSONObject(message.data.orEmpty()) }.getOrNull() ?: return@addWebMessageListener
                val reqId = data.optString("id")
                when (data.optString("action")) {
                    "requestPermission" -> {
                        if (hasNotificationPermission()) {
                            reply.postMessage(JSONObject().put("id", reqId).put("action", "requestPermission").put("granted", true).toString())
                        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            pushPermissionReply = reply
                            pushPermissionReqId = reqId
                            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }
                    "getPermissionStatus" -> {
                        reply.postMessage(JSONObject().put("id", reqId).put("action", "getPermissionStatus").put("granted", hasNotificationPermission()).toString())
                    }
                    "getToken" -> {
                        FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                            if (task.isSuccessful && !task.result.isNullOrBlank()) {
                                val token = task.result
                                MYJPGMessagingService.saveToken(applicationContext, token)
                                reply.postMessage(JSONObject().put("id", reqId).put("action", "getToken").put("token", token).toString())
                            } else {
                                val cached = MYJPGMessagingService.getSavedToken(applicationContext)
                                reply.postMessage(JSONObject().put("id", reqId).put("action", "getToken").put("token", cached ?: JSONObject.NULL).toString())
                            }
                        }
                    }
                    "deleteToken" -> {
                        MYJPGMessagingService.clearToken(applicationContext)
                        FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener {
                            reply.postMessage(JSONObject().put("id", reqId).put("action", "deleteToken").put("ok", it.isSuccessful).toString())
                        }
                    }
                    "getPendingDeepLink" -> {
                        val payload = pendingDeepLink
                        reply.postMessage(JSONObject().put("id", reqId).put("action", "getPendingDeepLink").put("payload", payload ?: JSONObject.NULL).toString())
                    }
                    "clearPendingDeepLink" -> {
                        pendingDeepLink = null
                        reply.postMessage(JSONObject().put("id", reqId).put("action", "clearPendingDeepLink").put("ok", true).toString())
                    }
                }
            }
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(appSurfaceColor)
            addView(
                webView,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
        }

        setContentView(root)
        applySystemBarInsets(root)

        // Release splash screen timeout if not marked ready
        root.postDelayed({
            if (!webContentReady) {
                Log.w(TAG, "webContentReady not received after 8s; dismissing splash screen")
                webContentReady = true
            }
        }, 8_000)

        // Always load bundled local web app through WebViewAssetLoader
        Log.d(TAG, "Loading local web app through WebViewAssetLoader")
        webView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
    }

    private fun configureSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.decorView.setBackgroundColor(appSurfaceColor)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
    }

    private fun applySystemBarInsets(root: FrameLayout) {
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, windowInsets ->
            val safeInsets = windowInsets.getInsets(
                WindowInsetsCompat.Type.statusBars() or
                    WindowInsetsCompat.Type.navigationBars() or
                    WindowInsetsCompat.Type.displayCutout()
            )
            val layoutParams = webView.layoutParams as FrameLayout.LayoutParams
            if (
                layoutParams.leftMargin != safeInsets.left ||
                layoutParams.topMargin != safeInsets.top ||
                layoutParams.rightMargin != safeInsets.right ||
                layoutParams.bottomMargin != safeInsets.bottom
            ) {
                layoutParams.setMargins(
                    safeInsets.left,
                    safeInsets.top,
                    safeInsets.right,
                    safeInsets.bottom
                )
                webView.layoutParams = layoutParams
            }
            windowInsets
        }
        root.post { ViewCompat.requestApplyInsets(root) }
    }

    private fun markNativeWebView() {
        if (!::webView.isInitialized) return

        val script = """
            (function () {
              document.documentElement.setAttribute('data-native-app', 'true');
            })();
        """.trimIndent()

        webView.evaluateJavascript(script, null)
    }

    private fun showStartupFailure() {
        if (webContentReady) return
        webContentReady = true
        webView.loadDataWithBaseURL(
            null,
            """
                <!doctype html><html><body style="margin:0;background:#FAF8F5;color:#11241C;font-family:sans-serif;display:grid;min-height:100vh;place-items:center;padding:24px;box-sizing:border-box;text-align:center">
                <main><h1 style="margin:0 0 12px">MYJPG could not start</h1><p style="margin:0 0 20px;line-height:1.5">Please check your connection and reopen the app.</p><button style="border:0;border-radius:12px;background:#007AFF;color:#fff;font-weight:700;padding:12px 18px" onclick="location.reload()">Try again</button></main>
                </body></html>
            """.trimIndent(),
            "text/html",
            "UTF-8",
            null
        )
    }

    override fun onStop() {
        gps.stop()
        super.onStop()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent)
    }

    override fun onStart() {
        super.onStart()
        if (gpsId != null && granted()) startGps()
    }

    private val nativeMap = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (it.resultCode == RESULT_OK) webView.evaluateJavascript("window.dispatchEvent(new Event('myjpg-real-gps'))", null)
    }

    // Native JavaScript Interface Bridge
    inner class AndroidGoogleAuthInterface {
        @JavascriptInterface
        fun reportWebAppReady() {
            runOnUiThread {
                Log.d(TAG, "React application rendered and reported ready")
                webContentReady = true
            }
        }

        @JavascriptInterface
        fun reportWebAppError(message: String?) {
            Log.e(TAG, "Web application startup note: $message")
        }

        @JavascriptInterface
        fun requestGoogleSignIn() {
            Log.d(TAG, "Received JavaScript call: AndroidGoogleAuth.requestGoogleSignIn()")
            lifecycleScope.launch {
                val result = googleAuthManager.signInWithGoogle()
                result.onSuccess { googleIdToken ->
                    runOnUiThread {
                        webView.evaluateJavascript(
                            "if(window.onAndroidGoogleSignInSuccess) window.onAndroidGoogleSignInSuccess(${JSONObject.quote(googleIdToken)});",
                            null
                        )
                    }
                }.onFailure { err ->
                    val errorMsg = err.message ?: "Google Sign-In failed"
                    runOnUiThread {
                        webView.evaluateJavascript(
                            "if(window.onAndroidGoogleSignInError) window.onAndroidGoogleSignInError(${JSONObject.quote(errorMsg)});",
                            null
                        )
                    }
                }
            }
        }

        @JavascriptInterface
        fun openNativeMap(paramsJson: String?) {
            runOnUiThread {
                val intent = Intent(this@MainActivity, NativeMapActivity::class.java)
                if (!paramsJson.isNullOrBlank()) {
                    try {
                        val json = JSONObject(paramsJson)
                        if (json.optBoolean("isSimulating")) {
                            val lat = json.optDouble("userLat")
                            val lng = json.optDouble("userLng")
                            if (lat in -90.0..90.0 && lng in -180.0..180.0) {
                                intent.putExtra("simulatedLat", lat)
                                intent.putExtra("simulatedLng", lng)
                            }
                        }
                        if (json.has("centerLat") && !json.isNull("centerLat")) {
                            intent.putExtra(NativeMapActivity.EXTRA_CENTER_LAT, json.getDouble("centerLat"))
                        }
                        if (json.has("centerLng") && !json.isNull("centerLng")) {
                            intent.putExtra(NativeMapActivity.EXTRA_CENTER_LNG, json.getDouble("centerLng"))
                        }
                        if (json.has("destinationLat") && !json.isNull("destinationLat")) {
                            intent.putExtra(NativeMapActivity.EXTRA_DEST_LAT, json.getDouble("destinationLat"))
                        }
                        if (json.has("destinationLng") && !json.isNull("destinationLng")) {
                            intent.putExtra(NativeMapActivity.EXTRA_DEST_LNG, json.getDouble("destinationLng"))
                        }
                        val destName = json.optString("destinationName", "")
                        if (destName.isNotBlank()) {
                            intent.putExtra(NativeMapActivity.EXTRA_DEST_NAME, destName)
                        }
                        val query = json.optString("query", "")
                        if (query.isNotBlank()) {
                            intent.putExtra(NativeMapActivity.EXTRA_INITIAL_QUERY, query)
                        }
                    } catch (e: Exception) {
                        Log.w(TAG, "Unable to parse openNativeMap JSON: ${e.message}")
                    }
                }
                nativeMap.launch(intent)
            }
        }

        @JavascriptInterface
        fun getAppVersion(): String = BuildConfig.VERSION_NAME
    }

    inner class AndroidLocationInterface {
        @JavascriptInterface
        fun reverseGeocode(latitude: Double, longitude: Double, requestId: String) {
            lifecycleScope.launch {
                val payload = withContext(Dispatchers.IO) { resolveNativeAddress(latitude, longitude) }
                val callback = "window.__myjpgNativeAddress?.(${JSONObject.quote(requestId)}, ${payload.toString()});"
                webView.evaluateJavascript(callback, null)
            }
        }
    }

    private suspend fun resolveNativeAddress(latitude: Double, longitude: Double): JSONObject {
        if (!Geocoder.isPresent()) return JSONObject().put("success", false).put("error", "Geocoder unavailable")
        val geocoder = Geocoder(this, Locale("en", "IN"))
        val addresses: List<Address> = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                suspendCancellableCoroutine { continuation ->
                    geocoder.getFromLocation(latitude, longitude, 1, object : Geocoder.GeocodeListener {
                        override fun onGeocode(result: MutableList<Address>) {
                            if (continuation.isActive) continuation.resume(result)
                        }
                        override fun onError(errorMessage: String?) {
                            if (continuation.isActive) continuation.resume(emptyList())
                        }
                    })
                }
            } else {
                geocoder.getFromLocation(latitude, longitude, 1).orEmpty()
            }
        } catch (error: Exception) {
            Log.w(TAG, "Native address lookup failed: ${error.javaClass.simpleName}")
            return JSONObject().put("success", false).put("error", "Native geocoder failed")
        }
        val address = addresses.firstOrNull()
            ?: return JSONObject().put("success", false).put("error", "No address found")
        val locality = address.subLocality.orEmpty().ifBlank { address.subAdminArea.orEmpty() }
        val city = address.locality.orEmpty().ifBlank { address.subAdminArea.orEmpty() }.ifBlank { address.adminArea.orEmpty() }
        if (locality.isBlank() && city.isBlank()) return JSONObject().put("success", false).put("error", "No locality found")
        return JSONObject()
            .put("success", true)
            .put("locality", locality)
            .put("city", city)
            .put("district", address.subAdminArea.orEmpty())
            .put("state", address.adminArea.orEmpty())
            .put("country", address.countryName.orEmpty())
            .put("postalCode", address.postalCode.orEmpty())
            .put("road", address.thoroughfare.orEmpty())
    }

    override fun onDestroy() {
        MYJPGMessagingService.tokenListener = null
        pushPermissionReply = null
        if (::phoneAuthManager.isInitialized) phoneAuthManager.cancel()
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }

    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
