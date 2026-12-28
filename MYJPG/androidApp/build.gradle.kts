import java.net.URI
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.google.services)
}

val localProperties = Properties().apply {
    val propsFile = rootProject.file("local.properties")
    if (propsFile.exists()) {
        propsFile.inputStream().use { load(it) }
    }
}

val rootEnvProperties = Properties().apply {
    listOf(
        rootProject.file("../.env"),
        rootProject.file("../.env.production"),
        rootProject.file("../.env.local")
    ).forEach { envFile ->
        if (envFile.exists()) {
            envFile.bufferedReader().useLines { lines ->
                lines.forEach { line ->
                    val trimmed = line.trim()
                    if (trimmed.isNotEmpty() && !trimmed.startsWith("#") && trimmed.contains("=")) {
                        val parts = trimmed.split("=", limit = 2)
                        val key = parts[0].trim()
                        val value = parts[1].trim().removeSurrounding("\"").removeSurrounding("'")
                        putIfAbsent(key, value)
                    }
                }
            }
        }
    }
}

val mapsApiKey: String = (
    localProperties.getProperty("MAPS_API_KEY")
        ?: rootEnvProperties.getProperty("ANDROID_MAPS_API_KEY")
        ?: rootEnvProperties.getProperty("VITE_GOOGLE_MAPS_API_KEY")
        ?: rootEnvProperties.getProperty("MAPS_API_KEY")
        ?: System.getenv("MAPS_API_KEY")
        ?: System.getenv("ANDROID_MAPS_API_KEY")
        ?: ""
).trim().removeSurrounding("\"").removeSurrounding("'")

val routesProxyBaseUrl: String = (
    localProperties.getProperty("ROUTES_PROXY_BASE_URL")
        ?: System.getenv("ROUTES_PROXY_BASE_URL")
        ?: "https://jalpaiguri-9xup.vercel.app"
).trim().trimEnd('/')

// Supply signing material through local.properties or CI secrets; never commit a keystore.
fun releaseSetting(name: String): String? = localProperties.getProperty(name) ?: System.getenv(name)
val releaseStore = releaseSetting("MYJPG_RELEASE_STORE_FILE")

