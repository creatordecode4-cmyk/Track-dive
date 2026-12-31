package app.vercel.trackdive

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.PixelFormat
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.WindowManager.LayoutParams
import kotlin.math.abs

/** Keeps the bubble on the screen. The microphone is used only by [Panel], while it is listening. */
class BubbleService : Service() {
    companion object {
        var running = false
            private set

        /** Set by the setup screen while it is visible. */
        var onChange: (() -> Unit)? = null
        private const val STOP = "stop"
        private const val CHANNEL = "bubble"
    }

    private val windows by lazy { getSystemService(WindowManager::class.java) }
    private val inflater by lazy { LayoutInflater.from(ContextThemeWrapper(this, R.style.AppTheme)) }
    private var bubble: View? = null
    private var panel: Panel? = null
    private val screenOff = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = closePanel()
    }

    override fun onBind(intent: Intent?) = null

    // Not sticky: a service that Android restarts by itself would not be allowed to use the microphone.
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            stopSelf()
        } else if (!running) {
            startForeground(1, notification())
            registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF))
            showBubble()
            running = true
            onChange?.invoke()
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        if (running) {
            unregisterReceiver(screenOff)
            closePanel()
            windows.removeView(bubble)
        }
        running = false
        onChange?.invoke()
        super.onDestroy()
    }

    private fun notification(): Notification {
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.channel), NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 0, Intent(this, BubbleService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.mic)
            .setContentTitle(getString(R.string.running_title))
            .setContentText(getString(R.string.running_text))
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(Notification.Action.Builder(null, getString(R.string.stop), stop).build())
            .build()
    }

    // Not focusable and not modal: the app below keeps its keyboard and its touches.
    private fun overlay(width: Int, height: Int, gravity: Int) = LayoutParams(
        width, height, LayoutParams.TYPE_APPLICATION_OVERLAY,
        LayoutParams.FLAG_NOT_FOCUSABLE or LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT,
    ).also { it.gravity = gravity }

    @SuppressLint("InflateParams") // an overlay window has no parent view
    private fun showBubble() {
        val view = inflater.inflate(R.layout.bubble, null)
        val size = resources.getDimensionPixelSize(R.dimen.bubble)
        val place = overlay(size, size, Gravity.TOP or Gravity.START)
        place.y = resources.displayMetrics.heightPixels / 3
        view.setOnClickListener { if (panel == null) openPanel() else closePanel() }
        view.setOnTouchListener(Drag(place, size))
        windows.addView(view, place)
        bubble = view
    }

    private inner class Drag(private val place: LayoutParams, private val size: Int) : View.OnTouchListener {
        private val slop = ViewConfiguration.get(this@BubbleService).scaledTouchSlop
        private var fromX = 0f
        private var fromY = 0f
        private var startX = 0
        private var startY = 0
        private var moved = false

        override fun onTouch(view: View, event: MotionEvent): Boolean {
            val dx = event.rawX - fromX
            val dy = event.rawY - fromY
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    fromX = event.rawX
                    fromY = event.rawY
                    startX = place.x
                    startY = place.y
                    moved = false
                }
                MotionEvent.ACTION_MOVE -> {
                    moved = moved || abs(dx) > slop || abs(dy) > slop
                    if (moved) {
                        val screen = resources.displayMetrics
                        place.x = (startX + dx.toInt()).coerceIn(0, screen.widthPixels - size)
                        place.y = (startY + dy.toInt()).coerceIn(0, screen.heightPixels - size)
                        windows.updateViewLayout(view, place)
                    }
                }
                MotionEvent.ACTION_UP -> if (!moved) view.performClick()
            }
            return true
        }
    }

    private fun openPanel() {
        val new = Panel(this, inflater, ::closePanel)
        val height = resources.displayMetrics.heightPixels * 55 / 100
        windows.addView(new.view, overlay(LayoutParams.MATCH_PARENT, height, Gravity.BOTTOM))
        panel = new
    }

    private fun closePanel() {
        val old = panel ?: return
        panel = null
        windows.removeView(old.view)
        old.destroy()
    }
}
