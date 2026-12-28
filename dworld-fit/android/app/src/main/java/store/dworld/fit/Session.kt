package store.dworld.fit

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.speech.tts.TextToSpeech
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.lifecycle.awaitInstance
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/** One camera picture and the 33 body points found in it. x is already multiplied by width / height. */
class Seen(val bitmap: Bitmap, val points: FloatArray, val t: Long)

class Voice(c: Context) {
    private var ok = false; private var last = ""; private var at = 0L
    private val tts: TextToSpeech = TextToSpeech(c.applicationContext) { ok = it == TextToSpeech.SUCCESS; if (ok) setup() }
    private fun setup() { tts.language = Locale("en", "IN"); tts.setSpeechRate(1.04f) }
    fun say(t: String, force: Boolean) { val n = SystemClock.elapsedRealtime(); if (!ok || t.isEmpty() || !Store.state.optBoolean("voice", true)) return
        if (!force && (n - at < 2500 || (t == last && n - at < 6000))) return; last = t; at = n; tts.speak(t, TextToSpeech.QUEUE_FLUSH, null, "fit") }
    fun stop() { tts.stop() }
    fun close() { tts.stop(); tts.shutdown() }
}

/** Camera frames in, body points out. Everything stays on the phone. */
class Tracker(private val c: Context, private val out: Channel<Seen>) {
    private val thread = Executors.newSingleThreadExecutor()
    private var pose: PoseLandmarker? = null; private var last = 0L; private var closed = false
    fun open() { thread.execute { runCatching { pose = PoseLandmarker.createFromOptions(c, PoseLandmarker.PoseLandmarkerOptions.builder().setBaseOptions(BaseOptions.builder().setModelAssetPath("pose_landmarker_lite.task").build()).setRunningMode(RunningMode.VIDEO).setNumPoses(1).build()) } } }
    fun use(proxy: ImageProxy) {
        try { val p = pose ?: return; if (closed) return; val t = max(last + 1, SystemClock.uptimeMillis()); last = t
            val raw = proxy.toBitmap(); val turn = proxy.imageInfo.rotationDegrees
            val bmp = if (turn == 0) raw else Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postRotate(turn.toFloat()) }, true)
            out.trySend(find(p, bmp, t))
        } catch (_: Exception) { } finally { proxy.close() }
    }
    val executor get() = thread
    fun close() { closed = true; thread.execute { pose?.close(); pose = null }; thread.shutdown() }
    companion object {
        fun find(p: PoseLandmarker, bmp: Bitmap, t: Long): Seen { val r = p.detectForVideo(BitmapImageBuilder(bmp).build(), t).landmarks().firstOrNull(); val asp = bmp.width.toFloat() / bmp.height
            return Seen(bmp, if (r == null) FloatArray(0) else FloatArray(r.size * 3).also { a -> r.forEachIndexed { i, q -> a[i * 3] = q.x() * asp; a[i * 3 + 1] = q.y(); a[i * 3 + 2] = q.visibility().orElse(1f) } }, t) }
    }
}
fun FloatArray.js() = JSONArray().also { a -> forEach { v -> a.put(Math.round(v * 10000) / 10000.0) } }

class Shot(val picture: Bitmap, val tip: String, val exercise: String)

