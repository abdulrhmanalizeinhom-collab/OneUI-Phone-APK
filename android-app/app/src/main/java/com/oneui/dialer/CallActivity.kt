package com.oneui.dialer

import android.app.KeyguardManager
import android.content.Context
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.telecom.Call
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.util.Locale

class CallActivity : AppCompatActivity() {

    private lateinit var tvStatus: TextView
    private lateinit var tvCallerName: TextView
    private lateinit var tvCallerNumber: TextView
    private lateinit var tvAvatar: TextView
    private lateinit var layoutIncoming: LinearLayout
    private lateinit var layoutActive: LinearLayout
    private lateinit var btnSpeaker: Button
    private lateinit var btnMute: Button
    private lateinit var btnHold: Button

    private var speakerOn = false
    private var muted = false
    private var callStartTimeMs = 0L
    private var ringtone: Ringtone? = null

    private val handler = Handler(Looper.getMainLooper())
    private val timerRunnable = object : Runnable {
        override fun run() {
            if (callStartTimeMs > 0L) {
                val sec = ((System.currentTimeMillis() - callStartTimeMs) / 1000L).toInt()
                val m = sec / 60
                val s = sec % 60
                tvStatus.text = String.format(Locale.US, "%02d:%02d", m, s)
                handler.postDelayed(this, 1000)
            }
        }
    }

    private val callListener: (Call?, Int) -> Unit = { call, state ->
        runOnUiThread {
            if (call == null || state == Call.STATE_DISCONNECTED) {
                stopRingtone()
                tvStatus.text = "انتهت المكالمة"
                handler.removeCallbacks(timerRunnable)
                handler.postDelayed({ finish() }, 600)
            } else {
                updateUi(call, state)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableLockScreenDisplay()
        setContentView(R.layout.activity_call)

        tvStatus = findViewById(R.id.tvCallStatus)
        tvCallerName = findViewById(R.id.tvCallerName)
        tvCallerNumber = findViewById(R.id.tvCallerNumber)
        tvAvatar = findViewById(R.id.tvCallerAvatar)
        layoutIncoming = findViewById(R.id.layoutIncomingControls)
        layoutActive = findViewById(R.id.layoutActiveControls)
        btnSpeaker = findViewById(R.id.btnSpeaker)
        btnMute = findViewById(R.id.btnMute)
        btnHold = findViewById(R.id.btnHold)

        findViewById<Button>(R.id.btnAnswer).setOnClickListener {
            stopRingtone()
            CallManager.answer()
        }
        findViewById<Button>(R.id.btnDecline).setOnClickListener {
            stopRingtone()
            CallManager.disconnect()
        }
        findViewById<Button>(R.id.btnHangup).setOnClickListener {
            stopRingtone()
            CallManager.disconnect()
        }

        btnSpeaker.setOnClickListener {
            speakerOn = !speakerOn
            CallManager.setSpeaker(speakerOn)
            btnSpeaker.text = if (speakerOn) "المكبر: مفعّل" else "مكبر الصوت"
        }

        btnMute.setOnClickListener {
            muted = !muted
            CallManager.setMuted(muted)
            btnMute.text = if (muted) "مكتوم" else "كتم"
        }

        btnHold.setOnClickListener {
            CallManager.toggleHold()
        }

        CallManager.registerListener(callListener)
    }

    override fun onDestroy() {
        CallManager.unregisterListener(callListener)
        stopRingtone()
        handler.removeCallbacks(timerRunnable)
        super.onDestroy()
    }

    private fun enableLockScreenDisplay() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            km.requestDismissKeyguard(this, null)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun updateUi(call: Call, state: Int) {
        val number = call.details.handle?.schemeSpecificPart ?: "رقم غير معروف"
        val displayName = resolveContactName(number) ?: number
        tvCallerName.text = displayName
        tvCallerNumber.text = number
        tvAvatar.text = displayName.firstOrNull()?.toString() ?: "#"

        when (state) {
            Call.STATE_RINGING -> {
                tvStatus.text = "مكالمة واردة..."
                layoutIncoming.visibility = View.VISIBLE
                layoutActive.visibility = View.GONE
                playRingtone()
            }
            Call.STATE_DIALING, Call.STATE_CONNECTING -> {
                stopRingtone()
                tvStatus.text = "جاري الاتصال..."
                layoutIncoming.visibility = View.GONE
                layoutActive.visibility = View.VISIBLE
            }
            Call.STATE_ACTIVE -> {
                stopRingtone()
                layoutIncoming.visibility = View.GONE
                layoutActive.visibility = View.VISIBLE
                btnHold.text = "تعليق"
                if (callStartTimeMs == 0L) {
                    callStartTimeMs = System.currentTimeMillis()
                    handler.post(timerRunnable)
                }
            }
            Call.STATE_HOLDING -> {
                stopRingtone()
                tvStatus.text = "المكالمة قيد الانتظار"
                btnHold.text = "استئناف"
            }
        }
    }

    private fun resolveContactName(phone: String): String? {
        return try {
            val uri = ContactsContract.PhoneLookup.CONTENT_FILTER_URI
                .buildUpon()
                .appendPath(phone)
                .build()
            contentResolver.query(
                uri,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun playRingtone() {
        try {
            if (ringtone == null) {
                val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                ringtone = RingtoneManager.getRingtone(applicationContext, uri)
            }
            if (ringtone?.isPlaying == false) {
                ringtone?.play()
            }
        } catch (_: Exception) {
        }
    }

    private fun stopRingtone() {
        try {
            ringtone?.stop()
        } catch (_: Exception) {
        }
    }
}
