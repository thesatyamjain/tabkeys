package com.tabkeys.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import com.google.zxing.integration.android.IntentIntegrator
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

class MainActivity : Activity() {

    private val prefs by lazy { getSharedPreferences("tabkeys", MODE_PRIVATE) }
    private lateinit var root: FrameLayout
    private lateinit var connectPanel: ScrollView
    private lateinit var urlInput: EditText
    private lateinit var errorText: TextView
    private lateinit var detectedList: LinearLayout
    private lateinit var discoverStatus: TextView
    private lateinit var updateBtn: Button
    private lateinit var updateStatus: TextView
    private lateinit var webView: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var updating = false
    private var discovering = false
    private var autoCheckedUpdate = false
    private var lastBackPressMs = 0L
    private var pendingInstallApk: File? = null
    private var pendingStatusView: TextView? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = Color.parseColor("#1C1B19")
        window.navigationBarColor = Color.parseColor("#1C1B19")

        root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#1C1B19"))
        }

        webView = WebView(this).apply {
            visibility = View.GONE
            setBackgroundColor(Color.parseColor("#1C1B19"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = false
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                useWideViewPort = true
                loadWithOverviewMode = true
                cacheMode = WebSettings.LOAD_DEFAULT
                userAgentString = "$userAgentString TabKeysDevice/${Uri.encode(deviceDisplayName())}"
            }
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val scheme = request.url.scheme?.lowercase()
                    return scheme != "http" && scheme != "https"
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceError
                ) {
                    if (request.isForMainFrame) {
                        showConnect("Cannot reach PC. Check URL, Wi-Fi/Bluetooth, and TabKeys on PC.")
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    view: WebView,
                    callback: ValueCallback<Array<Uri>>,
                    params: FileChooserParams
                ): Boolean {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = callback
                    return try {
                        val intent = params.createIntent()
                        if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                        startActivityForResult(intent, REQ_FILE)
                        true
                    } catch (_: Exception) {
                        fileCallback = null
                        false
                    }
                }
            }
        }

        connectPanel = buildConnectPanel()
        root.addView(webView, FrameLayout.LayoutParams(MATCH, MATCH))
        root.addView(connectPanel, FrameLayout.LayoutParams(MATCH, MATCH))
        setContentView(root)
        enableImmersive()

        val savedUrl = prefs.getString(KEY_URL, "") ?: ""
        if (savedUrl.isNotEmpty()) {
            urlInput.setText(savedUrl)
            openUrl(savedUrl)
        } else {
            discoverPcs()
            autoCheckedUpdate = true
            checkForUpdate(updateStatus, silent = true)
        }
    }

    private fun deviceDisplayName(): String {
        val mfr = (Build.MANUFACTURER ?: "").trim()
        val model = (Build.MODEL ?: "").trim()
        val niceMfr = mfr.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
        val combined = when {
            model.isEmpty() -> niceMfr.ifEmpty { "Android Tablet" }
            niceMfr.isEmpty() || model.lowercase().startsWith(niceMfr.lowercase()) -> model
            else -> "$niceMfr $model"
        }
        return combined.replace(Regex("[\\r\\n\\t]+"), " ").take(48)
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun rounded(fill: String, stroke: String? = null, radiusDp: Int = 8): GradientDrawable =
        GradientDrawable().apply {
            setColor(Color.parseColor(fill))
            cornerRadius = dp(radiusDp).toFloat()
            if (stroke != null) setStroke(dp(1), Color.parseColor(stroke))
        }

    private fun buildConnectPanel(): ScrollView {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded("#23211E", "#3A3731", 12)
            setPadding(dp(22), dp(20), dp(22), dp(20))
        }

        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.BOTTOM
        }

        val title = TextView(this).apply {
            text = "TabKeys"
            textSize = 24f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#F2EEE8"))
        }

        val versionTag = TextView(this).apply {
            text = "v$APP_VERSION"
            textSize = 12f
            setTextColor(Color.parseColor("#A8A196"))
            setPadding(dp(8), 0, 0, dp(3))
        }

        headerRow.addView(title)
        headerRow.addView(versionTag)

        val subtitle = TextView(this).apply {
            text = "Pick a detected PC, scan its QR code, or enter its address."
            textSize = 13f
            setTextColor(Color.parseColor("#A8A196"))
            setPadding(0, dp(4), 0, dp(14))
        }

        val discoverHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        discoverStatus = TextView(this).apply {
            text = "Searching Wi-Fi for TabKeys PCs..."
            textSize = 12f
            setTextColor(Color.parseColor("#A8A196"))
            layoutParams = LinearLayout.LayoutParams(0, WRAP, 1f)
        }

        val findBtn = Button(this).apply {
            text = "Find PC"
            isAllCaps = false
            textSize = 12f
            setTextColor(Color.parseColor("#F2EEE8"))
            background = rounded("#2E2B27", "#444039", 6)
            setPadding(dp(10), dp(6), dp(10), dp(6))
            minHeight = 0
            minimumHeight = 0
            setOnClickListener { discoverPcs() }
        }

        discoverHeader.addView(discoverStatus)
        discoverHeader.addView(findBtn)

        detectedList = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        urlInput = EditText(this).apply {
            hint = "http://192.168.1.42:8765/"
            setHintTextColor(Color.parseColor("#757068"))
            setTextColor(Color.parseColor("#F2EEE8"))
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_GO
            isSingleLine = true
            background = rounded("#1C1B19", "#444039", 8)
            setPadding(dp(12), dp(11), dp(12), dp(11))
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                    openUrl(text.toString().trim())
                    true
                } else {
                    false
                }
            }
        }

        errorText = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#F06D5E"))
            visibility = View.GONE
            setPadding(0, dp(8), 0, 0)
        }

        val scanBtn = Button(this).apply {
            text = "Scan QR Code"
            isAllCaps = false
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#FFFAF5"))
            background = rounded("#E05A2B", null, 8)
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setOnClickListener {
                startQrScan()
            }
        }

        val connectBtn = Button(this).apply {
            text = "Connect"
            isAllCaps = false
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#F2EEE8"))
            background = rounded("#2E2B27", "#444039", 8)
            setPadding(dp(14), dp(11), dp(14), dp(11))
            setOnClickListener {
                openUrl(urlInput.text.toString().trim())
            }
        }

        val urlRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(urlInput, LinearLayout.LayoutParams(0, WRAP, 1f).apply { rightMargin = dp(8) })
            addView(connectBtn, LinearLayout.LayoutParams(WRAP, WRAP))
        }

        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor("#34312C"))
        }

        updateStatus = TextView(this).apply {
            text = "App updates verify SHA-256 automatically"
            textSize = 12f
            setTextColor(Color.parseColor("#A8A196"))
            layoutParams = LinearLayout.LayoutParams(0, WRAP, 1f)
        }

        updateBtn = Button(this).apply {
            text = "Check Update"
            isAllCaps = false
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#F2EEE8"))
            background = rounded("#2E2B27", "#444039", 6)
            setPadding(dp(10), dp(7), dp(10), dp(7))
            minHeight = 0
            minimumHeight = 0
            setOnClickListener {
                checkForUpdate(updateStatus, silent = false)
            }
        }

        val updateRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(updateStatus)
            addView(updateBtn, LinearLayout.LayoutParams(WRAP, WRAP).apply { leftMargin = dp(8) })
        }

        card.addView(headerRow)
        card.addView(subtitle)
        card.addView(discoverHeader)
        card.addView(
            detectedList,
            LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(8); bottomMargin = dp(12) }
        )
        card.addView(
            scanBtn,
            LinearLayout.LayoutParams(MATCH, WRAP).apply { bottomMargin = dp(12) }
        )
        card.addView(urlRow)
        card.addView(errorText)
        card.addView(
            divider,
            LinearLayout.LayoutParams(MATCH, dp(1)).apply { topMargin = dp(14); bottomMargin = dp(12) }
        )
        card.addView(updateRow)

        val container = LinearLayout(this).apply {
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(16), dp(16), dp(16))
            addView(
                card,
                LinearLayout.LayoutParams(
                    dp(460).coerceAtMost(resources.displayMetrics.widthPixels - dp(32)),
                    WRAP
                )
            )
        }

        return ScrollView(this).apply {
            isFillViewport = true
            overScrollMode = View.OVER_SCROLL_IF_CONTENT_SCROLLS
            addView(container, FrameLayout.LayoutParams(MATCH, WRAP))
        }
    }

    private fun discoverPcs() {
        if (discovering) return
        discovering = true
        discoverStatus.text = "Searching Wi-Fi for TabKeys PCs..."
        detectedList.removeAllViews()
        thread {
            val found = LinkedHashMap<String, Pair<String, Int>>()
            var sock: DatagramSocket? = null
            try {
                sock = DatagramSocket().apply {
                    broadcast = true
                    soTimeout = 450
                }
                val probe = DISCOVERY_MAGIC.toByteArray(Charsets.UTF_8)
                val targets = LinkedHashSet<InetAddress>()
                targets.add(InetAddress.getByName("255.255.255.255"))
                try {
                    val ifaces = NetworkInterface.getNetworkInterfaces()
                    while (ifaces != null && ifaces.hasMoreElements()) {
                        val ni = ifaces.nextElement()
                        if (!ni.isUp || ni.isLoopback) continue
                        for (ia in ni.interfaceAddresses) {
                            ia.broadcast?.let { targets.add(it) }
                        }
                    }
                } catch (_: Exception) {
                }
                for (t in targets) {
                    try {
                        sock.send(DatagramPacket(probe, probe.size, t, DISCOVERY_PORT))
                    } catch (_: Exception) {
                    }
                }
                val deadline = System.currentTimeMillis() + 1400L
                val buf = ByteArray(512)
                while (System.currentTimeMillis() < deadline && found.size < 8) {
                    val pkt = DatagramPacket(buf, buf.size)
                    try {
                        sock.receive(pkt)
                        val ip = pkt.address?.hostAddress ?: continue
                        val json = JSONObject(String(pkt.data, pkt.offset, pkt.length, Charsets.UTF_8))
                        if (json.optString("app") != "TabKeys") continue
                        val port = json.optInt("port", 8765)
                        if (port !in 1..65535) continue
                        val name = json.optString("name").trim().ifEmpty { "Windows PC" }.take(48)
                        found[ip] = name to port
                    } catch (_: SocketTimeoutException) {
                        continue
                    } catch (_: Exception) {
                        continue
                    }
                }
            } catch (_: Exception) {
            } finally {
                sock?.close()
            }

            runOnUiThread {
                discovering = false
                detectedList.removeAllViews()
                if (found.isEmpty()) {
                    discoverStatus.text = "No PC auto-detected on Wi-Fi yet"
                    return@runOnUiThread
                }
                discoverStatus.text = if (found.size == 1) "Found 1 TabKeys PC:" else "Found ${found.size} TabKeys PCs:"
                for ((ip, info) in found) {
                    val (pcName, port) = info
                    val url = "http://$ip:$port/"
                    val btn = Button(this).apply {
                        text = "$pcName  ·  $ip"
                        isAllCaps = false
                        gravity = Gravity.START or Gravity.CENTER_VERTICAL
                        textSize = 13f
                        typeface = Typeface.DEFAULT_BOLD
                        setTextColor(Color.parseColor("#F2EEE8"))
                        background = rounded("#1C1B19", "#E05A2B", 8)
                        setPadding(dp(12), dp(10), dp(12), dp(10))
                        setOnClickListener {
                            urlInput.setText(url)
                            openUrl(url)
                        }
                    }
                    detectedList.addView(
                        btn,
                        LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(6) }
                    )
                }
            }
        }
    }

    private fun startQrScan() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
            checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.CAMERA), REQ_CAMERA)
            return
        }
        launchQrScanner()
    }

    private fun launchQrScanner() {
        try {
            IntentIntegrator(this).apply {
                setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                setPrompt("Point at the QR code in TabKeys on your PC")
                setBeepEnabled(false)
                setOrientationLocked(false)
                initiateScan()
            }
        } catch (t: Throwable) {
            showConnect("QR scanner failed: ${t.javaClass.simpleName}: ${t.message ?: "unavailable"}")
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        if (requestCode == REQ_CAMERA) {
            if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                launchQrScanner()
            } else {
                showConnect("Camera permission is required to scan the QR code.")
            }
            return
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    }

    private fun parseVersion(tag: String): Triple<Int, Int, Int> {
        val m = Regex("""^v?(\d+)\.(\d+)\.(\d+)""").find(tag.trim()) ?: return Triple(0, 0, 0)
        return Triple(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].toInt())
    }

    private fun isNewer(candidate: String, current: String): Boolean {
        val a = parseVersion(candidate)
        val b = parseVersion(current)
        if (a.first != b.first) return a.first > b.first
        if (a.second != b.second) return a.second > b.second
        return a.third > b.third
    }

    private fun isAllowedGithubUrl(url: String): Boolean {
        val parsed = Uri.parse(url)
        val host = parsed.host?.lowercase() ?: ""
        return parsed.scheme == "https" && (
            host == "github.com" ||
                host == "objects.githubusercontent.com" ||
                host == "release-assets.githubusercontent.com"
            )
    }

    private fun openExternalRelease(url: String) {
        if (isAllowedGithubUrl(url)) {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        }
    }

    private fun checkForUpdate(statusView: TextView, silent: Boolean = false) {
        if (updating) return
        updating = true
        if (!silent) {
            statusView.text = "Checking for updates..."
        }
        thread {
            try {
                val conn = (URL(RELEASES_API).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 6000
                    readTimeout = 6000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "TabKeys-Android/$APP_VERSION")
                }
                val code = conn.responseCode
                if (code in listOf(401, 403, 404)) {
                    runOnUiThread {
                        updating = false
                        if (!silent) {
                            statusView.text = "Private repo — opening Releases..."
                            openExternalRelease(RELEASES_PAGE)
                        }
                    }
                    return@thread
                }
                if (code != 200) {
                    runOnUiThread {
                        updating = false
                        if (!silent) statusView.text = "Update check returned HTTP $code"
                    }
                    return@thread
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val tag = json.optString("tag_name", "")
                val pageUrl = json.optString("html_url", RELEASES_PAGE)
                var apkUrl = ""
                var apkDigest = ""
                val assets = json.optJSONArray("assets")
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val item = assets.getJSONObject(i)
                        if (item.optString("name", "").lowercase().endsWith(".apk")) {
                            apkUrl = item.optString("browser_download_url", "")
                            apkDigest = item.optString("digest", "")
                            break
                        }
                    }
                }
                if (!isNewer(tag, APP_VERSION)) {
                    runOnUiThread {
                        updating = false
                        if (!silent) statusView.text = "Up to date (v$APP_VERSION)"
                    }
                    return@thread
                }
                if (silent) {
                    runOnUiThread {
                        updating = false
                        statusView.text = "Update available: $tag"
                        statusView.setTextColor(Color.parseColor("#E05A2B"))
                        updateBtn.text = "Update $tag"
                        updateBtn.background = rounded("#E05A2B", null, 6)
                        updateBtn.setTextColor(Color.parseColor("#FFFAF5"))
                    }
                    return@thread
                }
                if (apkUrl.isEmpty() || !isAllowedGithubUrl(apkUrl)) {
                    runOnUiThread {
                        updating = false
                        statusView.text = "Found $tag — opening Releases..."
                        openExternalRelease(pageUrl)
                    }
                    return@thread
                }
                downloadAndInstallApk(apkUrl, apkDigest, tag, statusView)
            } catch (e: Exception) {
                runOnUiThread {
                    updating = false
                    if (!silent) statusView.text = "Update check failed: ${e.message ?: "offline"}"
                }
            }
        }
    }

    private fun downloadAndInstallApk(
        apkUrl: String,
        expectedDigest: String,
        tag: String,
        statusView: TextView
    ) {
        val dir = File(cacheDir, "updates").apply { mkdirs() }
        val part = File(dir, "tabkeys-update.apk.part")
        val dest = File(dir, "tabkeys-update.apk")
        part.delete()
        dest.delete()
        runOnUiThread { statusView.text = "Downloading $tag..." }
        try {
            val conn = (URL(apkUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10000
                readTimeout = 30000
                instanceFollowRedirects = true
                setRequestProperty("Accept", "application/octet-stream")
                setRequestProperty("User-Agent", "TabKeys-Android/$APP_VERSION")
            }
            val code = conn.responseCode
            if (code != 200) throw IllegalStateException("Download returned HTTP $code")
            if (!isAllowedGithubUrl(conn.url.toString())) {
                throw SecurityException("Blocked untrusted redirect host.")
            }
            val contentLength = conn.contentLengthLong
            val digest = MessageDigest.getInstance("SHA-256")
            var total = 0L
            var lastPct = -1
            conn.inputStream.use { input ->
                FileOutputStream(part).use { output ->
                    val buf = ByteArray(32 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        total += n
                        if (total > MAX_UPDATE_BYTES) {
                            throw IllegalStateException("APK exceeded 100 MB safety limit.")
                        }
                        digest.update(buf, 0, n)
                        output.write(buf, 0, n)
                        if (contentLength > 0L) {
                            val pct = ((total * 100L) / contentLength).toInt().coerceIn(0, 100)
                            if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                                lastPct = pct
                                runOnUiThread { statusView.text = "Downloading $tag... $pct%" }
                            }
                        }
                    }
                }
            }
            if (expectedDigest.startsWith("sha256:")) {
                val want = expectedDigest.removePrefix("sha256:").trim().lowercase()
                val got = digest.digest().joinToString("") { "%02x".format(it) }
                if (want.isNotEmpty() && got != want) {
                    throw SecurityException("SHA-256 verification failed.")
                }
            }
            if (!part.renameTo(dest)) {
                throw IllegalStateException("Could not save downloaded APK.")
            }
            runOnUiThread {
                updating = false
                launchApkInstaller(dest, statusView)
            }
        } catch (e: Exception) {
            part.delete()
            runOnUiThread {
                updating = false
                statusView.text = "Update failed: ${e.message ?: "download error"}"
            }
        }
    }

    private fun launchApkInstaller(apkFile: File, statusView: TextView) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            pendingInstallApk = apkFile
            pendingStatusView = statusView
            statusView.text = "Allow TabKeys to install updates, then return."
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:$packageName")
            )
            startActivityForResult(permIntent, REQ_INSTALL_PERM)
            return
        }
        try {
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            statusView.text = "Opening installer..."
            startActivity(intent)
        } catch (e: Exception) {
            statusView.text = "Install failed: ${e.message ?: "installer unavailable"}"
        }
    }

    private fun openUrl(raw: String) {
        val candidate = if (raw.startsWith("http://") || raw.startsWith("https://")) raw else "http://$raw"
        val parsed = Uri.parse(candidate)
        val scheme = parsed.scheme?.lowercase()
        if ((scheme != "http" && scheme != "https") || parsed.host.isNullOrBlank()) {
            showConnect("Enter a valid http:// or https:// PC address.")
            return
        }
        errorText.visibility = View.GONE
        val baseUrl = "$scheme://${parsed.host}${if (parsed.port != -1) ":${parsed.port}" else ""}/"
        prefs.edit().putString(KEY_URL, baseUrl).apply()
        connectPanel.visibility = View.GONE
        webView.visibility = View.VISIBLE
        webView.loadUrl(candidate)
        enableImmersive()
    }

    private fun showConnect(message: String? = null) {
        webView.visibility = View.GONE
        connectPanel.visibility = View.VISIBLE
        if (message != null) {
            errorText.text = message
            errorText.visibility = View.VISIBLE
            discoverPcs()
        } else {
            errorText.visibility = View.GONE
        }
        if (!autoCheckedUpdate) {
            autoCheckedUpdate = true
            checkForUpdate(updateStatus, silent = true)
        }
    }

    private fun enableImmersive() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enableImmersive()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_FILE) {
            val cb = fileCallback
            fileCallback = null
            if (cb != null) {
                val results = if (resultCode == RESULT_OK) {
                    val clip = data?.clipData
                    if (clip != null && clip.itemCount > 0) {
                        Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                    } else {
                        data?.data?.let { arrayOf(it) }
                            ?: WebChromeClient.FileChooserParams.parseResult(resultCode, data)
                    }
                } else {
                    null
                }
                cb.onReceiveValue(results)
            }
            return
        }
        if (requestCode == REQ_INSTALL_PERM) {
            val apk = pendingInstallApk
            val sv = pendingStatusView
            pendingInstallApk = null
            pendingStatusView = null
            if (apk != null && sv != null && apk.exists()) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) {
                    launchApkInstaller(apk, sv)
                } else {
                    sv.text = "Install permission not enabled."
                }
            }
            return
        }
        val scanResult = IntentIntegrator.parseActivityResult(requestCode, resultCode, data)
        if (scanResult != null) {
            val contents = scanResult.contents?.trim()
            if (!contents.isNullOrEmpty()) {
                val parsed = Uri.parse(contents)
                val scheme = parsed.scheme?.lowercase()
                if ((scheme == "http" || scheme == "https") && !parsed.host.isNullOrBlank()) {
                    urlInput.setText(contents)
                    openUrl(contents)
                } else {
                    showConnect("Scanned QR is not a valid TabKeys http:// or https:// link.")
                }
            }
            return
        }
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.visibility == View.VISIBLE) {
            val now = System.currentTimeMillis()
            if (now - lastBackPressMs < 2000L) {
                lastBackPressMs = 0L
                showConnect(null)
            } else {
                lastBackPressMs = now
                Toast.makeText(this, "Press Back again to switch PC", Toast.LENGTH_SHORT).show()
            }
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val APP_VERSION = "0.3.9"
        private const val MAX_UPDATE_BYTES = 100L * 1024L * 1024L
        private const val DISCOVERY_PORT = 8766
        private const val DISCOVERY_MAGIC = "TABKEYS_DISCOVER_V1"
        private const val RELEASES_API = "https://api.github.com/repos/thesatyamjain/tabkeys/releases/latest"
        private const val RELEASES_PAGE = "https://github.com/thesatyamjain/tabkeys/releases/latest"
        private const val KEY_URL = "pc_url"
        private const val REQ_FILE = 1001
        private const val REQ_CAMERA = 1002
        private const val REQ_INSTALL_PERM = 1003
        private const val MATCH = FrameLayout.LayoutParams.MATCH_PARENT
        private const val WRAP = FrameLayout.LayoutParams.WRAP_CONTENT
    }
}