@Composable fun SessionScreen(plan: JSONObject, close: () -> Unit) {
    val c = LocalContext.current; val items = remember { plan.getJSONArray("queue").objects() }; val replays = remember { mutableStateListOf<JSONObject>() }
    var i by remember { mutableIntStateOf(0) }; var front by remember { mutableStateOf(true) }; var voiceOn by remember { mutableStateOf(Store.state.optBoolean("voice", true)) }
    var seen by remember { mutableStateOf<Seen?>(null) }; var step by remember { mutableStateOf<JSONObject?>(null) }; var start by remember { mutableStateOf<JSONObject?>(null) }
    var say by remember { mutableStateOf("Starting the camera") }; var tone by remember { mutableStateOf("") }; var count by remember { mutableStateOf("") }; var rest by remember { mutableIntStateOf(0) }; var line by remember { mutableStateOf("") }; var over by remember { mutableStateOf(false) }
    val sets = remember { mutableStateListOf<JSONObject>() }; val shots = remember { mutableStateListOf<Shot>() }; val frames = remember { Channel<Seen>(1, BufferOverflow.DROP_OLDEST) }; val voice = remember { Voice(c) }; val scope = rememberCoroutineScope()
    var allowed by remember { mutableStateOf(ContextCompat.checkSelfPermission(c, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }; var denied by remember { mutableStateOf(false) }; var leave by remember { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = it; denied = !it }
    val it = items[i]; val nextI = minOf(i + 1, items.size - 1); val lastOne = i == items.size - 1

    fun end() { voice.stop(); if (sets.isEmpty()) close() else { over = true; rest = 0 } }
    suspend fun keep(): String { val r = Engine.obj(c, "finish", UUID.randomUUID().toString(), Store.today(), SystemClock.uptimeMillis()) ?: return ""
        val s = r.getJSONObject("set"); sets.add(s); r.o("replay")?.let { w -> if (replays.none { it.getString("ex") == w.getString("ex") }) replays.add(w) }; Store.state.getJSONArray("log").put(s); Store.save(false); if (Store.me != null) Store.scope.launch { runCatching { Store.sendSets(JSONArray().put(s)) } }; return r.getString("line") }
    fun go() { i = nextI; rest = 0; step = null; count = "" }
    suspend fun setOver() { line = keep(); if (lastOne) { end(); return }; val n = items[nextI]; rest = Engine.call(c, "rest", n.getString("id")).toInt(); voice.say("Set done. $line Rest. " + if (n.getString("id") == items[i].getString("id")) "Same again next." else "Next, ${n.getString("name")}.", true) }

    DisposableEffect(Unit) { val w = (c as ComponentActivity).window; w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); val bars = androidx.core.view.WindowCompat.getInsetsController(w, w.decorView); val before = bars.isAppearanceLightStatusBars; bars.isAppearanceLightStatusBars = false; onDispose { bars.isAppearanceLightStatusBars = before; w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); voice.close() } }
    LaunchedEffect(Unit) { if (!allowed) ask.launch(Manifest.permission.CAMERA) }
    if (allowed && !over) CameraFeed(front, frames) { say = it; tone = "bad" }
    LaunchedEffect(i) { start = Engine.obj(c, "begin", it.getString("id"), it.getInt("goal"), SystemClock.uptimeMillis()) }
    LaunchedEffect(rest > 0) { while (rest > 0) { delay(1000); if (rest == 1) { go(); break } else rest-- } }
    LaunchedEffect(over) { if (!over) for (f in frames) { seen = f
        if (rest > 0) { if (Engine.call(c, "raised", f.points.js(), f.t) == "yes") go(); continue }
        if (start == null) continue; val r = Engine.obj(c, "step", f.points.js(), f.t) ?: continue; step = r
        r.getString("say").takeIf { s -> s.isNotEmpty() }?.let { s -> say = (when (r.getString("tone")) { "bad" -> "✕ "; "good" -> if (r.getString("phase") == "live") "✓ " else ""; else -> "" }) + s; tone = r.getString("tone") }
        count = if (r.getString("phase") == "live") r.getInt("good").toString() else it2goal(items[i]); voice.say(r.getString("speak"), r.getBoolean("force"))
        if (r.getBoolean("buzz")) c.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createOneShot(120, VibrationEffect.DEFAULT_AMPLITUDE))
        if (r.getString("shot").isNotEmpty() && shots.size < 6) shots.add(Shot(withContext(Dispatchers.Default) { marked(f, r, front) }, r.getString("shot"), items[i].getString("name")))
        if (r.getBoolean("done")) setOver() } }
    BackHandler { if (over) close() else leave = true }

    Box(Modifier.fillMaxSize().background(Color(0xFF1B0B25))) {
        CompositionLocalProvider(LocalContentColor provides Color.White) { Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().background(Plum).statusBarsPadding().padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton({ leave = true }) { Text("Leave", color = Color.White) }
                Column(Modifier.weight(1f)) { Text(it.getString("name"), fontWeight = FontWeight.Bold); Text((if (it.getInt("of") > 1) "Set ${it.getInt("set")} of ${it.getInt("of")}. " else "") + "${i + 1} of ${items.size} in ${plan.getString("name")}", color = Color(0xFFDCCBE6), fontSize = 14.sp) }
                TextButton({ voiceOn = !voiceOn; Store.state.put("voice", voiceOn); Store.save(); if (!voiceOn) voice.stop() }) { Text(if (voiceOn) "Voice on" else "Voice off", color = Color.White) }
                TextButton({ front = !front; seen = null }) { Text("Flip", color = Color.White) }
            }
            Box(Modifier.weight(1f).fillMaxWidth()) {
                Stage(seen, if (rest > 0) null else step, front)
                if (denied) Column(Modifier.align(Alignment.Center).padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp), horizontalAlignment = Alignment.CenterHorizontally) { Text("The coach needs your camera to check your form. Video never leaves this phone."); Btn("Allow camera", fill = Marigold, ink = Plum) { ask.launch(Manifest.permission.CAMERA) }; Text("If nothing happens, allow Camera for Dworld Fit in your phone's settings.", fontSize = 14.sp) }
                else Text(say, Modifier.padding(14.dp).clip(RoundedCornerShape(18.dp)).background(when (tone) { "bad" -> Bad; "good" -> Good; else -> Color.White }).padding(horizontal = 18.dp, vertical = 13.dp).semantics { liveRegion = LiveRegionMode.Polite }, color = if (tone.isEmpty()) Plum else Color.White, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
            }
            Column(Modifier.fillMaxWidth().background(Plum).navigationBarsPadding().padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val bad = step?.optJSONArray("bad").objects().map { b -> b.getString("id") }; val live = step?.optString("phase") == "live"
                Steps(start?.optJSONArray("seq").strings(), step?.optJSONArray("steps").strings())
                @OptIn(ExperimentalLayoutApi::class) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { start?.getJSONArray("checks").objects().forEach { k -> Text(k.getString("label"), Modifier.clip(RoundedCornerShape(14.dp)).background(if (!live) Color(0xFF46305A) else if (k.getString("id") in bad) Bad else Good).padding(horizontal = 12.dp, vertical = 5.dp), fontSize = 14.sp, fontWeight = FontWeight.SemiBold) } }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) { Num(count.ifEmpty { it2goal(it) }, 72.sp); Text((if (it.getBoolean("hold")) (if (live) "good seconds of " else "seconds to hold") else (if (live) "good reps of " else "clean reps to do")) + (if (live) it2goal(it) else ""), Modifier.weight(1f), color = Color(0xFFDCCBE6))
                    Figure(it.getString("id"), Modifier.size(88.dp).clip(RoundedCornerShape(16.dp)).background(groupColor(it.getString("group"))), groupColor(it.getString("group"))) }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { Btn("Finish set", Modifier.weight(1f), fill = Marigold, ink = Plum) { scope.launch { setOver() } }; Btn("Skip", alt = true, line = Color.White) { if (lastOne) end() else go() } }
            }
        } }
        CompositionLocalProvider(LocalContentColor provides Plum) {
            if (rest > 0) { val n = items[nextI]; Column(Modifier.fillMaxSize().background(groupColor(n.getString("group"))).safeDrawingPadding().padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
                if (line.isNotEmpty()) Text(line); Num(rest.toString(), 120.sp); val same = n.getString("id") == it.getString("id"); H2(if (same) "Set ${n.getInt("set")} of ${n.getInt("of")} next" else "Next: ${n.getString("name")}"); Text(if (same) "${n.getString("text")} again. Shake your arms and legs loose." else "${n.getInt("of")} set${if (n.getInt("of") > 1) "s" else ""} of ${n.getString("text")}."); Text("Raise one hand above your head to start now.", fontWeight = FontWeight.Bold); Figure(n.getString("id"), Modifier.fillMaxWidth().height(220.dp), groupColor(n.getString("group"))); Btn("Start now", Modifier.fillMaxWidth(), fill = Plum, ink = Color.White) { go() } } }
            if (over) Report(sets, shots, replays) { close() }
        }
    }
    if (leave) AlertDialog({ leave = false }, title = { H2("Leave this session?") }, text = { Text("Finished sets are saved.") }, confirmButton = { TextButton({ leave = false; scope.launch { keep(); end() } }) { Text("Leave") } }, dismissButton = { TextButton({ leave = false }) { Text("Keep training") } })
}
private fun it2goal(i: JSONObject) = i.getInt("goal").toString()

