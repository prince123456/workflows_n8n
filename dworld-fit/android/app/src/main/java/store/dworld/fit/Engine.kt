package store.dworld.fit

import android.content.Context
import androidx.javascriptengine.IsolateStartupParameters
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import kotlinx.coroutines.guava.await
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject

/** Runs the shared coaching and planning rules (assets/fit.js), the same file the website is built from. */
object Engine {
    private val lock = Mutex()
    private var sandbox: JavaScriptSandbox? = null
    private var isolate: JavaScriptIsolate? = null

    private suspend fun ready(c: Context): JavaScriptIsolate {
        isolate?.let { return it }
        check(JavaScriptSandbox.isSupported()) { "Update Android System WebView in the Play Store, then open Dworld Fit again." }
        val box = sandbox ?: JavaScriptSandbox.createConnectedInstanceAsync(c.applicationContext).await().also { sandbox = it }
        val iso = box.createIsolate(IsolateStartupParameters())
        val code = c.assets.open("fit.js").bufferedReader().use { it.readText() }
        iso.evaluateJavaScriptAsync("$code;globalThis.Fit=Fit;''").await()
        isolate = iso
        return iso
    }

    /** Arguments: String, Number or JSONArray. Text is always quoted, so user data can never run as code. */
    suspend fun call(c: Context, fn: String, vararg args: Any): String {
        val a = args.joinToString(",") { if (it is String) JSONObject.quote(it).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029") else it.toString() }
        suspend fun run() = lock.withLock { ready(c).evaluateJavaScriptAsync("Fit.$fn($a)").await() }
        return try { run() } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            // Android may close the sandbox when memory is low. Start it again once.
            lock.withLock { runCatching { isolate?.close() }; runCatching { sandbox?.close() }; isolate = null; sandbox = null }
            run()
        }
    }
    suspend fun obj(c: Context, fn: String, vararg args: Any): JSONObject? = call(c, fn, *args).let { if (it == "null") null else JSONObject(it) }
}

fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).map { getJSONObject(it) }
fun JSONArray?.strings(): List<String> = if (this == null) emptyList() else (0 until length()).map { getString(it) }
fun JSONArray?.ints(): List<Int> = if (this == null) emptyList() else (0 until length()).map { getInt(it) }
fun JSONObject.o(k: String): JSONObject? = optJSONObject(k)