android {
    namespace = "com.myjpg.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.myjpg.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 121
        versionName = "1.1.11"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables {
            useSupportLibrary = true
        }

        manifestPlaceholders["MAPS_API_KEY"] = mapsApiKey
        buildConfigField("String", "MAPS_API_KEY", "\"$mapsApiKey\"")
        buildConfigField("String", "ROUTES_PROXY_BASE_URL", "\"$routesProxyBaseUrl\"")
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    signingConfigs {
        if (!releaseStore.isNullOrBlank()) {
            create("production") {
                storeFile = file(releaseStore)
                storePassword = requireNotNull(releaseSetting("MYJPG_RELEASE_STORE_PASSWORD"))
                keyAlias = requireNotNull(releaseSetting("MYJPG_RELEASE_KEY_ALIAS"))
                keyPassword = requireNotNull(releaseSetting("MYJPG_RELEASE_KEY_PASSWORD"))
            }
        }
    }

    buildTypes {
        release {
            if (!releaseStore.isNullOrBlank()) signingConfig = signingConfigs.getByName("production")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
        freeCompilerArgs += listOf("-Xskip-metadata-version-check")
    }
    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

val isWindows = System.getProperty("os.name").lowercase().contains("windows")

val buildWebAssets = tasks.register<Exec>("buildWebAssets") {
    workingDir = file("../..")
    val currentPath = System.getenv("PATH") ?: ""
    val enhancedPath = if (!isWindows) {
        listOf("/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/bin")
            .filter { !currentPath.contains(it) }
            .joinToString(":") + (if (currentPath.isNotEmpty()) ":$currentPath" else "")
    } else {
        currentPath
    }
    environment("PATH", enhancedPath)
    // Asset-loader pages have no same-origin backend. Package an explicit HTTPS API origin.
    val configuredApiBase = System.getenv("VITE_API_BASE_URL")?.takeIf { it.isNotBlank() }
        ?: rootEnvProperties.getProperty("VITE_API_BASE_URL")?.takeIf { it.isNotBlank() }
        ?: "https://jalpaiguri-9xup.vercel.app"
    val apiUri = URI(configuredApiBase.trim().trimEnd('/'))
    val apiHost = apiUri.host?.lowercase() ?: ""
    require(apiUri.scheme == "https" && apiHost.contains('.') && apiUri.userInfo == null &&
        apiUri.rawQuery == null && apiUri.rawFragment == null &&
        (apiUri.path.isEmpty() || apiUri.path == "/api") &&
        !apiHost.matches(Regex("[0-9.]+")) && !apiHost.endsWith(".localhost") &&
        !apiHost.endsWith(".local") && !apiHost.endsWith(".run.app") && !apiHost.endsWith(".usercontent.goog")) {
        "Android VITE_API_BASE_URL must be the origin of a deployed HTTPS backend"
    }
    val apiBase = "https://" + apiUri.rawAuthority
    environment("VITE_API_BASE_URL", apiBase)
    inputs.property("androidApiBase", apiBase)

    if (isWindows) {
        commandLine("cmd", "/c", "npm", "run", "build")
    } else {
        commandLine("npm", "run", "build")
    }
    inputs.files(fileTree("../..") { include(".env", ".env.local", ".env.production", ".env.production.local") })
    inputs.property("firebasePublicEnvironment", System.getenv().filterKeys {
        it.startsWith("VITE_FIREBASE_") || it == "VITE_API_BASE_URL"
    })
    inputs.dir(file("../../src"))
    inputs.file(file("../../index.html"))
    inputs.file(file("../../package.json"))
    inputs.file(file("../../package-lock.json"))
    inputs.file(file("../../firebase-applet-config.json"))
    inputs.dir(file("../../public"))
    inputs.file(file("../../vite.config.ts"))
    outputs.dir(file("../../dist"))
}

// Stage the compiled web app under build/, rather than mutating src/main/assets during an
// Android build. Keeping generated files out of the source asset directory prevents AGP from
// discovering the same web bundle twice and producing an APK with stale assets.
tasks.register<Sync>("syncWebAssets") {
    dependsOn(buildWebAssets)
    from(file("../../dist")) {
        exclude("server.cjs", "server.cjs.map")
    }
    into(layout.buildDirectory.dir("generated/webAssets/www"))
}

android {
    sourceSets {
        getByName("main") {
            // The web bundle is the only Android asset source. It is generated above on every
            // asset task, so the packaged HTML/JS/CSS always match the current frontend build.
            assets.setSrcDirs(listOf(layout.buildDirectory.dir("generated/webAssets").get().asFile))
        }
    }
}

// Keep APK assets in lockstep with the built web app. `whenTaskAdded` missed tasks that had
// already been registered by the Android plugin, which allowed stale UI bundles into an APK.
tasks.configureEach {
    if ((name.startsWith("generate") && name.endsWith("Assets")) || name.contains("Lint", ignoreCase = true)) {
        dependsOn("syncWebAssets")
    }
}

dependencies {
    implementation(project(":shared"))

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.webkit:webkit:1.12.1")

    // Jetpack Compose for Native Google Maps Screen
    implementation(libs.androidx.activity.compose)
    implementation(libs.compose.ui)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons.extended)
    debugImplementation(libs.compose.ui.tooling)

    // Google Maps SDK for Android, Maps Compose & Places SDK (New)
    implementation(libs.play.services.maps)
    implementation(libs.maps.compose)
    implementation(libs.places)

    // Android Credential Manager & Google Auth
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play.services.auth)
    implementation(libs.googleid)
    implementation(libs.play.services.auth)
    implementation(libs.play.services.location)

    // Coroutines
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play.services)

    // Firebase
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.messaging)
}
