package store.dworld.fit

import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import androidx.core.graphics.toColorInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.OutputStream
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.hypot

/** The person's plan book. The same pages are shown on screen and saved as a PDF. */
class Book(c: Context, json: JSONObject) {
    private val fonts: Map<String, Typeface> = mapOf("d" to R.font.pdf_d, "r" to R.font.pdf_r, "b" to R.font.pdf_b).mapValues { ResourcesCompat.getFont(c, it.value)!! }
    private val pages = json.getJSONArray("pages").objects()
    val size get() = pages.size
    fun draw(cv: android.graphics.Canvas, n: Int) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG); val page = pages[n]; p.color = page.getString("bg").toColorInt(); cv.drawRect(0f, 0f, 595f, 842f, p); val ops = page.getJSONArray("ops")
        for (i in 0 until ops.length()) { val o = ops.getJSONArray(i)
            when (o.getString(0)) {
                "r" -> { p.color = o.getString(6).toColorInt(); val r = o.f(5); cv.drawRoundRect(RectF(o.f(1), o.f(2), o.f(1) + o.f(3), o.f(2) + o.f(4)), r, r, p) }
                "t" -> { p.typeface = fonts[o.getString(3)]; p.textSize = o.f(4); p.color = o.getString(5).toColorInt(); cv.drawText(o.getString(6), o.f(1), o.f(2), p) }
                "c" -> { p.color = o.getString(7).toColorInt(); limb(cv, p, o.f(1), o.f(2), o.f(3), o.f(4), o.f(5), o.f(6)) }
            } }
    }
    fun pdf(out: OutputStream) { val d = PdfDocument(); for (n in 0 until size) { val g = d.startPage(PdfDocument.PageInfo.Builder(595, 842, n + 1).create()); draw(g.canvas, n); d.finishPage(g) }; d.writeTo(out); d.close() }
}
private fun JSONArray.f(i: Int) = getDouble(i).toFloat()
private fun limb(cv: android.graphics.Canvas, p: Paint, a: Float, b: Float, r: Float, c: Float, d: Float, s: Float) {
    val len = hypot(c - a, d - b).coerceAtLeast(1e-4f); val an = atan2(d - b, c - a); val be = acos(((r - s) / len).coerceIn(-1f, 1f))
    fun at(x: Float, y: Float, q: Float, g: Float) = floatArrayOf(x + q * kotlin.math.cos(g), y + q * kotlin.math.sin(g))
    val k = listOf(at(a, b, r, an + be), at(c, d, s, an + be), at(c, d, s, an - be), at(a, b, r, an - be))
    cv.drawPath(Path().apply { k.forEachIndexed { i, v -> if (i == 0) moveTo(v[0], v[1]) else lineTo(v[0], v[1]) }; close() }, p); cv.drawCircle(a, b, r, p); cv.drawCircle(c, d, s, p)
}

@Composable fun PlanBook(go: (String) -> Unit) {
    val c = LocalContext.current; val scope = rememberCoroutineScope()
    val book by produceState<Book?>(null) { val j = Engine.obj(c, "book", Store.state.toString(), Store.me?.optString("name")?.substringBefore(" ") ?: "", Store.today()); value = withContext(Dispatchers.Default) { j?.let { Book(c, it) } } }
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri -> if (uri != null) scope.launch { val ok = withContext(Dispatchers.IO) { runCatching { c.contentResolver.openOutputStream(uri)!!.use { o -> book!!.pdf(o) } }.isSuccess }; tell(if (ok) "Your PDF is saved" else "The PDF could not be saved. Try another folder.") } }
    fun share() { scope.launch { val f = withContext(Dispatchers.IO) { File(c.cacheDir, "plans").apply { mkdirs() }.let { File(it, "Dworld-Fit-plan.pdf") }.also { x -> x.outputStream().use { book!!.pdf(it) } } }
        c.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, FileProvider.getUriForFile(c, c.packageName + ".files", f)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Share your plan")) } }
    Column(Modifier.fillMaxSize().statusBarsPadding().padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.padding(horizontal = 20.dp)) { TextButton({ go("today") }, contentPadding = PaddingValues(0.dp)) { Text("Back to Today", fontWeight = FontWeight.SemiBold) }; H1("Your plan") }
        val b = book
        if (b == null) Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = look.ink) }
        else { val pager = rememberPagerState { b.size }
            HorizontalPager(pager, Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 30.dp), pageSpacing = 14.dp) { n -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Canvas(Modifier.aspectRatio(595f / 842f, matchHeightConstraintsFirst = false).clip(RoundedCornerShape(16.dp)).semantics { contentDescription = "Plan page ${n + 1} of ${b.size}" }) { drawIntoCanvas { val z = size.width / 595f; it.nativeCanvas.save(); it.nativeCanvas.scale(z, z); b.draw(it.nativeCanvas, n); it.nativeCanvas.restore() } } } }
            Soft("Page ${pager.currentPage + 1} of ${b.size}. Swipe to turn.", Modifier.padding(horizontal = 20.dp))
            Row(Modifier.padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) { Btn("Save as PDF", Modifier.weight(1f)) { save.launch("Dworld-Fit-plan.pdf") }; Btn("Share", alt = true) { share() } } }
    }
}
