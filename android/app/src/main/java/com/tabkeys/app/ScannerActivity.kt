package com.tabkeys.app

import android.app.Activity
import android.content.pm.PackageManager
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import com.journeyapps.barcodescanner.CaptureManager
import com.journeyapps.barcodescanner.DecoratedBarcodeView

class ScannerActivity : Activity(), DecoratedBarcodeView.TorchListener {

    private lateinit var capture: CaptureManager
    private lateinit var barcodeView: DecoratedBarcodeView
    private lateinit var torchBtn: TextView
    private var torchOn = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = Color.parseColor("#141311")
        window.navigationBarColor = Color.parseColor("#141311")
        setContentView(R.layout.activity_scanner)

        barcodeView = findViewById(R.id.barcode_scanner)
        barcodeView.setTorchListener(this)
        barcodeView.statusView?.visibility = View.GONE
        // Soften ZXing's default mask and add a crisp vermilion corner-bracket reticle.
        barcodeView.viewFinder?.setMaskColor(Color.parseColor("#88141311"))
        barcodeView.viewFinder?.setLaserVisibility(false)

        val root = findViewById<FrameLayout>(android.R.id.content).getChildAt(0) as FrameLayout
        root.addView(
            reticleView(),
            1,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        val closeBtn = findViewById<TextView>(R.id.scanner_close)
        closeBtn.background = pill("#B322201D", "#444039", 21f)
        closeBtn.setOnClickListener { finish() }

        torchBtn = findViewById(R.id.scanner_torch)
        torchBtn.background = pill("#B322201D", "#444039", 21f)
        val hasFlash = packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_FLASH)
        torchBtn.visibility = if (hasFlash) View.VISIBLE else View.INVISIBLE
        torchBtn.setOnClickListener {
            if (torchOn) barcodeView.setTorchOff() else barcodeView.setTorchOn()
        }

        findViewById<LinearLayout>(R.id.scanner_bottom).background = pill("#CC22201D", "#3A3731", 12f)

        capture = CaptureManager(this, barcodeView)
        capture.initializeFromIntent(intent, savedInstanceState)
        capture.decode()
    }

    private fun dp(v: Float): Float =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics)

    private fun pill(fill: String, stroke: String, radiusDp: Float): GradientDrawable =
        GradientDrawable().apply {
            setColor(Color.parseColor(fill))
            cornerRadius = dp(radiusDp)
            setStroke(dp(1f).toInt(), Color.parseColor(stroke))
        }

    private fun reticleView(): View = object : View(this) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#E05A2B")
            style = Paint.Style.STROKE
            strokeWidth = dp(3.5f)
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
        }

        override fun onDraw(canvas: Canvas) {
            val side = (width.coerceAtMost(height) * 0.60f).coerceAtMost(dp(280f))
            val left = (width - side) / 2f
            val top = (height - side) / 2f
            val right = left + side
            val bottom = top + side
            val len = dp(28f)

            canvas.drawLine(left, top + len, left, top, paint)
            canvas.drawLine(left, top, left + len, top, paint)
            canvas.drawLine(right - len, top, right, top, paint)
            canvas.drawLine(right, top, right, top + len, paint)
            canvas.drawLine(left, bottom - len, left, bottom, paint)
            canvas.drawLine(left, bottom, left + len, bottom, paint)
            canvas.drawLine(right - len, bottom, right, bottom, paint)
            canvas.drawLine(right, bottom, right, bottom - len, paint)
        }
    }

    override fun onTorchOn() {
        torchOn = true
        torchBtn.text = "On"
        torchBtn.background = pill("#E05A2B", "#E05A2B", 21f)
        torchBtn.setTextColor(Color.parseColor("#FFFAF5"))
    }

    override fun onTorchOff() {
        torchOn = false
        torchBtn.text = "Light"
        torchBtn.background = pill("#B322201D", "#444039", 21f)
        torchBtn.setTextColor(Color.parseColor("#F2EEE8"))
    }

    override fun onResume() {
        super.onResume()
        capture.onResume()
    }

    override fun onPause() {
        super.onPause()
        capture.onPause()
    }

    override fun onDestroy() {
        super.onDestroy()
        capture.onDestroy()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        capture.onSaveInstanceState(outState)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean =
        barcodeView.onKeyDown(keyCode, event) || super.onKeyDown(keyCode, event)
}
