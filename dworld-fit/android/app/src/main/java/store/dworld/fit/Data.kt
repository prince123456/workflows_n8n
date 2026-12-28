package store.dworld.fit

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate
import java.util.TimeZone

class App : Application() { override fun onCreate() { super.onCreate(); Store.open(this) } }

class ApiError(message: String, val code: Int, val upsell: Boolean = false) : Exception(message)

/** The person's data. Kept in the same shape as the website, so one account works on both. */
object Store {
    lateinit var app: Context
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    var state = JSONObject()
    var me by mutableStateOf<JSONObject?>(null)
    var view by mutableStateOf<JSONObject?>(null)
    var catalog by mutableStateOf<JSONObject?>(null)
    var hasPlan by mutableStateOf(false)
    var config by mutableStateOf(JSONObject())
    var error by mutableStateOf("")
    private var push: Job? = null
    private val prefs get() = app.getSharedPreferences("fit", Context.MODE_PRIVATE)
    private val file get() = File(app.filesDir, "state.json")
    var token: String
        get() = prefs.getString("token", "") ?: ""
        set(v) = prefs.edit().putString("token", v).apply()

    fun open(c: Context) {
        app = c.applicationContext
        state = runCatching { JSONObject(file.readText()) }.getOrElse { JSONObject() }
        val fresh = JSONObject("""{"log":[],"food":{},"swaps":{},"joins":[],"weights":[],"voice":true,"remind":"18:30","hide":false,"board":false,"stamp":0}""")
        fresh.keys().forEach { if (!state.has(it)) state.put(it, fresh.get(it)) }
        hasPlan = state.o("profile") != null
    }
    fun today(): String = LocalDate.now().toString()
    fun tz(): Int = TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60000

    suspend fun refresh() {
        try {
            if (catalog == null) catalog = Engine.obj(app, "catalog")
            hasPlan = state.o("profile") != null
            view = if (hasPlan) Engine.obj(app, "view", state.toString(), me?.toString() ?: "null", today()) else null
            if (hasPlan) { prefs.edit().putString("nudges", Engine.call(app, "nudges", state.toString(), today())).apply(); Reminder.schedule(app) }
            error = ""
        } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { error = e.message ?: "The coach could not start. Open the app again." }
    }
    fun save(sync: Boolean = true) {
        if (sync) state.put("stamp", System.currentTimeMillis())
        val tmp = File(app.filesDir, "state.tmp"); tmp.writeText(state.toString()); tmp.renameTo(file)
        scope.launch { refresh() }
        if (sync && me != null) { push?.cancel(); push = scope.launch { delay(900); runCatching { pushState() } } }
    }
    suspend fun pushState() { api("PUT", "state", JSONObject().put("tz", tz()).put("state", JSONObject(Engine.call(app, "cloud", state.toString())))) }

    suspend fun api(method: String, path: String, body: JSONObject? = null): JSONObject = withContext(Dispatchers.IO) {
        val con = URL("https://fit.dworld.store/api/$path").openConnection() as HttpURLConnection
        try {
            con.requestMethod = method; con.connectTimeout = 15000; con.readTimeout = 45000
            if (token.isNotEmpty()) con.setRequestProperty("Authorization", "Bearer $token")
            if (body != null) { con.doOutput = true; con.setRequestProperty("Content-Type", "application/json"); con.outputStream.use { it.write(body.toString().toByteArray()) } }
            val code = con.responseCode
            val text = (if (code < 400) con.inputStream else con.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            val j = runCatching { JSONObject(text) }.getOrElse { JSONObject() }
            if (code >= 400) throw ApiError(j.optString("error", "Something went wrong. Try again."), code, j.optBoolean("upsell"))
            j
        } catch (e: java.io.IOException) { throw ApiError("You are offline. Check your connection and try again.", 0) } finally { con.disconnect() }
    }
    /** Joins what the server sent with what is on this phone. */
    suspend fun adopt(m: JSONObject) {
        if (m.has("log")) {
            val r = JSONObject(Engine.call(app, "merge", state.toString(), m.toString())); state = r.getJSONObject("state")
            val older = (m.o("state")?.optLong("stamp") ?: 0) < state.optLong("stamp"); val unsent = r.getJSONArray("unsent")
            m.remove("log"); m.remove("state"); me = m; save(false)
            if (older) runCatching { pushState() }
            if (unsent.length() > 0) runCatching { sendSets(unsent) }
        } else me = m
        refresh()
    }
    suspend fun sendSets(sets: JSONArray) {
        val from = LocalDate.now().minusDays(59).toString(); val list = sets.objects().filter { it.getString("day") >= from }
        for (part in list.chunked(100)) me = api("POST", "sets", JSONObject().put("sets", JSONArray(part)))
        refresh()
    }
    suspend fun loadConfig() { runCatching { config = api("GET", "config") } }
    fun start() { scope.launch {
        refresh(); loadConfig()
        if (token.isNotEmpty()) try { adopt(api("GET", "me")) } catch (e: ApiError) { if (e.code == 401) token = "" } catch (_: Exception) { }
    } }
    fun signOut() { scope.launch {
        runCatching { pushState() }; runCatching { api("POST", "logout", JSONObject()) }; wipe()
    } }
    fun wipe() { token = ""; me = null; file.delete(); prefs.edit().clear().apply(); open(app); view = null }
}
