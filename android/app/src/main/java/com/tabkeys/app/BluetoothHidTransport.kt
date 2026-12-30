package com.tabkeys.app

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothHidDevice
import android.bluetooth.BluetoothHidDeviceAppSdpSettings
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.os.Build
import androidx.annotation.RequiresApi
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Standard Bluetooth HID composite Keyboard + Mouse transport (Android 9+ / API 28+).
 * Works on the Windows Lock Screen without TabKeys PC running.
 */
@RequiresApi(Build.VERSION_CODES.P)
class BluetoothHidTransport(private val appContext: Context) {

    var onStatus: ((connected: Boolean, label: String) -> Unit)? = null
    var onError: ((String) -> Unit)? = null

    private val executor = Executors.newSingleThreadExecutor()
    @Volatile private var hid: BluetoothHidDevice? = null
    @Volatile private var host: BluetoothDevice? = null
    @Volatile private var registered = false
    @Volatile private var closed = false
    private var modMask: Int = 0
    private var mouseMask: Int = 0
    private var pendingAddress: String = ""

    private val listener = object : BluetoothProfile.ServiceListener {
        @SuppressLint("MissingPermission")
        override fun onServiceConnected(profile: Int, proxy: BluetoothProfile?) {
            if (closed || profile != BluetoothProfile.HID_DEVICE) return
            val device = proxy as? BluetoothHidDevice ?: run {
                onError?.invoke("HID profile unavailable on this tablet.")
                return
            }
            hid = device
            val sdp = BluetoothHidDeviceAppSdpSettings(
                "TabKeys HID",
                "TabKeys lock-screen keyboard and mouse",
                "TabKeys",
                BluetoothHidDevice.SUBCLASS1_COMBO,
                HID_DESCRIPTOR,
            )
            val ok = device.registerApp(sdp, null, null, executor, callback)
            if (!ok) {
                onError?.invoke("This tablet blocked Bluetooth HID registration.")
            }
        }

        override fun onServiceDisconnected(profile: Int) {
            if (profile == BluetoothProfile.HID_DEVICE) {
                hid = null
                host = null
                registered = false
                if (!closed) onStatus?.invoke(false, "HID Disconnected")
            }
        }
    }

