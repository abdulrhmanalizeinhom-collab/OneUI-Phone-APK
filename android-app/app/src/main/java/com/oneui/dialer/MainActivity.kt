package com.oneui.dialer

import android.Manifest
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.telecom.TelecomManager
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var etNumber: EditText
    private lateinit var tvDefaultStatus: TextView

    private val requestDialerRoleLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        updateStatusBanner()
    }

    private val requestPermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        updateStatusBanner()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        etNumber = findViewById(R.id.etDialNumber)
        tvDefaultStatus = findViewById(R.id.tvDefaultStatus)

        // Handle tel: link passed from Android OS
        intent?.data?.schemeSpecificPart?.let { num ->
            etNumber.setText(num)
        }

        // Bind keypad digits
        val keypadIds = listOf(
            R.id.key1 to "1", R.id.key2 to "2", R.id.key3 to "3",
            R.id.key4 to "4", R.id.key5 to "5", R.id.key6 to "6",
            R.id.key7 to "7", R.id.key8 to "8", R.id.key9 to "9",
            R.id.keyStar to "*", R.id.key0 to "0", R.id.keyHash to "#"
        )
        for ((id, digit) in keypadIds) {
            findViewById<Button>(id).setOnClickListener {
                etNumber.append(digit)
            }
        }

        findViewById<Button>(R.id.btnBackspace).setOnClickListener {
            val txt = etNumber.text
            if (txt.isNotEmpty()) txt.delete(txt.length - 1, txt.length)
        }

        findViewById<Button>(R.id.btnCallNow).setOnClickListener {
            val number = etNumber.text.toString().trim()
            if (number.isNotEmpty()) {
                placeRealCall(number)
            } else {
                Toast.makeText(this, "أدخل الرقم أولاً", Toast.LENGTH_SHORT).show()
            }
        }

        findViewById<Button>(R.id.btnSetDefaultDialer).setOnClickListener {
            requestDefaultDialerRole()
        }

        findViewById<Button>(R.id.btnRequestPermissions).setOnClickListener {
            requestAllPhonePermissions()
        }

        findViewById<Button>(R.id.btnWriteSettings).setOnClickListener {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.System.canWrite(this)) {
                val i = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(i)
            } else {
                Toast.makeText(this, "تغيير ضبط النظام مسموح بالفعل", Toast.LENGTH_SHORT).show()
            }
        }

        findViewById<Button>(R.id.btnOpenAppInfo).setOnClickListener {
            val i = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:$packageName")
            }
            startActivity(i)
        }

        updateStatusBanner()
    }

    override fun onResume() {
        super.onResume()
        updateStatusBanner()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.data?.schemeSpecificPart?.let { num ->
            etNumber.setText(num)
        }
    }

    private fun isDefaultDialer(): Boolean {
        val tm = getSystemService(Context.TELECOM_SERVICE) as TelecomManager
        return tm.defaultDialerPackage == packageName
    }

    private fun updateStatusBanner() {
        val writeOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Settings.System.canWrite(this)
        } else true

        tvDefaultStatus.text = buildString {
            append(if (isDefaultDialer()) "تطبيق الهاتف التلقائي: مفعّل ✓" else "تطبيق الهاتف التلقائي: غير مفعّل")
            append("\n")
            append(if (writeOk) "تغيير ضبط النظام: مسموح ✓" else "تغيير ضبط النظام: اضغط للسماح")
        }
    }

    private fun requestDefaultDialerRole() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val rm = getSystemService(RoleManager::class.java)
            if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_DIALER)) {
                if (!rm.isRoleHeld(RoleManager.ROLE_DIALER)) {
                    requestDialerRoleLauncher.launch(rm.createRequestRoleIntent(RoleManager.ROLE_DIALER))
                } else {
                    Toast.makeText(this, "التطبيق هو الافتراضي بالفعل ✓", Toast.LENGTH_SHORT).show()
                }
            }
        } else {
            val intent = Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER).apply {
                putExtra(TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, packageName)
            }
            startActivity(intent)
        }
    }

    private fun requestAllPhonePermissions() {
        val needed = mutableListOf(
            Manifest.permission.CALL_PHONE,
            Manifest.permission.READ_PHONE_STATE,
            Manifest.permission.READ_CALL_LOG,
            Manifest.permission.WRITE_CALL_LOG,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.WRITE_CONTACTS,
            Manifest.permission.READ_SMS,
            Manifest.permission.SEND_SMS,
            Manifest.permission.RECORD_AUDIO
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            needed.add(Manifest.permission.ANSWER_PHONE_CALLS)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        requestPermissionsLauncher.launch(needed.toTypedArray())
    }

    private fun placeRealCall(number: String) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE)
            != PackageManager.PERMISSION_GRANTED
        ) {
            requestAllPhonePermissions()
            Toast.makeText(this, "اسمح بإذن الاتصال أولاً ثم أعد المحاولة", Toast.LENGTH_SHORT).show()
            return
        }
        val uri = Uri.fromParts("tel", number, null)
        val tm = getSystemService(Context.TELECOM_SERVICE) as TelecomManager
        tm.placeCall(uri, Bundle())
    }
}
