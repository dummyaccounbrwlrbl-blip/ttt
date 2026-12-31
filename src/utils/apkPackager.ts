import JSZip from 'jszip';

export interface ApkConfig {
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  startUrl: string;
  useCustomTabsForAuth: boolean;
  preferTvKeyboardIme: boolean;
}

async function fetchBinaryAsset(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

export async function generateAndroidTvApkProject(
  config: ApkConfig
): Promise<Blob> {
  const zip = new JSZip();
  const safePkg = config.packageName.replace(/[^a-zA-Z0-9._]/g, '').toLowerCase() || 'tv.deck.comment';
  const pkgPath = safePkg.replace(/\./g, '/');
  const safeUrl = config.startUrl.trim() || window.location.origin;

  zip.file(
    'settings.gradle.kts',
    `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${config.appName.replace(/"/g, '')}"
include(":app")
`
  );

  zip.file(
    'build.gradle.kts',
    `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`
  );

  zip.file(
    'gradle.properties',
    `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`
  );

  zip.file(
    'app/build.gradle.kts',
    `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${safePkg}"
    compileSdk = 34

    defaultConfig {
        applicationId = "${safePkg}"
        minSdk = 24
        targetSdk = 34
        versionCode = ${config.versionCode}
        versionName = "${config.versionName}"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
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
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.leanback:leanback:1.0.0")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
`
  );

  zip.file('app/proguard-rules.pro', `# Keep Android TV WebView JS bridge methods
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
`);

  zip.file(
    'app/src/main/AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <!-- Android TV Leanback declarations: no touchscreen required -->
    <uses-feature
        android:name="android.software.leanback"
        android:required="false" />
    <uses-feature
        android:name="android.hardware.touchscreen"
        android:required="false" />

    <queries>
        <package android:name="com.google.android.youtube.tv" />
        <package android:name="com.google.android.youtube" />
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" android:host="www.youtube.com" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:banner="@drawable/tv_banner"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.DeckTV"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:configChanges="keyboard|keyboardHidden|navigation|orientation|screenSize|screenLayout|smallestScreenSize|uiMode"
            android:exported="true"
            android:launchMode="singleTask"
            android:screenOrientation="landscape"
            android:windowSoftInputMode="adjustResize|stateHidden">

            <!-- Standard Launcher -->
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <!-- Android TV Home Screen Leanback Launcher -->
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />
            </intent-filter>

            <!-- Share directly from the official YouTube TV / mobile app -->
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>

            <!-- Handle YouTube watch links if opened with DeckTV -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="www.youtube.com" android:pathPrefix="/watch" />
                <data android:scheme="https" android:host="youtu.be" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`
  );

  zip.file(
    `app/src/main/java/${pkgPath}/MainActivity.kt`,
    `package ${safePkg}

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.view.KeyEvent
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabsIntent

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val baseAppUrl = "${safeUrl}"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = Color.parseColor("#09090B")
        window.navigationBarColor = Color.parseColor("#09090B")

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#09090B"))
            isFocusable = true
            isFocusableInTouchMode = true
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                javaScriptCanOpenWindowsAutomatically = true
                setSupportMultipleWindows(true)
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                cacheMode = WebSettings.LOAD_DEFAULT
                // Remove WebView marker so Google Sign-In popup/auth works reliably on TV
                userAgentString = userAgentString.replace("; wv", "")
            }
            addJavascriptInterface(AndroidTVBridge(), "AndroidTVBridge")
            webViewClient = DeckWebViewClient()
            webChromeClient = DeckWebChromeClient()
        }

        setContentView(webView)
        webView.requestFocus()

        val initialUrl = buildLaunchUrl(intent)
        webView.loadUrl(initialUrl)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val url = buildLaunchUrl(intent)
        if (url != baseAppUrl) {
            webView.loadUrl(url)
        }
    }

    private fun buildLaunchUrl(intent: Intent?): String {
        if (intent == null) return baseAppUrl
        val rawText = when (intent.action) {
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            Intent.ACTION_VIEW -> intent.dataString
            else -> null
        } ?: return baseAppUrl

        val videoId = extractYouTubeVideoId(rawText)
        return if (videoId != null) {
            val separator = if (baseAppUrl.contains("?")) "&" else "?"
            "$baseAppUrl\${separator}v=$videoId&compose=1"
        } else {
            val separator = if (baseAppUrl.contains("?")) "&" else "?"
            "$baseAppUrl\${separator}text=" + Uri.encode(rawText)
        }
    }

    private fun extractYouTubeVideoId(input: String): String? {
        val regex = Regex("(?:v=|youtu\\\\.be/|shorts/|embed/|live/)([a-zA-Z0-9_-]{11})")
        return regex.find(input)?.groupValues?.getOrNull(1)
    }

    inner class AndroidTVBridge {
        @JavascriptInterface
        fun openInYouTube(videoId: String) {
            runOnUiThread {
                val safeId = videoId.replace(Regex("[^a-zA-Z0-9_-]"), "")
                val tvIntent = Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://www.youtube.com/watch?v=$safeId")
                ).apply {
                    setPackage("com.google.android.youtube.tv")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                try {
                    startActivity(tvIntent)
                } catch (_: ActivityNotFoundException) {
                    val mobileIntent = Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("vnd.youtube:$safeId")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        startActivity(mobileIntent)
                    } catch (_: ActivityNotFoundException) {
                        startActivity(
                            Intent(
                                Intent.ACTION_VIEW,
                                Uri.parse("https://www.youtube.com/watch?v=$safeId")
                            )
                        )
                    }
                }
            }
        }

        @JavascriptInterface
        fun isAndroidTV(): Boolean = true

        @JavascriptInterface
        fun prefersTvKeyboardIme(): Boolean = ${config.preferTvKeyboardIme}
    }

    inner class DeckWebViewClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(
            view: WebView?,
            request: WebResourceRequest?
        ): Boolean {
            val url = request?.url ?: return false
            val host = url.host?.lowercase() ?: ""

            // Allow our app and Google/Firebase OAuth domains inside WebView
            if (host.contains("google.com") ||
                host.contains("firebaseapp.com") ||
                host.contains("googleapis.com") ||
                url.toString().startsWith(baseAppUrl)
            ) {
                return false
            }

            if (${config.useCustomTabsForAuth} && host.contains("youtube.com")) {
                val ytId = extractYouTubeVideoId(url.toString())
                if (ytId != null) {
                    AndroidTVBridge().openInYouTube(ytId)
                    return true
                }
            }

            return try {
                CustomTabsIntent.Builder().build().launchUrl(this@MainActivity, url)
                true
            } catch (_: Exception) {
                startActivity(Intent(Intent.ACTION_VIEW, url))
                true
            }
        }
    }

    inner class DeckWebChromeClient : WebChromeClient() {
        override fun onCreateWindow(
            view: WebView?,
            isDialog: Boolean,
            isUserGesture: Boolean,
            resultMsg: Message?
        ): Boolean {
            val popupWebView = WebView(this@MainActivity).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.userAgentString = settings.userAgentString.replace("; wv", "")
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        popup: WebView?,
                        req: WebResourceRequest?
                    ): Boolean {
                        return false
                    }
                }
            }
            val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
            transport.webView = popupWebView
            resultMsg.sendToTarget()
            return true
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView.canGoBack()) {
            webView.goBack()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
`
  );

  zip.file(
    'app/src/main/res/values/strings.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${config.appName.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</string>
</resources>
`
  );

  zip.file(
    'app/src/main/res/values/themes.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.DeckTV" parent="Theme.AppCompat.NoActionBar">
        <item name="android:windowBackground">#09090B</item>
        <item name="android:colorPrimary">#E11D2E</item>
        <item name="android:colorAccent">#E11D2E</item>
    </style>
</resources>
`
  );

  // Add GitHub Actions workflow so the user can compile an APK without Android Studio
  // and get a direct public HTTPS .apk URL for AFTVnews Downloader on Android TV
  zip.file(
    '.github/workflows/build-apk.yml',
    `name: Build Android TV APK

on:
  workflow_dispatch:
  push:
    branches: [ main ]

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon

      - name: Rename APK for Downloader
        run: cp app/build/outputs/apk/debug/app-debug.apk DeckTV-AndroidTV.apk

      - name: Upload DeckTV Android TV APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: DeckTV-AndroidTV-APK
          path: DeckTV-AndroidTV.apk

      - name: Publish Direct APK Release (for Downloader on TV)
        uses: softprops/action-gh-release@v2
        with:
          tag_name: latest
          name: DeckTV Android TV APK
          body: Direct install URL for AFTVnews Downloader on Android TV / Google TV / Fire TV.
          files: DeckTV-AndroidTV.apk
`
  );

  zip.file(
    'README.md',
    `# ${config.appName} — Android TV APK Project

Package ID: \`${safePkg}\`  
App URL: \`${safeUrl}\`  
Version: \`${config.versionName}\` (${config.versionCode})

## What this Android TV app includes
- Full **Android TV Leanback Launcher** tile and 320x180 banner.
- Works 100% with **TV D-Pad remote** and **TV Keyboard / Gboard IME** (no touchscreen required).
- **Connected to the official YouTube TV app**:
  - Share any video from YouTube to **${config.appName}** to jump straight to its comments and keyboard.
  - Clicking **Open in YouTube** inside ${config.appName} launches \`com.google.android.youtube.tv\` directly on your TV.
- **Google Account Sign-In** with real YouTube Data API v3 access for reading, posting, replying, editing, and deleting comments.

## Option 1: Install via AFTVnews Downloader (no PC/ADB needed)
1. Push this extracted folder to a **public** GitHub repository.
2. Open the **Actions** tab and wait for **Build Android TV APK** to finish (green checkmark).
3. Copy your direct APK link:
   \`https://github.com/<YOUR_USERNAME>/<YOUR_REPO>/releases/download/latest/DeckTV-AndroidTV.apk\`
4. *(Optional)* Paste that link into **https://go.aftvnews.com** to get a 5–6 digit Downloader short code.
5. Open **Downloader** on your Android TV / Google TV / Fire TV, type the URL or short code, and tap **Install** (allow "Install unknown apps" for Downloader if prompted).

## Option 2: Build locally with Android Studio or Gradle
\`\`\`bash
gradle assembleDebug
# APK output: app/build/outputs/apk/debug/app-debug.apk
\`\`\`

## Sideload onto your Android TV via ADB
1. On your TV: **Settings → System → About → Build** (tap 7 times) to enable Developer Options.
2. Enable **USB / Network Debugging**.
3. Run from your computer:
\`\`\`bash
adb connect <YOUR_TV_IP>:5555
adb install -r app/build/outputs/apk/debug/app-debug.apk
\`\`\`

## Option 3: Trusted Web Activity (TWA) APK via Bubblewrap
\`\`\`bash
npx @bubblewrap/cli init --manifest ${safeUrl}/manifest.webmanifest
npx @bubblewrap/cli build
\`\`\`
`
  );

  // Embed real generated PNG launcher icon and Leanback TV banner
  const basePrefix = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const [icon512, icon192, banner] = await Promise.all([
    fetchBinaryAsset(`${basePrefix}/pwa-512x512.png`),
    fetchBinaryAsset(`${basePrefix}/pwa-192x192.png`),
    fetchBinaryAsset(`${basePrefix}/android-tv-banner.png`),
  ]);

  if (icon512) {
    zip.file('app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', icon512);
    zip.file('app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png', icon512);
  }
  if (icon192) {
    zip.file('app/src/main/res/mipmap-xhdpi/ic_launcher.png', icon192);
    zip.file('app/src/main/res/mipmap-xhdpi/ic_launcher_round.png', icon192);
  }
  if (banner) {
    zip.file('app/src/main/res/drawable/tv_banner.png', banner);
  }

  return zip.generateAsync({ type: 'blob' });
}
