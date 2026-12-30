package com.tabkeys.app

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

/**
 * Zero-WebView native Kotlin keyboard/trackpad/numpad activity.
 * Works identically over direct Bluetooth RFCOMM (no Wi-Fi/tethering) or LAN HTTP.
 */
class NativeKeyboardActivity : Activity() {

    private val transport = TabKeysTransport()
    private val stickyMods = mutableSetOf<String>()
    private val lockedMods = mutableSetOf<String>()
    private val modViews = mutableMapOf<String, TextView>()
    private lateinit var statusView: TextView
    private lateinit var keysPane: LinearLayout
    private lateinit var padPane: LinearLayout
    private lateinit var numPane: LinearLayout
    private lateinit var tabKeys: TextView
    private lateinit var tabPad: TextView
    private lateinit var tabNum: TextView

    private val bg = Color.parseColor("#181715")
    private val surface = Color.parseColor("#211F1C")
    private val cap = Color.parseColor("#35322D")
    private val capMod = Color.parseColor("#262420")
    private val border = Color.parseColor("#444039")
    private val ink = Color.parseColor("#F2EEE8")
    private val dim = Color.parseColor("#A39B8E")
    private val accent = Color.parseColor("#E05A2B")
    private val ok = Color.parseColor("#4CD964")
    private val danger = Color.parseColor("#F06D5E")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = bg
        window.navigationBarColor = bg

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bg)
            setPadding(dp(8), dp(6), dp(8), dp(8))
        }

        // Top bar
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(4), dp(2), dp(4), dp(6))
        }
        val title = TextView(this).apply {
            text = "TabKeys"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(ink)
            setPadding(0, 0, dp(10), 0)
        }
        tabKeys = makeTab("Keys") { showPane("keys") }
        tabPad = makeTab("Pad") { showPane("pad") }
        tabNum = makeTab("Num") { showPane("num") }

        statusView = TextView(this).apply {
            text = "Connecting..."
            textSize = 12f
            typeface = Typeface.MONOSPACE
            setTextColor(dim)
            gravity = Gravity.END
            layoutParams = LinearLayout.LayoutParams(0, WRAP, 1f).apply { rightMargin = dp(8) }
        }
        val exitBtn = makeTab("Exit") {
            transport.releaseAll()
            transport.disconnect()
            finish()
        }.apply {
            setTextColor(danger)
            background = rounded(Color.parseColor("#34211E"), Color.parseColor("#5C332D"), 6)
        }
        bar.addView(title)
        bar.addView(tabKeys)
        bar.addView(tabPad)
        bar.addView(tabNum)
        bar.addView(statusView)
        bar.addView(exitBtn)
        root.addView(bar, LinearLayout.LayoutParams(MATCH, WRAP))

        val body = FrameLayout(this)
        keysPane = buildKeysPane()
        padPane = buildPadPane()
        numPane = buildNumPane()
        body.addView(keysPane, FrameLayout.LayoutParams(MATCH, MATCH))
        body.addView(padPane, FrameLayout.LayoutParams(MATCH, MATCH))
        body.addView(numPane, FrameLayout.LayoutParams(MATCH, MATCH))
        root.addView(body, LinearLayout.LayoutParams(MATCH, 0, 1f))

        setContentView(root)
        enableImmersive()
        showPane("keys")

        transport.onStatus = { connected, label ->
            runOnUiThread {
                statusView.text = label
                statusView.setTextColor(if (connected) ok else dim)
            }
        }
        transport.onError = { msg ->
            runOnUiThread {
                statusView.text = msg
                statusView.setTextColor(danger)
            }
        }

        val devName = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
        val mode = intent.getStringExtra(EXTRA_MODE) ?: "http"
        val pin = intent.getStringExtra(EXTRA_PIN) ?: ""
        when (mode) {
            "hid" -> {
                val mac = intent.getStringExtra(EXTRA_BT_MAC) ?: ""
                transport.connectHid(this, mac)
            }
            "bt" -> {
                val mac = intent.getStringExtra(EXTRA_BT_MAC) ?: ""
                val ch = intent.getIntExtra(EXTRA_BT_CH, 4)
                transport.connectBluetooth(mac, ch, pin, devName)
            }
            else -> {
                val url = intent.getStringExtra(EXTRA_URL) ?: ""
                transport.connectHttp(url, pin, devName)
            }
        }
    }

    override fun onPause() {
        super.onPause()
        stickyMods.clear()
        lockedMods.clear()
        updateModStyles()
        transport.releaseAll()
    }

    override fun onDestroy() {
        super.onDestroy()
        transport.disconnect()
    }

    private fun showPane(name: String) {
        keysPane.visibility = if (name == "keys") View.VISIBLE else View.GONE
        padPane.visibility = if (name == "pad") View.VISIBLE else View.GONE
        numPane.visibility = if (name == "num") View.VISIBLE else View.GONE
        for ((tab, active) in listOf(tabKeys to (name == "keys"), tabPad to (name == "pad"), tabNum to (name == "num"))) {
            tab.background = rounded(if (active) accent else capMod, if (active) accent else border, 6)
            tab.setTextColor(if (active) Color.parseColor("#FFFAF5") else ink)
        }
    }

    private fun buildKeysPane(): LinearLayout {
        val pane = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val rows = listOf(
            listOf(k("esc", "Escape", 1.2f, true), k("1", "1"), k("2", "2"), k("3", "3"), k("4", "4"), k("5", "5"), k("6", "6"), k("7", "7"), k("8", "8"), k("9", "9"), k("0", "0"), k("-", "Minus"), k("=", "Equal"), k("del", "Backspace", 1.6f, true)),
            listOf(k("tab", "Tab", 1.4f, true), k("Q", "Q"), k("W", "W"), k("E", "E"), k("R", "R"), k("T", "T"), k("Y", "Y"), k("U", "U"), k("I", "I"), k("O", "O"), k("P", "P"), k("[", "BracketLeft"), k("]", "BracketRight"), k("\\", "Backslash", 1.2f)),
            listOf(k("caps", "CapsLock", 1.6f, true), k("A", "A"), k("S", "S"), k("D", "D"), k("F", "F"), k("G", "G"), k("H", "H"), k("J", "J"), k("K", "K"), k("L", "L"), k(";", "Semicolon"), k("'", "Quote"), k("return", "Enter", 1.8f, true, isAccent = true)),
            listOf(mod("shift", 1.9f), k("Z", "Z"), k("X", "X"), k("C", "C"), k("V", "V"), k("B", "B"), k("N", "N"), k("M", "M"), k(",", "Comma"), k(".", "Period"), k("/", "Slash"), k("↑", "ArrowUp", 1.0f, true), k("Del", "Delete", 1.2f, true)),
            listOf(mod("ctrl", 1.3f), mod("win", 1.1f), mod("alt", 1.1f), k("space", "Space", 4.6f), k("←", "ArrowLeft", 1.0f, true), k("↓", "ArrowDown", 1.0f, true), k("→", "ArrowRight", 1.0f, true)),
        )
        for (row in rows) {
            val line = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            for (spec in row) {
                val view = TextView(this).apply {
                    text = spec.label
                    textSize = if (spec.label.length > 2) 12f else 15f
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    setTextColor(if (spec.isAccent) Color.parseColor("#FFFAF5") else ink)
                    background = rippled(
                        when {
                            spec.isAccent -> accent
                            spec.isMod -> capMod
                            else -> cap
                        },
                        if (spec.isAccent) accent else border,
                        7,
                        "#35FFFFFF"
                    )
                    setOnClickListener { v ->
                        haptic(v)
                        if (spec.modName != null) {
                            toggleMod(spec.modName)
                        } else {
                            sendKey(spec.code)
                        }
                    }
                }
                if (spec.modName != null) {
                    modViews[spec.modName] = view
                }
                line.addView(view, LinearLayout.LayoutParams(0, MATCH, spec.weight).apply {
                    setMargins(dp(2), dp(2), dp(2), dp(2))
                })
            }
            pane.addView(line, LinearLayout.LayoutParams(MATCH, 0, 1f))
        }
        return pane
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun buildPadPane(): LinearLayout {
        val pane = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val surfaceView = TextView(this).apply {
            text = "Drag to move  ·  Tap click  ·  2-finger scroll"
            textSize = 13f
            setTextColor(dim)
            gravity = Gravity.CENTER
            background = rounded(surface, border, 10)
        }
        var lastX = 0f
        var lastY = 0f
        var moved = false
        var maxPointers = 1
        surfaceView.setOnTouchListener { v, ev ->
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    lastX = ev.x; lastY = ev.y; moved = false; maxPointers = 1
                    true
                }
                MotionEvent.ACTION_POINTER_DOWN -> {
                    maxPointers = maxOf(maxPointers, ev.pointerCount)
                    lastX = ev.getX(0); lastY = ev.getY(0)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = ((ev.x - lastX) * 1.4f).roundToInt().coerceIn(-120, 120)
                    val dy = ((ev.y - lastY) * 1.4f).roundToInt().coerceIn(-120, 120)
                    if (dx != 0 || dy != 0) {
                        moved = true
                        if (ev.pointerCount >= 2) {
                            transport.send(JSONObject().put("type", "mouse_scroll").put("dy", (-dy * 3).coerceIn(-400, 400)))
                        } else {
                            transport.send(JSONObject().put("type", "mouse_move").put("dx", dx).put("dy", dy))
                        }
                        lastX = ev.x; lastY = ev.y
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved) {
                        haptic(v)
                        val btn = if (maxPointers >= 2) "right" else "left"
                        transport.send(JSONObject().put("type", "mouse_click").put("button", btn))
                    }
                    true
                }
                else -> false
            }
        }
        pane.addView(surfaceView, LinearLayout.LayoutParams(MATCH, 0, 1f).apply { bottomMargin = dp(8) })

        val shortcuts = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val items = listOf(
            "Undo" to ("Z" to listOf("ctrl")),
            "Copy" to ("C" to listOf("ctrl")),
            "Cut" to ("X" to listOf("ctrl")),
            "Paste" to ("V" to listOf("ctrl")),
            "Alt+Tab" to ("Tab" to listOf("alt")),
        )
        for ((lbl, pair) in items) {
            val b = Button(this).apply {
                text = lbl
                isAllCaps = false
                textSize = 13f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(ink)
                background = rippled(capMod, border, 7, "#30FFFFFF")
                stateListAnimator = null
                setOnClickListener { v ->
                    haptic(v)
                    val mods = JSONArray()
                    pair.second.forEach { mods.put(it) }
                    transport.send(JSONObject().put("type", "key").put("code", pair.first).put("mods", mods))
                }
            }
            shortcuts.addView(b, LinearLayout.LayoutParams(0, dp(46), 1f).apply {
                setMargins(dp(2), 0, dp(2), 0)
            })
        }
        pane.addView(shortcuts, LinearLayout.LayoutParams(MATCH, WRAP))
        return pane
    }

    private fun buildNumPane(): LinearLayout {
        val pane = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val rows = listOf(
            listOf(k("7", "Numpad7"), k("8", "Numpad8"), k("9", "Numpad9"), k("Bksp", "Backspace", 1.0f, true), k("Vol-", "VolumeDown", 1.0f, true)),
            listOf(k("4", "Numpad4"), k("5", "Numpad5"), k("6", "Numpad6"), k("Home", "Home", 1.0f, true), k("Mute", "VolumeMute", 1.0f, true)),
            listOf(k("1", "Numpad1"), k("2", "Numpad2"), k("3", "Numpad3"), k("End", "End", 1.0f, true), k("Vol+", "VolumeUp", 1.0f, true)),
            listOf(k("0", "Numpad0", 2.0f), k(".", "NumpadDecimal"), k("Enter", "Enter", 1.0f, true, isAccent = true), k("Play", "MediaPlayPause", 1.0f, true)),
        )
        for (row in rows) {
            val line = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            for (spec in row) {
                val tv = TextView(this).apply {
                    text = spec.label
                    textSize = if (spec.label.length > 2) 13f else 20f
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    setTextColor(if (spec.isAccent) Color.parseColor("#FFFAF5") else ink)
                    background = rippled(if (spec.isAccent) accent else if (spec.isMod) capMod else cap, if (spec.isAccent) accent else border, 7, "#35FFFFFF")
                    setOnClickListener { v -> haptic(v); sendKey(spec.code) }
                }
                line.addView(tv, LinearLayout.LayoutParams(0, MATCH, spec.weight).apply { setMargins(dp(3), dp(3), dp(3), dp(3)) })
            }
            pane.addView(line, LinearLayout.LayoutParams(MATCH, 0, 1f))
        }
        return pane
    }

    private fun toggleMod(name: String) {
        when {
            lockedMods.contains(name) -> {
                lockedMods.remove(name)
                stickyMods.remove(name)
                transport.send(JSONObject().put("type", "mod").put("code", name).put("down", false))
            }
            stickyMods.contains(name) -> {
                stickyMods.remove(name)
                lockedMods.add(name)
                transport.send(JSONObject().put("type", "mod").put("code", name).put("down", true))
            }
            else -> stickyMods.add(name)
        }
        updateModStyles()
    }

    private fun updateModStyles() {
        for ((name, tv) in modViews) {
            val locked = lockedMods.contains(name)
            val armed = stickyMods.contains(name)
            tv.background = rippled(
                if (locked) accent else capMod,
                if (locked || armed) accent else border,
                7,
                "#35FFFFFF"
            )
            tv.setTextColor(if (locked) Color.parseColor("#FFFAF5") else if (armed) accent else ink)
        }
    }

    private fun sendKey(code: String) {
        val mods = JSONArray()
        val allMods = (stickyMods + lockedMods).toList()
        allMods.forEach { mods.put(it) }
        transport.send(JSONObject().put("type", "key").put("code", code).put("mods", mods))
        if (stickyMods.isNotEmpty()) {
            stickyMods.clear()
            updateModStyles()
        }
    }

    private fun haptic(v: View) {
        v.performHapticFeedback(
            HapticFeedbackConstants.KEYBOARD_TAP,
            HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING or HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING
        )
    }

    private fun makeTab(label: String, onClick: () -> Unit): TextView = TextView(this).apply {
        text = label
        textSize = 12f
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(ink)
        background = rounded(capMod, border, 6)
        setPadding(dp(11), dp(6), dp(11), dp(6))
        layoutParams = LinearLayout.LayoutParams(WRAP, WRAP).apply { rightMargin = dp(6) }
        setOnClickListener { v -> haptic(v); onClick() }
    }

    private fun enableImmersive() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.let {
                it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        }
    }

    private fun rounded(fill: Int, stroke: Int, radiusDp: Int): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(radiusDp).toFloat()
        setColor(fill)
        setStroke(dp(1), stroke)
    }

    private fun rippled(fill: Int, stroke: Int, radiusDp: Int, rippleHex: String): RippleDrawable {
        return RippleDrawable(ColorStateList.valueOf(Color.parseColor(rippleHex)), rounded(fill, stroke, radiusDp), rounded(fill, stroke, radiusDp))
    }

    private fun dp(v: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).roundToInt()

    private data class KeySpec(val label: String, val code: String, val weight: Float, val isMod: Boolean, val modName: String? = null, val isAccent: Boolean = false)
    private fun k(label: String, code: String, weight: Float = 1f, isMod: Boolean = false, isAccent: Boolean = false) = KeySpec(label, code, weight, isMod, null, isAccent)
    private fun mod(name: String, weight: Float) = KeySpec(name, name, weight, true, name, false)

    companion object {
        const val EXTRA_MODE = "mode"
        const val EXTRA_URL = "url"
        const val EXTRA_BT_MAC = "bt_mac"
        const val EXTRA_BT_CH = "bt_ch"
        const val EXTRA_PIN = "pin"
        private const val MATCH = LinearLayout.LayoutParams.MATCH_PARENT
        private const val WRAP = LinearLayout.LayoutParams.WRAP_CONTENT
    }
}
