package app.vercel.trackdive

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.LayoutInflater
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.util.Locale

// The page is loaded from the APK, but under the website's own address. So requests to /api/chat come from the
// same origin as the website's, and the server needs no exception for the app.
private const val HOST = "trackdive.vercel.app"
private val FILES = mapOf(
    "panel.html" to "text/html", "panel.css" to "text/css", "chat.css" to "text/css", "panel.js" to "text/javascript",
    "parser.js" to "text/javascript", "config.js" to "text/javascript", "ask.js" to "text/javascript",
)

// Home pages for which the installed app is better than the browser.
private val APPS = mapOf(
    "https://mail.google.com/" to "com.google.android.gm",
    "https://www.youtube.com/" to "com.google.android.youtube",
    "https://www.google.com/maps/" to "com.google.android.apps.maps",
    "whatsapp://send" to "com.whatsapp",
)

/** The window that opens from the bubble. panel.js decides what happens, this class lends it the phone. */
@SuppressLint("InflateParams", "SetJavaScriptEnabled")
class Panel(private val context: Context, inflater: LayoutInflater, private val close: () -> Unit) {
    val view: View = inflater.inflate(R.layout.panel, null)
    private val web: WebView = view.findViewById(R.id.web)
    private val main = Handler(Looper.getMainLooper())
    private var closed = false
    private var recognizer: SpeechRecognizer? = null
    private var voiceReady: Boolean? = null // null until the voice engine has answered
    private var waiting: (() -> Unit)? = null // what to say as soon as the voice engine is ready
    private val voice = TextToSpeech(context) { status -> onMain { voiceStarted(status == TextToSpeech.SUCCESS) } }

    init {
        view.findViewById<View>(R.id.close).setOnClickListener { close() }
        web.setBackgroundColor(context.getColor(R.color.page))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true // remembers the language
        web.settings.allowFileAccess = false
        web.webViewClient = Client()
        web.addJavascriptInterface(Phone(), "phone")
        web.loadUrl("https://$HOST/panel.html")
    }

    fun destroy() {
        closed = true
        recognizer?.let {
            it.cancel() // the microphone goes off now
            main.postDelayed(it::destroy, 1000) // destroy disconnects the speech service, which could then miss the cancel
        }
        voice.shutdown()
        web.destroy()
    }

    private fun onMain(action: () -> Unit) {
        main.post { if (!closed) action() }
    }

    private fun tell(event: String, value: String = "") = onMain {
        web.evaluateJavascript("fromPhone('$event', ${JSONObject.quote(value)})", null)
    }

    private inner class Client : WebViewClient() {
        // Only files from the APK and our own chat server. Nothing else can load here.
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val path = request.url.path?.removePrefix("/")
            val type = FILES[path]
            return when {
                request.url.host == HOST && path == "api/chat" -> null
                request.url.host == HOST && type != null -> WebResourceResponse(type, "utf-8", context.assets.open(path!!))
                else -> WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), "".byteInputStream())
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            onMain(close)
            return true
        }
    }

    /** What panel.js may call. These calls arrive on another thread. */
    private inner class Phone {
        @JavascriptInterface
        fun speak(text: String, language: String) = onMain { say(text, language) }

        @JavascriptInterface
        fun listen(language: String) = onMain { startListening(language) }

        @JavascriptInterface
        fun stopListening() = onMain { recognizer?.stopListening() }

        @JavascriptInterface
        fun open(url: String) = onMain { openLink(url) }
    }

    /* ---------- voice ---------- */

    private fun voiceStarted(ok: Boolean) {
        voiceReady = ok
        voice.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String) = Unit
            override fun onDone(id: String) = tell("spoken")

            @Deprecated("Required by the class")
            override fun onError(id: String) = tell("spoken")
        })
        waiting?.invoke()
        waiting = null
    }

    private fun say(text: String, language: String) {
        when (voiceReady) {
            null -> waiting = { say(text, language) }
            false -> tell("spoken")
            true -> {
                voice.language = Locale.forLanguageTag(language)
                val short = text.take(TextToSpeech.getMaxSpeechInputLength() - 1)
                if (voice.speak(short, TextToSpeech.QUEUE_FLUSH, null, "reply") != TextToSpeech.SUCCESS) tell("spoken")
            }
        }
    }

    /* ---------- microphone ---------- */

    private fun startListening(language: String) {
        waiting = null
        voice.stop()
        if (!SpeechRecognizer.isRecognitionAvailable(context)) return tell("micError", "none")
        val mic = recognizer ?: SpeechRecognizer.createSpeechRecognizer(context).also {
            it.setRecognitionListener(Ears())
            recognizer = it
        }
        mic.startListening(
            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true),
        )
    }

    private inner class Ears : RecognitionListener {
        private fun best(results: Bundle?) = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
        override fun onPartialResults(results: Bundle?) = tell("partial", best(results))
        override fun onResults(results: Bundle?) = tell("heard", best(results))
        override fun onError(error: Int) = tell("micError", error.toString())
        override fun onReadyForSpeech(params: Bundle?) = Unit
        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(level: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onEvent(type: Int, params: Bundle?) = Unit
    }

    /* ---------- links ---------- */

    // Opens a page, an app, the dialer or a draft. Nothing here can send a message or place a call.
    private fun openLink(url: String) {
        val link = Uri.parse(url)
        val intent = when (link.scheme) {
            "https", "whatsapp" -> APPS[url]?.let(context.packageManager::getLaunchIntentForPackage) ?: Intent(Intent.ACTION_VIEW, link)
            "mailto" -> Intent(Intent.ACTION_SENDTO, link)
            "tel" -> Intent(Intent.ACTION_DIAL, link)
            else -> return tell("cannotOpen")
        }
        try {
            context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            close()
        } catch (_: RuntimeException) { // no app for this link, or it may not be opened
            tell("cannotOpen")
        }
    }
}
