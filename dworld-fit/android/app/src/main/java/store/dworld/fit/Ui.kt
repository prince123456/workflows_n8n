@file:OptIn(ExperimentalTextApi::class)
package store.dworld.fit

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import org.json.JSONArray
import kotlin.math.abs
import kotlin.math.min

val Plum = Color(0xFF2A1238); val Marigold = Color(0xFFFFB21A); val Good = Color(0xFF0E8A50); val Bad = Color(0xFFD3152F)
fun wide(w: Float) = FontFamily(Font(R.font.anybody, FontWeight.ExtraBold, variationSettings = FontVariation.Settings(FontVariation.weight(800), FontVariation.width(w))))
val Display = wide(112f)
val Body = FontFamily(listOf(400, 500, 600, 700).map { Font(R.font.instrument, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it))) })
fun groupColor(g: String) = when (g) { "Yoga" -> Color(0xFFF7A8C4); "Core" -> Color(0xFFFF9478); "Cardio" -> Color(0xFF6CCBFF); else -> Marigold }

data class Look(val ink: Color, val soft: Color, val page: Color, val card: Color, val line: Color, val tint: Color, val btn: Color, val onBtn: Color, val bad: Color)
val LocalLook = staticCompositionLocalOf { Look(Plum, Color(0xFF6B5578), Color(0xFFF4F1F8), Color.White, Color(0xFFDCD3E4), Color(0xFFECE5F3), Plum, Color.White, Bad) }
val look @Composable get() = LocalLook.current

