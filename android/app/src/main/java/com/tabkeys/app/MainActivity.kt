package com.tabkeys.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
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
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class MainActivity : Activity() {

    private val prefs by lazy { getSharedPreferences("tabkeys", MODE_PRIVATE) }
    private lateinit var root: FrameLayout
    private lateinit var connectPanel: ScrollView
    private lateinit var urlInput: EditText
    private lateinit var errorText: TextView
    private lateinit var detectedList: LinearLayout
    private lateinit var discoverStatus: TextView
    private lateinit var manualToggle: TextView
    private lateinit var manualSection: LinearLayout
    private lateinit var updateBtn: Button
    private lateinit var updateStatus: TextView
    private lateinit var webView: WebView
    private var scanOverlay: FrameLayout? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var updating = false
    private var discovering = false
    private var autoCheckedUpdate = false
    private var lastBackPressMs = 0L
    private var pendingInstallApk: File? = null
    private var pendingStatusView: TextView? = null
    private var retriedMainFrame = false

    private class TabKeysBridge(
        private val view: View,
        private val onUpdateTrigger: () -> Unit,
    ) {
        @JavascriptInterface
        fun haptic() {
            view.post {
                view.performHapticFeedback(
                    HapticFeedbackConstants.KEYBOARD_TAP,
                    HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING or HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING
                )
            }
        }

        @JavascriptInterface
        fun setBrightness(level: Float) {
            val safe = if (level < 0f) -1f else level.coerceIn(0.05f, 1.0f)
            view.post {
                val act = view.context as? android.app.Activity ?: return@post
                val lp = act.window.attributes
                lp.screenBrightness = safe
                act.window.attributes = lp
            }
        }

        @JavascriptInterface
        fun getAppVersion(): String = APP_VERSION

        @JavascriptInterface
        fun triggerUpdateCheck() {
            view.post { onUpdateTrigger() }
        }
    }

    private val isLightTheme: Boolean
        get() = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
            android.content.res.Configuration.UI_MODE_NIGHT_NO

    private val cBg: String get() = if (isLightTheme) "#E4E0D7" else "#1C1B19"
    private val cSurface: String get() = if (isLightTheme) "#DAD5CA" else "#23211E"
    private val cSurfaceRaised: String get() = if (isLightTheme) "#EFEAE1" else "#292724"
    private val cBorder: String get() = if (isLightTheme) "#C2BBB0" else "#444039"
    private val cInk: String get() = if (isLightTheme) "#1F1D1A" else "#F2EEE8"
    private val cInkDim: String get() = if (isLightTheme) "#5D574E" else "#A8A196"
    private val cAccent: String get() = if (isLightTheme) "#C94A1F" else "#E05A2B"
    private val cAccentInk: String get() = "#FFFAF5"
    private val cDanger: String get() = if (isLightTheme) "#B42D20" else "#F06D5E"
    private val cOk: String get() = if (isLightTheme) "#1F7A38" else "#4CD964"
    private val cRipple: String get() = if (isLightTheme) "#1F000000" else "#28FFFFFF"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor(cBg)
        window.navigationBarColor = Color.parseColor(cBg)
        if (isLightTheme && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(mask, mask)
        }

        root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(cBg))
        }

        webView = WebView(this).apply {
            visibility = View.GONE
            setBackgroundColor(Color.parseColor(cBg))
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
                userAgentString = "$userAgentString TabKeysDevice/${Uri.encode(deviceDisplayName())} TabKeysDisconnect/1"
            }
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
            addJavascriptInterface(
                TabKeysBridge(this) {
                    if (!updating) checkForUpdate(updateStatus, silent = false)
                },
                "TabKeysNative",
            )

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val path = request.url.path ?: return null
                    if (request.method != "GET" || request.url.getQueryParameter("pin") != null) return null
                    val (asset, mime) = when (path) {
                        "/", "/index.html" -> "web/index.html" to "text/html"
                        "/style.css" -> "web/style.css" to "text/css"
                        "/app.js" -> "web/app.js" to "application/javascript"
                        "/glide.js" -> "web/glide.js" to "application/javascript"
                        "/words.js" -> "web/words.js" to "application/javascript"
                        "/icon.svg" -> "web/icon.svg" to "image/svg+xml"
                        "/fonts/cascadia-mono-700.woff2" -> "web/fonts/cascadia-mono-700.woff2" to "font/woff2"
                        else -> return null
                    }
                    return try {
                        val stream = assets.open(asset)
                        WebResourceResponse(mime, "UTF-8", stream)
                    } catch (_: Exception) {
                        null
                    }
                }
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val scheme = request.url.scheme?.lowercase()
                    if (scheme == "tabkeys" && request.url.host == "disconnect") {
                        runOnUiThread {
                            view.loadUrl("about:blank")
                            showConnect(null)
                            discoverPcs()
                        }
                        return true
                    }
                    return scheme != "http" && scheme != "https"
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    super.onPageFinished(view, url)
                    retriedMainFrame = false
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceError
                ) {
                    if (request.isForMainFrame && webView.visibility == View.VISIBLE) {
                        val target = prefs.getString(KEY_URL, "") ?: ""
                        if (!retriedMainFrame && target.isNotEmpty()) {
                            retriedMainFrame = true
                            view.postDelayed({ if (webView.visibility == View.VISIBLE) view.reload() }, 1200)
                            return
                        }
                        retriedMainFrame = false
                        showConnect(null)
                        showScanFeedback(
                            success = false,
                            titleText = "Connection Lost",
                            detailText = "Could not reach your PC.\nCheck Wi-Fi/Bluetooth and that TabKeys is open.",
                            retryLabel = "Retry",
                            doneLabel = "Back",
                            onRetry = { if (target.isNotEmpty()) openUrl(target) else discoverPcs() },
                            onDone = { discoverPcs() }
                        )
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
            // Only auto-open the deck if the saved PC is reachable AND this device still has an active paired session.
            // Otherwise stay on the Connect screen instead of dumping the user onto a bare PIN screen.
            val cookies = android.webkit.CookieManager.getInstance().getCookie(savedUrl.trimEnd('/')).orEmpty()
            if (cookies.isNotEmpty()) {
                discoverStatus.text = "Reconnecting to last PC..."
                thread {
                    val stillPaired = try {
                        val base = savedUrl.trimEnd('/')
                        val conn = (URL("$base/api/session").openConnection() as HttpURLConnection).apply {
                            connectTimeout = 1200
                            readTimeout = 1200
                            setRequestProperty("Cookie", cookies)
                        }
                        val ok = if (conn.responseCode == 200) {
                            val txt = conn.inputStream.bufferedReader().use { it.readText() }
                            org.json.JSONObject(txt).optBoolean("paired", false)
                        } else {
                            false
                        }
                        conn.disconnect()
                        ok
                    } catch (_: Exception) {
                        false
                    }
                    runOnUiThread {
                        if (stillPaired) {
                            openUrl(savedUrl)
                        } else {
                            showConnect(null)
                            discoverPcs()
                        }
                    }
                }
            } else {
                discoverPcs()
            }
            autoCheckedUpdate = true
            checkForUpdate(updateStatus, silent = true)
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

    private fun rounded(fill: String, stroke: String? = null, radiusDp: Int = 10): GradientDrawable =
        GradientDrawable().apply {
            setColor(Color.parseColor(fill))
            cornerRadius = dp(radiusDp).toFloat()
            if (stroke != null) setStroke(dp(1), Color.parseColor(stroke))
        }

    private fun rippled(fill: String, stroke: String? = null, radiusDp: Int = 10, ripple: String = "#33FFFFFF"): RippleDrawable =
        RippleDrawable(ColorStateList.valueOf(Color.parseColor(ripple)), rounded(fill, stroke, radiusDp), rounded("#FFFFFF", null, radiusDp))

    private fun brandLogoView(): View = object : View(this) {
        private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(cInk)
            style = Paint.Style.STROKE
            strokeWidth = dp(2).toFloat()
        }
        private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(cInk)
            style = Paint.Style.FILL
        }
        private val accentPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(cAccent)
            style = Paint.Style.FILL
        }
        private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(cSurfaceRaised)
            style = Paint.Style.FILL
        }

        override fun onDraw(canvas: Canvas) {
            val sx = width / 36f
            val sy = height / 24f
            val outer = RectF(1f * sx, 1f * sy, 35f * sx, 23f * sy)
            canvas.drawRoundRect(outer, 4.5f * sx, 4.5f * sy, bgPaint)
            canvas.drawRoundRect(outer, 4.5f * sx, 4.5f * sy, strokePaint)
            canvas.drawRoundRect(RectF(5f * sx, 6f * sy, 10f * sx, 10f * sy), 1.2f * sx, 1.2f * sy, fillPaint)
            canvas.drawRoundRect(RectF(12f * sx, 6f * sy, 17f * sx, 10f * sy), 1.2f * sx, 1.2f * sy, fillPaint)
            canvas.drawRoundRect(RectF(19f * sx, 6f * sy, 31f * sx, 10f * sy), 1.2f * sx, 1.2f * sy, accentPaint)
            canvas.drawRoundRect(RectF(5f * sx, 13f * sy, 31f * sx, 18f * sy), 1.2f * sx, 1.2f * sy, fillPaint)
        }
    }

    private fun setManualVisible(show: Boolean) {
        manualSection.visibility = if (show) View.VISIBLE else View.GONE
        manualToggle.text = if (show) "Hide manual address" else "Enter address manually"
    }

    private fun buildConnectPanel(): ScrollView {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(cSurface, cBorder, 12)
            setPadding(dp(24), dp(24), dp(24), dp(20))
        }

        val brandRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(brandLogoView(), LinearLayout.LayoutParams(dp(34), dp(23)).apply { rightMargin = dp(10) })
            addView(
                TextView(this@MainActivity).apply {
                    text = "TabKeys"
                    textSize = 23f
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(Color.parseColor(cInk))
                }
            )
        }

        val subtitle = TextView(this).apply {
            text = "Connect to your PC over Wi-Fi, USB, or Bluetooth."
            textSize = 13.5f
            setTextColor(Color.parseColor(cInkDim))
            setPadding(0, dp(8), 0, dp(20))
        }

        val scanBtn = Button(this).apply {
            text = "Scan QR Code"
            isAllCaps = false
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(cAccentInk))
            background = rippled(cAccent, null, 10, "#40FFFFFF")
            setPadding(dp(16), dp(14), dp(16), dp(14))
            stateListAnimator = null
            setOnClickListener { startQrScan() }
        }

        val discoverHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        discoverStatus = TextView(this).apply {
            text = "Searching Wi-Fi for PCs..."
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(cInkDim))
            layoutParams = LinearLayout.LayoutParams(0, WRAP, 1f)
        }

        val findBtn = TextView(this).apply {
            text = "Refresh"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(cInk))
            background = rippled(cSurfaceRaised, cBorder, 6, cRipple)
            setPadding(dp(10), dp(5), dp(10), dp(5))
            setOnClickListener { discoverPcs() }
        }

        discoverHeader.addView(discoverStatus)
        discoverHeader.addView(findBtn)

        detectedList = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        urlInput = EditText(this).apply {
            hint = "192.168.1.42:8765"
            setHintTextColor(Color.parseColor(cInkDim))
            setTextColor(Color.parseColor(cInk))
            typeface = Typeface.MONOSPACE
            textSize = 13f
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_GO
            isSingleLine = true
            background = rounded(cBg, cBorder, 9)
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

        val connectBtn = Button(this).apply {
            text = "Connect"
            isAllCaps = false
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(cInk))
            background = rippled(cSurfaceRaised, cBorder, 9, cRipple)
            setPadding(dp(14), dp(11), dp(14), dp(11))
            stateListAnimator = null
            setOnClickListener { openUrl(urlInput.text.toString().trim()) }
        }

        val urlRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(urlInput, LinearLayout.LayoutParams(0, WRAP, 1f).apply { rightMargin = dp(8) })
            addView(connectBtn, LinearLayout.LayoutParams(WRAP, WRAP))
        }

        manualSection = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            addView(urlRow)
        }

        manualToggle = TextView(this).apply {
            text = "Enter address manually"
            textSize = 12.5f
            setTextColor(Color.parseColor(cInkDim))
            setPadding(dp(2), dp(4), dp(2), dp(4))
            setOnClickListener { setManualVisible(manualSection.visibility != View.VISIBLE) }
        }

        errorText = TextView(this).apply {
            textSize = 12.5f
            setTextColor(Color.parseColor(cDanger))
            visibility = View.GONE
            setPadding(0, dp(10), 0, 0)
        }

        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor(cBorder))
        }

        updateStatus = TextView(this).apply {
            text = "v$APP_VERSION"
            textSize = 12f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor(cInkDim))
            layoutParams = LinearLayout.LayoutParams(0, WRAP, 1f)
        }

        updateBtn = Button(this).apply {
            text = "Check update"
            isAllCaps = false
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(cInk))
            background = rippled(cSurfaceRaised, cBorder, 7, cRipple)
            setPadding(dp(11), dp(7), dp(11), dp(7))
            minHeight = 0
            minimumHeight = 0
            stateListAnimator = null
            setOnClickListener { checkForUpdate(updateStatus, silent = false) }
        }

        val updateRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(updateStatus)
            addView(updateBtn, LinearLayout.LayoutParams(WRAP, WRAP).apply { leftMargin = dp(8) })
        }

        val moreToggle = TextView(this).apply {
            text = "More connection options  ▾"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(cInk))
            background = rippled(cBg, cBorder, 9, cRipple)
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }

        val modeRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            visibility = View.GONE
            val btDirectBtn = Button(this@MainActivity).apply {
                text = "Bluetooth"
                isAllCaps = false
                textSize = 12.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(cInk))
                background = rippled(cSurfaceRaised, cBorder, 8, cRipple)
                setPadding(dp(10), dp(10), dp(10), dp(10))
                stateListAnimator = null
                setOnClickListener { openBluetoothPicker() }
            }
            val nativeLanBtn = Button(this@MainActivity).apply {
                text = "Direct Keyboard"
                isAllCaps = false
                textSize = 12.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(cInk))
                background = rippled(cSurfaceRaised, cBorder, 8, cRipple)
                setPadding(dp(10), dp(10), dp(10), dp(10))
                stateListAnimator = null
                setOnClickListener { openNativeLanDialog() }
            }
            addView(btDirectBtn, LinearLayout.LayoutParams(0, WRAP, 1f).apply { rightMargin = dp(6) })
            addView(nativeLanBtn, LinearLayout.LayoutParams(0, WRAP, 1f).apply { leftMargin = dp(6) })
        }

        moreToggle.setOnClickListener {
            val show = modeRow.visibility != View.VISIBLE
            modeRow.visibility = if (show) View.VISIBLE else View.GONE
            moreToggle.text = if (show) "Hide connection options  ▴" else "More connection options  ▾"
        }

        card.addView(brandRow)
        card.addView(subtitle)
        card.addView(
            scanBtn,
            LinearLayout.LayoutParams(MATCH, WRAP).apply { bottomMargin = dp(18) }
        )
        card.addView(discoverHeader)
        card.addView(
            detectedList,
            LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(8); bottomMargin = dp(10) }
        )
        card.addView(
            manualToggle,
            LinearLayout.LayoutParams(WRAP, WRAP).apply { topMargin = dp(2) }
        )
        card.addView(
            manualSection,
            LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(8) }
        )
        card.addView(
            moreToggle,
            LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(10) }
        )
        card.addView(
            modeRow,
            LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(8) }
        )
        card.addView(errorText)
        card.addView(
            divider,
            LinearLayout.LayoutParams(MATCH, dp(1)).apply { topMargin = dp(18); bottomMargin = dp(12) }
        )
        card.addView(updateRow)

        val container = LinearLayout(this).apply {
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor(cBg))
            setPadding(dp(20), dp(24), dp(20), dp(24))
            addView(
                card,
                LinearLayout.LayoutParams(
                    dp(440).coerceAtMost(resources.displayMetrics.widthPixels - dp(40)),
                    WRAP
                )
            )
        }

        return ScrollView(this).apply {
            isFillViewport = true
            setBackgroundColor(Color.parseColor(cBg))
            overScrollMode = View.OVER_SCROLL_IF_CONTENT_SCROLLS
            addView(container, FrameLayout.LayoutParams(MATCH, WRAP))
        }
    }

    private fun discoverPcs() {
        if (discovering) return
        discovering = true
        discoverStatus.text = "Searching Wi-Fi for PCs..."
        detectedList.removeAllViews()
        thread {
            val found = LinkedHashMap<String, Pair<String, Int>>()
            var sock: DatagramSocket? = null
            try {
                sock = DatagramSocket().apply {
                    broadcast = true
                    soTimeout = 350
                }
                val probe = DISCOVERY_MAGIC.toByteArray(Charsets.UTF_8)
                val targets = LinkedHashSet<InetAddress>()
                targets.add(InetAddress.getByName("255.255.255.255"))
                val localPrefixes = LinkedHashSet<String>()
                try {
                    val ifaces = NetworkInterface.getNetworkInterfaces()
                    while (ifaces != null && ifaces.hasMoreElements()) {
                        val ni = ifaces.nextElement()
                        if (!ni.isUp || ni.isLoopback) continue
                        for (ia in ni.interfaceAddresses) {
                            ia.broadcast?.let { targets.add(it) }
                            val addr = ia.address
                            if (addr is Inet4Address) {
                                val parts = addr.hostAddress?.split(".")
                                if (parts != null && parts.size == 4 && parts[0] != "169") {
                                    localPrefixes.add("${parts[0]}.${parts[1]}.${parts[2]}.")
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                }

                // Send 3 UDP probe bursts so Wi-Fi power-save doesn't swallow a single packet.
                val start = System.currentTimeMillis()
                val sendTimes = longArrayOf(0L, 400L, 900L)
                var sentIdx = 0
                val deadline = start + 2200L
                val buf = ByteArray(512)
                while (System.currentTimeMillis() < deadline && found.size < 8) {
                    val elapsed = System.currentTimeMillis() - start
                    if (sentIdx < sendTimes.size && elapsed >= sendTimes[sentIdx]) {
                        for (t in targets) {
                            try {
                                sock.send(DatagramPacket(probe, probe.size, t, DISCOVERY_PORT))
                            } catch (_: Exception) {
                            }
                        }
                        sentIdx++
                    }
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

                // Fallback when router/Firewall drops UDP 8766: fast parallel TCP 8765 /api/health scan.
                if (found.isEmpty() && localPrefixes.isNotEmpty()) {
                    runOnUiThread { discoverStatus.text = "Scanning subnet for TabKeys PCs..." }
                    val hits = ConcurrentHashMap<String, Pair<String, Int>>()
                    val pool = Executors.newFixedThreadPool(24)
                    for (prefix in localPrefixes.take(2)) {
                        for (host in 1..254) {
                            val ip = "$prefix$host"
                            pool.submit {
                                try {
                                    Socket().use { s ->
                                        s.connect(InetSocketAddress(ip, 8765), 180)
                                    }
                                    val conn = (URL("http://$ip:8765/api/health").openConnection() as HttpURLConnection).apply {
                                        connectTimeout = 450
                                        readTimeout = 450
                                    }
                                    if (conn.responseCode == 200) {
                                        val body = conn.inputStream.bufferedReader().use { it.readText() }
                                        if (JSONObject(body).optBoolean("ok", false)) {
                                            hits[ip] = "TabKeys PC" to 8765
                                        }
                                    }
                                    conn.disconnect()
                                } catch (_: Exception) {
                                }
                            }
                        }
                    }
                    pool.shutdown()
                    pool.awaitTermination(3500, TimeUnit.MILLISECONDS)
                    found.putAll(hits)
                }
            } catch (_: Exception) {
            } finally {
                sock?.close()
            }

            runOnUiThread {
                discovering = false
                detectedList.removeAllViews()
                if (found.isEmpty()) {
                    discoverStatus.text = "No PCs found on Wi-Fi"
                    setManualVisible(true)
                    return@runOnUiThread
                }
                discoverStatus.text = if (found.size == 1) "Nearby PC" else "Nearby PCs (${found.size})"
                for ((ip, info) in found) {
                    val (pcName, port) = info
                    val url = "http://$ip:$port/"
                    val row = LinearLayout(this).apply {
                        orientation = LinearLayout.HORIZONTAL
                        gravity = Gravity.CENTER_VERTICAL
                        background = rippled(cSurfaceRaised, cBorder, 10, cRipple)
                        setPadding(dp(14), dp(12), dp(14), dp(12))
                        isClickable = true
                        isFocusable = true
                        setOnClickListener {
                            urlInput.setText(url)
                            openUrl(url)
                        }
                    }
                    val dot = View(this).apply {
                        background = rounded(cOk, null, 4)
                    }
                    val labels = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        addView(
                            TextView(this@MainActivity).apply {
                                text = pcName
                                textSize = 14f
                                typeface = Typeface.DEFAULT_BOLD
                                setTextColor(Color.parseColor(cInk))
                            }
                        )
                        addView(
                            TextView(this@MainActivity).apply {
                                text = "$ip:$port"
                                textSize = 11.5f
                                typeface = Typeface.MONOSPACE
                                setTextColor(Color.parseColor(cInkDim))
                            }
                        )
                    }
                    val chevron = TextView(this).apply {
                        text = "›"
                        textSize = 20f
                        setTextColor(Color.parseColor(cInkDim))
                    }
                    row.addView(dot, LinearLayout.LayoutParams(dp(8), dp(8)).apply { rightMargin = dp(12) })
                    row.addView(labels, LinearLayout.LayoutParams(0, WRAP, 1f))
                    row.addView(chevron)
                    detectedList.addView(
                        row,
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
                setCaptureActivity(ScannerActivity::class.java)
                setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                setPrompt("Point at the QR code in TabKeys on your PC")
                setBeepEnabled(false)
                setOrientationLocked(false)
                initiateScan()
            }
        } catch (t: Throwable) {
            showScanFeedback(
                success = false,
                titleText = "Scanner Unavailable",
                detailText = "${t.javaClass.simpleName}: ${t.message ?: "Could not open camera."}",
                retryLabel = "Try Again",
                doneLabel = "Back",
                onRetry = { launchQrScanner() }
            )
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
                showScanFeedback(
                    success = false,
                    titleText = "Camera Permission Needed",
                    detailText = "Allow camera access to scan the QR code on your PC.",
                    retryLabel = "Try Again",
                    doneLabel = "Back",
                    onRetry = { startQrScan() }
                )
            }
            return
        }
        if (requestCode == REQ_BT_PERM) {
            if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                openBluetoothPicker()
            } else {
                showScanFeedback(
                    success = false,
                    titleText = "Bluetooth Permission Needed",
                    detailText = "Allow Nearby Devices access to connect directly over Bluetooth.",
                    retryLabel = "Try Again",
                    doneLabel = "Back",
                    onRetry = { openBluetoothPicker() },
                    onDone = {}
                )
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
                        if (!silent) {
                            statusView.text = "Up to date (v$APP_VERSION)"
                            showScanFeedback(
                                success = true,
                                titleText = "Up to Date",
                                detailText = "TabKeys v$APP_VERSION is the latest version."
                            )
                        }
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
                    if (!silent) {
                        val msg = friendlyNetError(e)
                        statusView.text = msg
                        showScanFeedback(
                            success = false,
                            titleText = "Update Check Failed",
                            detailText = msg,
                            retryLabel = "Retry",
                            doneLabel = "Close",
                            onRetry = { checkForUpdate(statusView, silent = false) }
                        )
                    }
                }
            }
        }
    }

    private fun friendlyNetError(e: Exception): String {
        val raw = e.message.orEmpty().lowercase()
        return when {
            e is java.net.UnknownHostException || "unable to resolve host" in raw ->
                "No internet connection. Check your Wi-Fi or mobile data and try again."
            e is java.net.SocketTimeoutException || "timed out" in raw ->
                "Connection timed out. Check your internet and try again."
            e is javax.net.ssl.SSLException ->
                "Secure connection failed. Check your date & time and try again."
            "http 403" in raw || "http 429" in raw ->
                "GitHub rate limit reached. Try again in a few minutes."
            e is java.net.ConnectException || "unreachable" in raw || "reset" in raw ->
                "Couldn't reach GitHub. Check your connection and try again."
            else -> "Could not reach GitHub Releases. Try again shortly."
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
            val want = if (expectedDigest.startsWith("sha256:")) {
                expectedDigest.removePrefix("sha256:").trim().lowercase()
            } else {
                ""
            }
            if (!want.matches(Regex("^[0-9a-f]{64}$"))) {
                throw SecurityException("Missing or invalid SHA-256 digest in release metadata.")
            }
            val got = digest.digest().joinToString("") { "%02x".format(it) }
            if (got != want) {
                throw SecurityException("SHA-256 verification failed.")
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
                val msg = e.message ?: "download error"
                statusView.text = "Update failed: $msg"
                showScanFeedback(
                    success = false,
                    titleText = "Update Failed",
                    detailText = msg,
                    retryLabel = "Retry",
                    doneLabel = "Close",
                    onRetry = { checkForUpdate(statusView, silent = false) }
                )
            }
        }
    }

    private fun launchApkInstaller(apkFile: File, statusView: TextView) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            pendingInstallApk = apkFile
            pendingStatusView = statusView
            statusView.text = "Allow TabKeys to install updates, then return."
            showScanFeedback(
                success = false,
                titleText = "Install Permission Needed",
                detailText = "Enable \"Install unknown apps\" for TabKeys, then press Back to finish updating.",
                retryLabel = "Open Settings",
                doneLabel = "Cancel",
                onRetry = {
                    val permIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:$packageName")
                    )
                    startActivityForResult(permIntent, REQ_INSTALL_PERM)
                }
            )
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
            val msg = e.message ?: "installer unavailable"
            statusView.text = "Install failed: $msg"
            showScanFeedback(
                success = false,
                titleText = "Install Failed",
                detailText = msg,
                retryLabel = "Retry",
                doneLabel = "Close",
                onRetry = { launchApkInstaller(apkFile, statusView) }
            )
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
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        webView.loadUrl(candidate)
        enableImmersive()
    }

    private fun showConnect(message: String? = null) {
        webView.visibility = View.GONE
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        connectPanel.visibility = View.VISIBLE
        if (message != null) {
            errorText.text = message
            errorText.visibility = View.VISIBLE
            setManualVisible(true)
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

    private fun statusGlyphView(success: Boolean): View = object : View(this) {
        private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(if (success) "#4CD964" else "#F06D5E")
            style = Paint.Style.STROKE
            strokeWidth = dp(4).toFloat()
        }
        private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(if (success) "#244CD964" else "#24F06D5E")
            style = Paint.Style.FILL
        }
        private val markPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(if (success) "#4CD964" else "#F06D5E")
            style = Paint.Style.STROKE
            strokeWidth = dp(4).toFloat()
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
        }

        override fun onDraw(canvas: Canvas) {
            val cx = width / 2f
            val cy = height / 2f
            val r = (width.coerceAtMost(height) / 2f) - dp(4)
            canvas.drawCircle(cx, cy, r, fillPaint)
            canvas.drawCircle(cx, cy, r, ringPaint)
            if (success) {
                canvas.drawLine(cx - r * 0.38f, cy + r * 0.02f, cx - r * 0.1f, cy + r * 0.32f, markPaint)
                canvas.drawLine(cx - r * 0.1f, cy + r * 0.32f, cx + r * 0.42f, cy - r * 0.28f, markPaint)
            } else {
                val d = r * 0.32f
                canvas.drawLine(cx - d, cy - d, cx + d, cy + d, markPaint)
                canvas.drawLine(cx + d, cy - d, cx - d, cy + d, markPaint)
            }
        }
    }

    private fun hideScanOverlay() {
        scanOverlay?.let {
            root.removeView(it)
            scanOverlay = null
        }
    }

    private fun showScanFeedback(
        success: Boolean,
        titleText: String,
        detailText: String,
        retryLabel: String = "Scan Again",
        doneLabel: String = "Back",
        onRetry: (() -> Unit)? = null,
        onDone: (() -> Unit)? = null
    ) {
        hideScanOverlay()
        val overlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#E6141311"))
            isClickable = true
            isFocusable = true
        }
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            background = rounded("#22201D", if (success) "#4CD964" else "#F06D5E", 16)
            setPadding(dp(26), dp(28), dp(26), dp(24))
        }
        val glyph = statusGlyphView(success)
        val heading = TextView(this).apply {
            text = titleText
            textSize = 21f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#F2EEE8"))
            gravity = Gravity.CENTER
            setPadding(0, dp(16), 0, dp(6))
        }
        val detail = TextView(this).apply {
            text = detailText
            textSize = 13.5f
            typeface = if (success) Typeface.MONOSPACE else Typeface.DEFAULT
            setTextColor(Color.parseColor("#A8A196"))
            gravity = Gravity.CENTER
        }
        card.addView(glyph, LinearLayout.LayoutParams(dp(68), dp(68)))
        card.addView(heading)
        card.addView(detail)

        if (!success) {
            val actions = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
            }
            val backBtn = Button(this).apply {
                text = doneLabel
                isAllCaps = false
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#F2EEE8"))
                background = rippled("#2C2925", "#3E3A34", 9, "#28FFFFFF")
                setPadding(dp(18), dp(11), dp(18), dp(11))
                stateListAnimator = null
                setOnClickListener {
                    hideScanOverlay()
                    onDone?.invoke()
                }
            }
            val retryBtn = Button(this).apply {
                text = retryLabel
                isAllCaps = false
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#FFFAF5"))
                background = rippled("#E05A2B", null, 9, "#40FFFFFF")
                setPadding(dp(18), dp(11), dp(18), dp(11))
                stateListAnimator = null
                setOnClickListener {
                    hideScanOverlay()
                    onRetry?.invoke()
                }
            }
            actions.addView(backBtn, LinearLayout.LayoutParams(0, WRAP, 1f).apply { rightMargin = dp(8) })
            actions.addView(retryBtn, LinearLayout.LayoutParams(0, WRAP, 1f))
            card.addView(actions, LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(20) })
        }

        val cardWidth = dp(340).coerceAtMost(resources.displayMetrics.widthPixels - dp(40))
        overlay.addView(card, FrameLayout.LayoutParams(cardWidth, WRAP, Gravity.CENTER))
        root.addView(overlay, FrameLayout.LayoutParams(MATCH, MATCH))
        scanOverlay = overlay
        overlay.performHapticFeedback(
            if (success) HapticFeedbackConstants.VIRTUAL_KEY else HapticFeedbackConstants.LONG_PRESS
        )

        if (success) {
            overlay.postDelayed({
                if (scanOverlay === overlay) {
                    hideScanOverlay()
                    onDone?.invoke()
                }
            }, 800L)
            overlay.setOnClickListener {
                hideScanOverlay()
                onDone?.invoke()
            }
        }
    }

    private fun handleScannedQr(contents: String) {
        val parsed = Uri.parse(contents)
        val scheme = parsed.scheme?.lowercase()
        val host = parsed.host
        if ((scheme != "http" && scheme != "https") || host.isNullOrBlank()) {
            showScanFeedback(
                success = false,
                titleText = "Invalid QR Code",
                detailText = "This QR is not a TabKeys pairing link.",
                onRetry = { startQrScan() },
                onDone = { showConnect(null) }
            )
            return
        }
        val port = if (parsed.port != -1) parsed.port else 8765
        val base = "$scheme://$host:$port"
        urlInput.setText(contents)
        discoverStatus.text = "Verifying $host:$port..."
        thread {
            val reachable = try {
                val conn = (URL("$base/api/health").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 1500
                    readTimeout = 1500
                }
                val ok = conn.responseCode == 200
                conn.disconnect()
                ok
            } catch (_: Exception) {
                false
            }
            runOnUiThread {
                if (reachable) {
                    showScanFeedback(
                        success = true,
                        titleText = "QR Verified",
                        detailText = "$host:$port",
                        onDone = { openUrl(contents) }
                    )
                } else {
                    showScanFeedback(
                        success = false,
                        titleText = "PC Unreachable",
                        detailText = "Could not reach $host:$port.\nCheck Wi-Fi and that TabKeys is open on your PC.",
                        onRetry = { startQrScan() },
                        onDone = { showConnect("Could not reach $host:$port.") }
                    )
                }
            }
        }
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
                handleScannedQr(contents)
            }
            return
        }
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (scanOverlay != null) {
            hideScanOverlay()
            return
        }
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

    override fun onResume() {
        super.onResume()
        if (webView.visibility == View.VISIBLE) {
            webView.evaluateJavascript("window.dispatchEvent(new Event('online'))", null)
        }
    }

    private fun createThemedDialog(
        title: String,
        subtitle: String?,
        body: View,
        primaryLabel: String? = null,
        onPrimary: (() -> Boolean)? = null,
    ): AlertDialog {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded("#181715", "#35322D", 16)
            setPadding(dp(20), dp(18), dp(20), dp(16))
        }
        card.addView(TextView(this).apply {
            text = title
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#F2EEE8"))
        })
        if (!subtitle.isNullOrBlank()) {
            card.addView(TextView(this).apply {
                text = subtitle
                textSize = 12.5f
                setTextColor(Color.parseColor("#9C9589"))
                setPadding(0, dp(3), 0, 0)
            })
        }
        card.addView(
            body,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(14) }
        )

        val dialog = AlertDialog.Builder(this)
            .setView(card)
            .create()
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Color.TRANSPARENT))

        val actions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
            setPadding(0, dp(16), 0, 0)
        }
        val cancelBtn = TextView(this).apply {
            text = "Cancel"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#D8D1C7"))
            background = rippled("#23211D", "#35322D", 9, "#33FFFFFF")
            setPadding(dp(16), dp(9), dp(16), dp(9))
            setOnClickListener { dialog.dismiss() }
        }
        actions.addView(cancelBtn)
        if (primaryLabel != null && onPrimary != null) {
            val okBtn = TextView(this).apply {
                text = primaryLabel
                textSize = 13f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(Color.parseColor("#FFFAF5"))
                background = rippled("#E05A2B", null, 9, "#44FFFFFF")
                setPadding(dp(18), dp(9), dp(18), dp(9))
                setOnClickListener {
                    if (onPrimary()) dialog.dismiss()
                }
            }
            actions.addView(
                okBtn,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { leftMargin = dp(8) }
            )
        }
        card.addView(actions)
        return dialog
    }

    private fun themedInput(hintText: String, initial: String, type: Int): EditText =
        EditText(this).apply {
            hint = hintText
            setText(initial)
            inputType = type
            isSingleLine = true
            textSize = 14f
            setTextColor(Color.parseColor("#F2EEE8"))
            setHintTextColor(Color.parseColor("#6E6960"))
            background = rounded("#141311", "#35322D", 10)
            setPadding(dp(14), dp(11), dp(14), dp(11))
        }

    private fun themedChoiceRow(title: String, meta: String?, onClick: () -> Unit): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rippled("#23211D", "#35322D", 10, "#28FFFFFF")
            setPadding(dp(14), dp(11), dp(14), dp(11))
            isClickable = true
            isFocusable = true
            addView(TextView(this@MainActivity).apply {
                text = title
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#F2EEE8"))
            })
            if (!meta.isNullOrBlank()) {
                addView(TextView(this@MainActivity).apply {
                    text = meta
                    textSize = 11.5f
                    typeface = Typeface.MONOSPACE
                    setTextColor(Color.parseColor("#9C9589"))
                    setPadding(0, dp(2), 0, 0)
                })
            }
            setOnClickListener { onClick() }
        }

    @SuppressLint("MissingPermission")
    private fun openBluetoothPicker() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT), REQ_BT_PERM)
            return
        }
        val adapter = BluetoothAdapter.getDefaultAdapter()
        if (adapter == null || !adapter.isEnabled) {
            showScanFeedback(false, "Bluetooth Off", "Turn on Bluetooth and pair with your PC first.")
            return
        }
        val paired = adapter.bondedDevices?.toList().orEmpty()
        if (paired.isEmpty()) {
            showScanFeedback(false, "No Paired PCs", "Pair your tablet with your PC in Android Bluetooth settings first.")
            return
        }
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        var picker: AlertDialog? = null
        paired.forEachIndexed { idx, dev ->
            val row = themedChoiceRow(dev.name ?: "Device", dev.address) {
                picker?.dismiss()
                val modes = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                var modeDialog: AlertDialog? = null
                val hidRow = themedChoiceRow(
                    "HID Keyboard (Lock Screen)",
                    "No PIN · works on Windows lock screen"
                ) {
                    modeDialog?.dismiss()
                    startActivity(
                        Intent(this, NativeKeyboardActivity::class.java).apply {
                            putExtra(NativeKeyboardActivity.EXTRA_MODE, "hid")
                            putExtra(NativeKeyboardActivity.EXTRA_BT_MAC, dev.address)
                        }
                    )
                }
                val rfcommRow = themedChoiceRow(
                    "Bluetooth with PC App",
                    "Uses TabKeys PC app + 6-digit PIN"
                ) {
                    modeDialog?.dismiss()
                    promptChannelAndPin(dev.address, dev.name ?: "PC")
                }
                modes.addView(hidRow)
                modes.addView(
                    rfcommRow,
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { topMargin = dp(8) }
                )
                modeDialog = createThemedDialog(dev.name ?: "PC", "Choose Bluetooth mode", modes)
                modeDialog.show()
            }
            list.addView(
                row,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { if (idx > 0) topMargin = dp(8) }
            )
        }
        picker = createThemedDialog("Pick Paired PC", "Select your paired Windows PC", list)
        picker.show()
    }

    private fun promptChannelAndPin(mac: String, name: String) {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val chInput = themedInput("RFCOMM channel (e.g. 4)", "4", InputType.TYPE_CLASS_NUMBER)
        val pinInput = themedInput("6-digit PIN from PC", "", InputType.TYPE_CLASS_NUMBER)
        box.addView(chInput)
        box.addView(
            pinInput,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10) }
        )
        createThemedDialog("Connect to $name", "Bluetooth RFCOMM", box, "Connect") {
            val ch = chInput.text.toString().toIntOrNull() ?: 4
            val pin = pinInput.text.toString().trim()
            if (pin.length != 6) {
                showScanFeedback(false, "Invalid PIN", "Enter the 6-digit PIN shown on your PC.")
                return@createThemedDialog true
            }
            startActivity(
                Intent(this, NativeKeyboardActivity::class.java).apply {
                    putExtra(NativeKeyboardActivity.EXTRA_MODE, "bt")
                    putExtra(NativeKeyboardActivity.EXTRA_BT_MAC, mac)
                    putExtra(NativeKeyboardActivity.EXTRA_BT_CH, ch)
                    putExtra(NativeKeyboardActivity.EXTRA_PIN, pin)
                }
            )
            true
        }.show()
    }

    private fun openNativeLanDialog() {
        val saved = prefs.getString(KEY_URL, "")?.substringBefore("/?").orEmpty()
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val hostInput = themedInput(
            "http://192.168.1.33:8765",
            if (saved.isNotEmpty()) saved else urlInput.text.toString().trim(),
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        )
        val pinInput = themedInput("6-digit PIN from PC", "", InputType.TYPE_CLASS_NUMBER)
        box.addView(hostInput)
        box.addView(
            pinInput,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10) }
        )
        createThemedDialog("Direct Keyboard", "Lightweight mode without WebView", box, "Connect") {
            val raw = hostInput.text.toString().trim()
            val url = if (raw.startsWith("http://") || raw.startsWith("https://")) raw else "http://$raw"
            val pin = pinInput.text.toString().trim()
            if (pin.length != 6) {
                showScanFeedback(false, "Invalid PIN", "Enter the 6-digit PIN shown on your PC.")
                return@createThemedDialog true
            }
            prefs.edit().putString(KEY_URL, url).apply()
            startActivity(
                Intent(this, NativeKeyboardActivity::class.java).apply {
                    putExtra(NativeKeyboardActivity.EXTRA_MODE, "http")
                    putExtra(NativeKeyboardActivity.EXTRA_URL, url)
                    putExtra(NativeKeyboardActivity.EXTRA_PIN, pin)
                }
            )
            true
        }.show()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val APP_VERSION = "0.7.42"
        private const val MAX_UPDATE_BYTES = 100L * 1024L * 1024L
        private const val DISCOVERY_PORT = 8766
        private const val DISCOVERY_MAGIC = "TABKEYS_DISCOVER_V1"
        private const val RELEASES_API = "https://api.github.com/repos/thesatyamjain/tabkeys/releases/latest"
        private const val RELEASES_PAGE = "https://github.com/thesatyamjain/tabkeys/releases/latest"
        private const val KEY_URL = "pc_url"
        private const val REQ_FILE = 1001
        private const val REQ_CAMERA = 1002
        private const val REQ_INSTALL_PERM = 1003
        private const val REQ_BT_PERM = 1004
        private const val MATCH = FrameLayout.LayoutParams.MATCH_PARENT
        private const val WRAP = FrameLayout.LayoutParams.WRAP_CONTENT
    }
}