    private val callback = object : BluetoothHidDevice.Callback() {
        @SuppressLint("MissingPermission")
        override fun onAppStatusChanged(pluggedDevice: BluetoothDevice?, registered: Boolean) {
            this@BluetoothHidTransport.registered = registered
            if (!registered || closed) {
                if (!closed) onError?.invoke("HID app unregistered.")
                return
            }
            val adapter = BluetoothAdapter.getDefaultAdapter() ?: return
            val target = try {
                adapter.getRemoteDevice(pendingAddress)
            } catch (_: Exception) {
                pluggedDevice
            }
            if (target == null) {
                onError?.invoke("Invalid Bluetooth PC address.")
                return
            }
            host = target
            onStatus?.invoke(false, "Connecting HID...")
            val ok = try {
                hid?.connect(target) == true
            } catch (_: Exception) {
                false
            }
            if (!ok) {
                onError?.invoke("Could not connect HID to ${target.name ?: pendingAddress}. Re-pair PC in Bluetooth settings and retry.")
            }
        }

        override fun onConnectionStateChanged(device: BluetoothDevice?, state: Int) {
            if (closed) return
            when (state) {
                BluetoothProfile.STATE_CONNECTED -> {
                    host = device
                    onStatus?.invoke(true, "HID Lock-Screen Ready")
                }
                BluetoothProfile.STATE_CONNECTING -> {
                    onStatus?.invoke(false, "Connecting HID...")
                }
                BluetoothProfile.STATE_DISCONNECTED -> {
                    onStatus?.invoke(false, "HID Disconnected")
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun connect(address: String) {
        closed = false
        pendingAddress = address
        val adapter = BluetoothAdapter.getDefaultAdapter()
        if (adapter == null || !adapter.isEnabled) {
            onError?.invoke("Turn on Bluetooth first.")
            return
        }
        onStatus?.invoke(false, "Starting HID...")
        val started = adapter.getProfileProxy(appContext, listener, BluetoothProfile.HID_DEVICE)
        if (!started) {
            onError?.invoke("Bluetooth HID not supported on this device.")
        }
    }

    fun send(payload: JSONObject) {
        if (closed) return
        try {
            executor.execute { sendInternal(payload) }
        } catch (_: Exception) {}
    }

    @SuppressLint("MissingPermission")
    private fun sendInternal(payload: JSONObject) {
        if (closed) return
        val h = hid ?: return
        val dev = host ?: return
        when (payload.optString("type")) {
            "key" -> {
                val code = payload.optString("code")
                val usage = hidUsage(code)
                if (usage == 0) return
                var mods = modMask
                val arr = payload.optJSONArray("mods")
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        mods = mods or modBit(arr.optString(i))
                    }
                }
                h.sendReport(dev, REPORT_KB, byteArrayOf(mods.toByte(), 0, usage.toByte(), 0, 0, 0, 0, 0))
                try {
                    Thread.sleep(16)
                } catch (_: InterruptedException) {}
                h.sendReport(dev, REPORT_KB, byteArrayOf(modMask.toByte(), 0, 0, 0, 0, 0, 0, 0))
            }
            "mod" -> {
                val bit = modBit(payload.optString("code"))
                modMask = if (payload.optBoolean("down")) modMask or bit else modMask and bit.inv()
                h.sendReport(dev, REPORT_KB, byteArrayOf(modMask.toByte(), 0, 0, 0, 0, 0, 0, 0))
            }
            "release_all" -> {
                modMask = 0
                mouseMask = 0
                h.sendReport(dev, REPORT_KB, byteArrayOf(0, 0, 0, 0, 0, 0, 0, 0))
                h.sendReport(dev, REPORT_MOUSE, byteArrayOf(0, 0, 0, 0))
            }
            "mouse_move" -> {
                val dx = payload.optDouble("dx", 0.0).toInt().coerceIn(-127, 127)
                val dy = payload.optDouble("dy", 0.0).toInt().coerceIn(-127, 127)
                if (dx != 0 || dy != 0) {
                    h.sendReport(dev, REPORT_MOUSE, byteArrayOf(mouseMask.toByte(), dx.toByte(), dy.toByte(), 0))
                }
            }
            "mouse_down" -> {
                val btn = mouseBit(payload.optString("button"))
                mouseMask = mouseMask or btn
                h.sendReport(dev, REPORT_MOUSE, byteArrayOf(mouseMask.toByte(), 0, 0, 0))
            }
            "mouse_up" -> {
                val btn = mouseBit(payload.optString("button"))
                mouseMask = mouseMask and btn.inv()
                h.sendReport(dev, REPORT_MOUSE, byteArrayOf(mouseMask.toByte(), 0, 0, 0))
            }
            "mouse_click" -> {
                val btn = mouseBit(payload.optString("button"))
                h.sendReport(dev, REPORT_MOUSE, byteArrayOf((mouseMask or btn).toByte(), 0, 0, 0))
                try {
                    Thread.sleep(16)
                } catch (_: InterruptedException) {}
                h.sendReport(dev, REPORT_MOUSE, byteArrayOf(mouseMask.toByte(), 0, 0, 0))
            }
            "mouse_scroll" -> {
                val dy = (-payload.optDouble("dy", 0.0) / 24.0).toInt().coerceIn(-12, 12)
                if (dy != 0) {
                    h.sendReport(dev, REPORT_MOUSE, byteArrayOf(mouseMask.toByte(), 0, 0, dy.toByte()))
                }
            }
        }
    }

    private fun mouseBit(button: String): Int = when (button) {
        "right" -> 0x02
        "middle" -> 0x04
        else -> 0x01
    }

    @SuppressLint("MissingPermission")
    fun disconnect() {
        closed = true
        val h = hid
        val dev = host
        if (h != null) {
            try {
                if (dev != null) h.disconnect(dev)
                if (registered) h.unregisterApp()
            } catch (_: Exception) {}
            try {
                BluetoothAdapter.getDefaultAdapter()?.closeProfileProxy(BluetoothProfile.HID_DEVICE, h)
            } catch (_: Exception) {}
        }
        hid = null
        host = null
        registered = false
        modMask = 0
        mouseMask = 0
        executor.shutdownNow()
    }

    private fun modBit(name: String): Int = when (name.lowercase()) {
        "ctrl", "controlleft", "controlright" -> 0x01
        "shift", "shiftleft", "shiftright" -> 0x02
        "alt", "altleft", "altright" -> 0x04
        "win", "meta", "metaleft", "metaright" -> 0x08
        else -> 0
    }

    private fun hidUsage(code: String): Int {
        if (code.length == 1) {
            val c = code[0].lowercaseChar()
            if (c in 'a'..'z') return 0x04 + (c - 'a')
            if (c in '1'..'9') return 0x1E + (c - '1')
            if (c == '0') return 0x27
        }
        if (code.startsWith("Key") && code.length == 4) {
            val c = code[3].lowercaseChar()
            if (c in 'a'..'z') return 0x04 + (c - 'a')
        }
        if (code.startsWith("Digit") && code.length == 6) {
            val c = code[5]
            if (c in '1'..'9') return 0x1E + (c - '1')
            if (c == '0') return 0x27
        }
        return when (code) {
            "Enter" -> 0x28
            "Escape" -> 0x29
            "Backspace" -> 0x2A
            "Tab" -> 0x2B
            "Space" -> 0x2C
            "Minus" -> 0x2D
            "Equal" -> 0x2E
            "BracketLeft" -> 0x2F
            "BracketRight" -> 0x30
            "Backslash" -> 0x31
            "Semicolon" -> 0x33
            "Quote" -> 0x34
            "Backquote" -> 0x35
            "Comma" -> 0x36
            "Period" -> 0x37
            "Slash" -> 0x38
            "CapsLock" -> 0x39
            "F1" -> 0x3A
            "F2" -> 0x3B
            "F3" -> 0x3C
            "F4" -> 0x3D
            "F5" -> 0x3E
            "F6" -> 0x3F
            "F7" -> 0x40
            "F8" -> 0x41
            "F9" -> 0x42
            "F10" -> 0x43
            "F11" -> 0x44
            "F12" -> 0x45
            "Home" -> 0x4A
            "PageUp" -> 0x4B
            "Delete" -> 0x4C
            "End" -> 0x4D
            "PageDown" -> 0x4E
            "ArrowRight" -> 0x4F
            "ArrowLeft" -> 0x50
            "ArrowDown" -> 0x51
            "ArrowUp" -> 0x52
            "NumLock" -> 0x53
            "NumpadDivide" -> 0x54
            "NumpadMultiply" -> 0x55
            "NumpadSubtract" -> 0x56
            "NumpadAdd" -> 0x57
            "NumpadEnter" -> 0x58
            "Numpad1" -> 0x59
            "Numpad2" -> 0x5A
            "Numpad3" -> 0x5B
            "Numpad4" -> 0x5C
            "Numpad5" -> 0x5D
            "Numpad6" -> 0x5E
            "Numpad7" -> 0x5F
            "Numpad8" -> 0x60
            "Numpad9" -> 0x61
            "Numpad0" -> 0x62
            "NumpadDecimal" -> 0x63
            else -> 0
        }
    }

    companion object {
        private const val REPORT_KB = 1
        private const val REPORT_MOUSE = 2

        // Composite USB HID descriptor: Report ID 1 = Boot Keyboard (8 bytes), Report ID 2 = Mouse (4 bytes).
        private val HID_DESCRIPTOR = byteArrayOf(
            // Keyboard
            0x05, 0x01, 0x09, 0x06, 0xA1.toByte(), 0x01, 0x85.toByte(), 0x01,
            0x05, 0x07, 0x19, 0xE0.toByte(), 0x29, 0xE7.toByte(), 0x15, 0x00, 0x25, 0x01,
            0x75, 0x01, 0x95.toByte(), 0x08, 0x81.toByte(), 0x02,
            0x95.toByte(), 0x01, 0x75, 0x08, 0x81.toByte(), 0x01,
            0x95.toByte(), 0x06, 0x75, 0x08, 0x15, 0x00, 0x25, 0x65,
            0x05, 0x07, 0x19, 0x00, 0x29, 0x65, 0x81.toByte(), 0x00,
            0xC0.toByte(),
            // Mouse
            0x05, 0x01, 0x09, 0x02, 0xA1.toByte(), 0x01, 0x85.toByte(), 0x02,
            0x09, 0x01, 0xA1.toByte(), 0x00,
            0x05, 0x09, 0x19, 0x01, 0x29, 0x03, 0x15, 0x00, 0x25, 0x01,
            0x95.toByte(), 0x03, 0x75, 0x01, 0x81.toByte(), 0x02,
            0x95.toByte(), 0x01, 0x75, 0x05, 0x81.toByte(), 0x01,
            0x05, 0x01, 0x09, 0x30, 0x09, 0x31, 0x09, 0x38,
            0x15, 0x81.toByte(), 0x25, 0x7F, 0x75, 0x08, 0x95.toByte(), 0x03, 0x81.toByte(), 0x06,
            0xC0.toByte(), 0xC0.toByte(),
        )
    }
}
