package app.vercel.trackdive

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.Switch

/** Explains and asks for the three permissions, and starts or stops the bubble. */
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.setup)
        findViewById<Button>(R.id.allow_overlay).setOnClickListener { openSettings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION) }
        findViewById<Button>(R.id.allow_mic).setOnClickListener { requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 0) }
        findViewById<Button>(R.id.allow_notifications).setOnClickListener {
            if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 0)
            else openSettings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
        }
        findViewById<Button>(R.id.app_settings).setOnClickListener { openSettings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS) }
        findViewById<Switch>(R.id.bubble).setOnClickListener {
            val service = Intent(this, BubbleService::class.java)
            // Only started from this visible screen: Android gives the microphone to no other kind of start.
            if (BubbleService.running) stopService(service) else startForegroundService(service)
        }
    }

    override fun onResume() {
        super.onResume()
        BubbleService.onChange = ::refresh
        refresh()
    }

    override fun onPause() {
        BubbleService.onChange = null
        super.onPause()
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        // After two refusals Android no longer shows its question, so the settings page is the only way.
        val refused = permissions.indices.any { results[it] != PackageManager.PERMISSION_GRANTED && !shouldShowRequestPermissionRationale(permissions[it]) }
        if (refused) openSettings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
    }

    private fun openSettings(page: String) = startActivity(Intent(page, Uri.fromParts("package", packageName, null)))

    private fun refresh() {
        val overlay = show(R.id.allow_overlay, Settings.canDrawOverlays(this))
        val mic = show(R.id.allow_mic, checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        val notifications = show(R.id.allow_notifications, getSystemService(NotificationManager::class.java).areNotificationsEnabled())
        findViewById<Switch>(R.id.bubble).apply {
            isEnabled = BubbleService.running || (overlay && mic && notifications)
            isChecked = BubbleService.running
            setText(if (isEnabled) R.string.bubble_switch else R.string.bubble_blocked)
        }
    }

    private fun show(button: Int, granted: Boolean): Boolean {
        findViewById<Button>(button).apply {
            isEnabled = !granted
            setText(if (granted) R.string.granted else R.string.allow)
        }
        return granted
    }
}
