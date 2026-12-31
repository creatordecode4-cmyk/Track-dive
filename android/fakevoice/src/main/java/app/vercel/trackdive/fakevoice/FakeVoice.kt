package app.vercel.trackdive.fakevoice

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionService
import android.speech.SpeechRecognizer
import android.util.Log

/** Answers with the text in the global setting "fake_voice". An empty text means it keeps listening. */
class FakeVoice : RecognitionService() {
    private val main = Handler(Looper.getMainLooper())

    override fun onStartListening(intent: Intent, listener: Callback) {
        Log.i("FakeVoice", "listening")
        listener.readyForSpeech(Bundle())
        val text = Settings.Global.getString(contentResolver, "fake_voice").orEmpty()
        if (text.isEmpty()) return
        val results = Bundle().apply { putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(text)) }
        main.postDelayed({ listener.partialResults(results) }, 300)
        main.postDelayed({ listener.results(results) }, 900)
    }

    override fun onCancel(listener: Callback) {
        Log.i("FakeVoice", "cancelled")
    }

    override fun onDestroy() {
        Log.i("FakeVoice", "destroyed")
        super.onDestroy()
    }

    override fun onStopListening(listener: Callback) {
        listener.error(SpeechRecognizer.ERROR_NO_MATCH)
    }
}