@Composable fun FitTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val l = if (dark) Look(Color(0xFFF6EFFA), Color(0xFFBFA9CC), Color(0xFF1B0B25), Color(0xFF2A1538), Color(0xFF46305A), Color(0xFF371D49), Marigold, Plum, Color(0xFFFF7285)) else LocalLook.current
    val s = (if (dark) darkColorScheme() else lightColorScheme()).copy(primary = l.btn, onPrimary = l.onBtn, background = l.page, surface = l.card, onSurface = l.ink, onBackground = l.ink, onSurfaceVariant = l.soft, outline = l.line, surfaceContainer = l.card, surfaceContainerHigh = l.card, secondaryContainer = l.tint, onSecondaryContainer = l.ink)
    CompositionLocalProvider(LocalLook provides l) { MaterialTheme(colorScheme = s) { CompositionLocalProvider(LocalContentColor provides l.ink, LocalTextStyle provides TextStyle(fontFamily = Body, fontSize = 16.sp, lineHeight = 23.sp), content = content) } }
}
@Composable fun H1(t: String, m: Modifier = Modifier) = Text(t, m.semantics { heading() }, fontFamily = Display, fontSize = 38.sp, lineHeight = 39.sp, letterSpacing = (-.5).sp)
@Composable fun H2(t: String, m: Modifier = Modifier) = Text(t, m.semantics { heading() }, fontFamily = Display, fontSize = 23.sp, lineHeight = 26.sp)
@Composable fun H3(t: String, m: Modifier = Modifier) = Text(t, m, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
@Composable fun Soft(t: String, m: Modifier = Modifier) = Text(t, m, color = look.soft, fontSize = 14.sp, lineHeight = 20.sp)
@Composable fun Num(t: String, size: TextUnit = 36.sp, m: Modifier = Modifier) = Text(t, m, fontFamily = Display, fontSize = size, lineHeight = size)

@Composable fun Btn(t: String, m: Modifier = Modifier, alt: Boolean = false, small: Boolean = false, on: Boolean = true, fill: Color = look.btn, ink: Color = look.onBtn, line: Color = look.ink, click: () -> Unit) {
    val s = RoundedCornerShape(28.dp)
    Box(m.heightIn(min = if (small) 48.dp else 54.dp).clip(s).then(if (alt) Modifier.border(2.dp, line, s) else Modifier.background(if (on) fill else fill.copy(alpha = .4f))).clickable(enabled = on, role = Role.Button, onClick = click).padding(horizontal = if (small) 18.dp else 24.dp, vertical = 8.dp), contentAlignment = Alignment.Center) {
        Text(t, color = if (alt) line else ink, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
    }
}
@Composable fun Chip(t: String, on: Boolean, m: Modifier = Modifier, click: () -> Unit) = Box(m.heightIn(min = 48.dp).clip(RoundedCornerShape(24.dp)).background(if (on) look.btn else look.tint).clickable(role = Role.Checkbox, onClick = click).semantics { this[androidx.compose.ui.semantics.SemanticsProperties.Selected] = on }.padding(horizontal = 17.dp), contentAlignment = Alignment.Center) { Text(t, color = if (on) look.onBtn else look.ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp) }
@Composable fun Panel(m: Modifier = Modifier, warn: Boolean = false, c: @Composable ColumnScope.() -> Unit) = Column(m.fillMaxWidth().clip(RoundedCornerShape(20.dp)).then(if (warn) Modifier.border(2.dp, look.bad, RoundedCornerShape(20.dp)) else Modifier.background(look.card)).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = c)
@Composable fun Meter(v: Float) = Box(Modifier.fillMaxWidth().height(12.dp).clip(RoundedCornerShape(6.dp)).background(look.tint)) { Box(Modifier.fillMaxWidth(v.coerceIn(0f, 1f)).fillMaxHeight().clip(RoundedCornerShape(6.dp)).background(look.ink)) }
@Composable fun Row2(title: String, sub: String, end: String = "›", click: (() -> Unit)? = null, lead: (@Composable () -> Unit)? = null) = Column {
    Row(Modifier.fillMaxWidth().then(if (click != null) Modifier.clickable(onClick = click) else Modifier).heightIn(min = 60.dp).padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) { lead?.invoke(); Column(Modifier.weight(1f)) { H3(title); if (sub.isNotEmpty()) Soft(sub) }; if (end.isNotEmpty()) Text(end, fontWeight = FontWeight.Bold) }
    HorizontalDivider(color = look.line)
}

/** The coach figure. Every exercise is a short loop of body positions from the shared rules. */
class Moves(val box: FloatArray, val front: Boolean, val frames: List<FloatArray>)
fun JSONArray.floats() = FloatArray(length()) { getDouble(it).toFloat() }
private val cache = mutableMapOf<String, Moves>()
@Composable fun moves(id: String): Moves? { val c = LocalContext.current; return produceState(cache[id], id) { value = cache[id] ?: runCatching { Engine.obj(c, "frames", id)!!.let { o -> Moves(o.getJSONArray("box").floats(), o.getBoolean("front"), o.getJSONArray("frames").let { a -> (0 until a.length()).map { a.getJSONArray(it).floats() } }) } }.getOrNull()?.also { cache[id] = it } }.value }

@Composable fun Figure(id: String, m: Modifier = Modifier, bg: Color = Marigold, moving: Boolean = true) {
    val mv = moves(id); var t by remember { mutableFloatStateOf(0f) }
    val scale = android.provider.Settings.Global.getFloat(LocalContext.current.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
    val run = moving && scale > 0f && (mv?.frames?.size ?: 0) > 1
    LaunchedEffect(id, run) { if (run) while (true) withFrameMillis { t = it % 3400 / 3400f } }
    Canvas(m) { mv ?: return@Canvas; val b = mv.box; val z = min(size.width / (b[2] - b[0]), size.height / (b[3] - b[1])) * .94f; val n = mv.frames.size
        val x = if (run) t * n else n * .45f; val i = x.toInt() % n; val k = x - x.toInt(); val a = mv.frames[i]; val c = mv.frames[(i + 1) % n]
        val p = FloatArray(99) { if (it % 3 == 2) a[it] else a[it] + (c[it] - a[it]) * k }
        body(p, z, bg) { q, w -> Offset(size.width / 2 + (q - (b[0] + b[2]) / 2) * z, size.height - (b[3] - w) * z) } }
}
fun DrawScope.body(p: FloatArray, u: Float, bg: Color, f: (Float, Float) -> Offset) {
    fun at(i: Int) = f(p[i * 3], p[i * 3 + 1])
    fun line(w: Float, c: Color, vararg ids: Int) { if (ids.any { p[it * 3 + 2] < .4f }) return; val path = Path(); ids.forEachIndexed { n, i -> at(i).let { if (n == 0) path.moveTo(it.x, it.y) else path.lineTo(it.x, it.y) } }; drawPath(path, c, style = Stroke(w * u, cap = StrokeCap.Round, join = StrokeJoin.Round)) }
    val front = abs(p[33] - p[36]) > .08f; val far = if (front) Plum else Color(0xFF7A5A78)
    line(.052f, far, 23, 25, 27, 31); line(.042f, far, 11, 13, 15); line(.075f, Plum, 11, 12, 24, 23, 11)
    if (front) drawPath(Path().apply { listOf(11, 12, 24, 23).forEachIndexed { n, i -> at(i).let { if (n == 0) moveTo(it.x, it.y) else lineTo(it.x, it.y) } }; close() }, Plum)
    line(.088f, Plum, 12, 24); line(.056f, Plum, 24, 26, 28, 32); if (!front) line(.062f, bg, 12, 14, 16); line(.042f, Plum, 12, 14, 16)
    drawCircle(Plum, .054f * u, f((p[21] + p[24]) / 2, (p[22] + p[25]) / 2))
}