@Composable private fun CameraFeed(front: Boolean, out: Channel<Seen>, fail: (String) -> Unit) {
    val c = LocalContext.current
    DisposableEffect(front) {
        val tracker = Tracker(c, out); tracker.open(); var provider: ProcessCameraProvider? = null; val job = CoroutineScope(Dispatchers.Main).launch {
            try { val p = ProcessCameraProvider.awaitInstance(c); provider = p; val want = if (front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
                val analysis = ImageAnalysis.Builder().setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).build()).setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888).build()
                analysis.setAnalyzer(tracker.executor) { tracker.use(it) }; p.unbindAll()
                p.bindToLifecycle(c as ComponentActivity, if (p.hasCamera(want)) want else if (front) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA, analysis)
            } catch (e: Exception) { if (e !is kotlinx.coroutines.CancellationException) fail("The camera could not start. Close other camera apps and try again.") } }
        onDispose { job.cancel(); provider?.unbindAll(); tracker.close() }
    }
}

private val BONES = listOf(11 to 12, 11 to 23, 12 to 24, 23 to 24, 11 to 13, 13 to 15, 12 to 14, 14 to 16, 23 to 25, 25 to 27, 24 to 26, 26 to 28, 27 to 31, 28 to 32)
@Composable private fun Stage(s: Seen?, r: JSONObject?, front: Boolean) { val beat by produceState(0f) { while (true) withFrameMillis { value = it % 900 / 900f } }
    Canvas(Modifier.fillMaxSize()) { s?.let { drawSeen(it, r, front, beat) } } }

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawSeen(s: Seen, r: JSONObject?, front: Boolean, beat: Float) {
    val asp = s.bitmap.width.toFloat() / s.bitmap.height; val h = min(size.height, size.width / asp); val w = h * asp; val ox = (size.width - w) / 2; val oy = (size.height - h) / 2; val u = density
    withTransform({ if (front) scale(-1f, 1f) }) { drawImage(s.bitmap.asImageBitmap(), dstOffset = IntOffset(ox.toInt(), oy.toInt()), dstSize = IntSize(w.toInt(), h.toInt())) }
    val p = s.points; if (p.isEmpty() || r == null) return
    fun f(x: Float, y: Float) = Offset(ox + (if (front) asp - x else x) * h, oy + y * h)
    fun at(i: Int) = f(p[i * 3], p[i * 3 + 1])
    val ids = r.getJSONArray("ids").let { a -> (0 until a.length()).map { a.getJSONArray(it).ints() } }; val on = r.getBoolean("on"); val green = Color(0xFF3DF08A); val red = Color(0xFFFF2F4B)
    for (pass in 0..1) for ((a, b) in BONES) { if (p[a * 3 + 2] < .5f || p[b * 3 + 2] < .5f) continue; val bad = ids.any { a in it && b in it }; drawLine(if (pass == 0) Plum else if (bad) red else if (on) green else Color.White, at(a), at(b), ((if (bad) 10 else 5) + (if (pass == 0) 4 else 0)) * u, StrokeCap.Round) }
    for (i in BONES.flatMap { listOf(it.first, it.second) }.toSet()) { if (p[i * 3 + 2] < .5f) continue; val bad = ids.any { i in it }; drawCircle(Plum, (if (bad) 13 else 7) * u, at(i)); drawCircle(if (bad) red else if (on) green else Color.White, (if (bad) 10 else 5) * u, at(i)) }
    r.getJSONArray("bad").objects().forEachIndexed { n, b -> val x = b.getJSONArray("fix").floats(); for (k in 0 until x.size / 2 - 1) drawLine(green, f(x[k * 2], x[k * 2 + 1]), f(x[k * 2 + 2], x[k * 2 + 3]), 5 * u, StrokeCap.Round, PathEffect.dashPathEffect(floatArrayOf(10 * u, 9 * u)))
        val m = b.getJSONArray("arrow").floats(); if (n < 2 && m.size == 4) { val a = f(m[0], m[1]); val z = f(m[2], m[3]); val d = hypot(z.x - a.x, z.y - a.y); if (d > 14 * u) { val k = .45f + .55f * beat; val e = Offset(a.x + (z.x - a.x) * k, a.y + (z.y - a.y) * k); val g = atan2(z.y - a.y, z.x - a.x); val q = min(22 * u, 12 * u + d * .08f)
            for ((c, t) in listOf(Plum to 15f, Color(0xFFFFE14D) to 8f)) { drawLine(c, a, e, t * u, StrokeCap.Round); for (v in listOf(2.36f, -2.36f)) drawLine(c, e, Offset(e.x + cos(g + v) * q * 1.4f, e.y + sin(g + v) * q * 1.4f), t * u, StrokeCap.Round) } } } }
}
private fun marked(s: Seen, r: JSONObject, front: Boolean): Bitmap { val h = 480; val w = h * s.bitmap.width / s.bitmap.height; val out = ImageBitmap(w, h)
    androidx.compose.ui.graphics.drawscope.CanvasDrawScope().draw(androidx.compose.ui.unit.Density(1f), androidx.compose.ui.unit.LayoutDirection.Ltr, Canvas(out), Size(w.toFloat(), h.toFloat())) { drawSeen(s, r, front, 1f) }; return out.asAndroidBitmap() }

