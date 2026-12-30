package com.tabkeys.app

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.os.Build
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.LinkedBlockingQueue
import kotlin.concurrent.thread

/**
 * Dual-transport client for NativeKeyboardActivity:
 * - Bluetooth Classic RFCOMM (direct MAC + channel, zero Wi-Fi/tethering)
 * - LAN HTTP (/api/pair + /api/input)
 */
class TabKeysTransport {
    private val sendQueue = LinkedBlockingQueue<String>(256)
    @Volatile private var running = false
    @Volatile private var btSocket: BluetoothSocket? = null
    @Volatile private var hidTransport: Any? = null
    @Volatile private var httpBase: String = ""
    @Volatile private var httpToken: String = ""
    @Volatile var mode: String = "none"
        private set

    var onStatus: ((connected: Boolean, label: String) -> Unit)? = null
    var onError: ((String) -> Unit)? = null

    @SuppressLint("MissingPermission")
    fun connectBluetooth(address: String, channel: Int, pin: String, deviceName: String) {
        disconnect()
        mode = "bt"
        running = true
        thread(name = "tk-bt") {
            try {
                onStatus?.invoke(false, "Connecting BT ch $channel...")
                val adapter = BluetoothAdapter.getDefaultAdapter()
                    ?: throw IllegalStateException("Bluetooth not available")
                val dev: BluetoothDevice = adapter.getRemoteDevice(address)
                // Use hidden createRfcommSocket(channel) because PC listener binds dynamic RFCOMM channel without SDP.
                val m = dev.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType)
                val sock = m.invoke(dev, channel) as BluetoothSocket
                btSocket = sock
                adapter.cancelDiscovery()
                sock.connect()

                val writer = BufferedWriter(OutputStreamWriter(sock.outputStream, Charsets.UTF_8))
                val reader = BufferedReader(InputStreamReader(sock.inputStream, Charsets.UTF_8))

                val pairJson = JSONObject()
                    .put("pin", pin)
                    .put("device", deviceName)
                    .toString()
                writer.write(pairJson)
                writer.write("\n")
                writer.flush()
                val pairLine = reader.readLine() ?: throw IllegalStateException("Connection closed")
                val pairResp = JSONObject(pairLine)
                if (!pairResp.optBoolean("ok", false)) {
                    throw IllegalStateException(pairResp.optString("error", "Incorrect PIN"))
                }
                onStatus?.invoke(true, "BT Connected")

                while (running) {
                    val line = sendQueue.poll(15, java.util.concurrent.TimeUnit.SECONDS)
                    val out = line ?: "{\"type\":\"ping\"}"
                    writer.write(out)
                    writer.write("\n")
                    writer.flush()
                    val respLine = reader.readLine() ?: break
                    val resp = JSONObject(respLine)
                    if (!resp.optBoolean("ok", true)) {
                        val err = resp.optString("error", "")
                        if (err.contains("Session ended", ignoreCase = true)) {
                            onError?.invoke("Session ended — enter PIN again.")
                            break
                        }
                    }
                }
            } catch (e: Exception) {
                if (running) onError?.invoke(e.message ?: "Bluetooth connection failed")
            } finally {
                val wasRunning = running
                disconnect()
                if (wasRunning) onStatus?.invoke(false, "Disconnected")
            }
        }
    }

    fun connectHttp(baseUrl: String, pin: String, deviceName: String) {
        disconnect()
        mode = "http"
        httpBase = baseUrl.trimEnd('/')
        running = true
        thread(name = "tk-http") {
            try {
                onStatus?.invoke(false, "Pairing...")
                val pairBody = JSONObject()
                    .put("pin", pin)
                    .put("device", deviceName)
                    .toString()
                val (code, respText) = postJson("$httpBase/api/pair", pairBody, null)
                val obj = JSONObject(respText)
                if (code != 200 || !obj.optBoolean("ok", false)) {
                    throw IllegalStateException(obj.optString("error", "Incorrect PIN"))
                }
                httpToken = obj.optString("token", "")
                onStatus?.invoke(true, "Connected")

                while (running) {
                    val line = sendQueue.poll(4, java.util.concurrent.TimeUnit.SECONDS)
                    if (line == null) {
                        val alive = checkSession()
                        if (!alive) {
                            onError?.invoke("Session ended — enter PIN again.")
                            break
                        }
                        continue
                    }
                    val (sc, _) = postJson("$httpBase/api/input", line, httpToken)
                    if (sc == 401) {
                        onError?.invoke("Session ended — enter PIN again.")
                        break
                    }
                }
            } catch (e: Exception) {
                if (running) onError?.invoke(e.message ?: "Connection failed")
            } finally {
                val wasRunning = running
                disconnect()
                if (wasRunning) onStatus?.invoke(false, "Disconnected")
            }
        }
    }

    fun connectHid(context: Context, address: String) {
        disconnect()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            onError?.invoke("Bluetooth HID requires Android 9 or newer.")
            return
        }
        mode = "hid"
        running = true
        val t = BluetoothHidTransport(context.applicationContext)
        t.onStatus = { c, l -> onStatus?.invoke(c, l) }
        t.onError = { msg -> onError?.invoke(msg) }
        hidTransport = t
        t.connect(address)
    }

    fun send(payload: JSONObject) {
        if (!running) return
        if (mode == "hid" && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val t = hidTransport as? BluetoothHidTransport ?: return
            thread(name = "tk-hid-tx") { t.send(payload) }
            return
        }
        if (!sendQueue.offer(payload.toString())) {
            sendQueue.poll()
            sendQueue.offer(payload.toString())
        }
    }

    fun releaseAll() {
        send(JSONObject().put("type", "release_all"))
    }

    fun disconnect() {
        running = false
        sendQueue.clear()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            (hidTransport as? BluetoothHidTransport)?.disconnect()
        }
        hidTransport = null
        val s = btSocket
        btSocket = null
        try {
            s?.close()
        } catch (_: Exception) {}
        if (mode == "http" && httpBase.isNotEmpty() && httpToken.isNotEmpty()) {
            val base = httpBase
            val tok = httpToken
            thread {
                try {
                    postJson("$base/api/unpair", "{}", tok)
                } catch (_: Exception) {}
            }
        }
        httpToken = ""
        mode = "none"
    }

    private fun checkSession(): Boolean {
        return try {
            val conn = (URL("$httpBase/api/session").openConnection() as HttpURLConnection).apply {
                connectTimeout = 2000
                readTimeout = 2000
                setRequestProperty("X-TabKeys-Token", httpToken)
            }
            val body = conn.inputStream.bufferedReader().readText()
            conn.disconnect()
            JSONObject(body).optBoolean("paired", false)
        } catch (_: Exception) {
            true
        }
    }

    private fun postJson(url: String, body: String, token: String?): Pair<Int, String> {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 2500
            readTimeout = 2500
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            if (!token.isNullOrEmpty()) setRequestProperty("X-TabKeys-Token", token)
        }
        conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.readText() ?: "{}"
        conn.disconnect()
        return code to text
    }
}