@Composable private fun Report(sets: List<JSONObject>, shots: List<Shot>, replays: List<JSONObject>, done: () -> Unit) {
    val avg = sets.map { it.getInt("score") }.average().toInt(); val reps = sets.filter { !it.getBoolean("hold") }.sumOf { it.getInt("good") }; val held = sets.filter { it.getBoolean("hold") }.sumOf { it.getInt("good") }
    val names = Store.catalog?.getJSONArray("moves").objects().associate { it.getString("id") to it.getString("name") }; val top = mutableMapOf<String, Int>()
    for (s in sets) { val a = s.getJSONArray("faults"); for (k in 0 until a.length()) { val f = a.getJSONArray(k); val key = "${names[s.getString("ex")]}: ${f.getString(0).lowercase()}"; top[key] = (top[key] ?: 0) + f.getInt(1) } }
    Column(Modifier.fillMaxSize().background(Marigold).verticalScroll(rememberScrollState()).safeDrawingPadding().padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        H1(if (avg >= 85) "Clean work" else if (avg >= 60) "Good session" else "Session done"); Text(listOfNotNull(if (reps > 0) "$reps good reps" else null, if (held > 0) "$held steady seconds" else null, "${sets.size} set${if (sets.size > 1) "s" else ""}").joinToString(", ") + ".")
        Text("$avg%", fontFamily = remember(avg) { wide((50 + avg).toFloat()) }, fontSize = 80.sp, lineHeight = 80.sp, maxLines = 1); Text("of your movement had good form."); Text("+${sets.sumOf { it.getInt("pts") }} points", fontWeight = FontWeight.Bold)
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.White).padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { H3(if (top.isEmpty()) "No mistakes this time" else "Fix these next time"); if (top.isEmpty()) Text("Your next session will ask for a little more.") else top.entries.sortedByDescending { it.value }.take(3).forEach { Row { Text(it.key, Modifier.weight(1f)); Text("${it.value}×", fontWeight = FontWeight.Bold) } } }
        if (replays.isNotEmpty()) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.White).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) { H3("See what you missed"); Text("Your movement is on the left. The coach shows it right on the right.", fontSize = 14.sp)
            replays.takeLast(4).forEach { w -> val group = Store.catalog?.getJSONArray("moves").objects().firstOrNull { it.getString("id") == w.getString("ex") }?.getString("group") ?: ""; Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Replay(w, Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(14.dp)).background(Plum)); Figure(w.getString("ex"), Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(14.dp)).background(groupColor(group)), groupColor(group)) }; Text("${w.getString("name")}, rep ${w.getInt("n")}. ${w.getString("text")}") } }
        shots.forEach { Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) { Image(it.picture.asImageBitmap(), "Your position when this mistake happened", Modifier.width(130.dp).clip(RoundedCornerShape(14.dp))); Column { H3(it.exercise); Text(it.tip) } } }
        if (shots.isNotEmpty()) Text("These pictures stay on this phone and disappear when you close this page.", fontSize = 14.sp); Btn("Done", Modifier.fillMaxWidth(), fill = Plum, ink = Color.White) { done() }
    }
}

/** Plays one recorded repetition again as a skeleton, with the wrong parts in red. */
@Composable private fun Replay(w: JSONObject, m: Modifier) {
    class F(val t: Int, val p: FloatArray, val bad: List<Int>)
    val fr = remember(w) { w.getJSONArray("frames").objects().map { F(it.getInt("t"), it.getJSONArray("p").floats(), it.getJSONArray("bad").ints()) } }
    val box = remember(w) { var a = 9f; var b = -9f; var c = 9f; var d = -9f; for (f in fr) for (i in 11..32) if (f.p[i * 3 + 2] > .4f) { a = min(a, f.p[i * 3]); b = max(b, f.p[i * 3]); c = min(c, f.p[i * 3 + 1]); d = max(d, f.p[i * 3 + 1]) }; floatArrayOf(a - .06f, c - .16f, b + .06f, d + .05f) }
    val t by produceState(0L) { while (true) withFrameMillis { value = it } }
    Canvas(m) { val at = (t % (fr.last().t + 700)).toInt(); val f = fr.lastOrNull { it.t <= at } ?: fr[0]; val z = min(size.width / (box[2] - box[0]), size.height / (box[3] - box[1])); fun q(i: Int) = Offset(size.width / 2 + (f.p[i * 3] - (box[0] + box[2]) / 2) * z, size.height - (box[3] - f.p[i * 3 + 1]) * z)
        for ((a, b) in BONES) if (f.p[a * 3 + 2] > .4f && f.p[b * 3 + 2] > .4f) drawLine(if (a in f.bad && b in f.bad) Color(0xFFFF2F4B) else Color.White, q(a), q(b), 6.dp.toPx(), StrokeCap.Round); drawCircle(Color.White, z * .05f, q(0)) }
}
