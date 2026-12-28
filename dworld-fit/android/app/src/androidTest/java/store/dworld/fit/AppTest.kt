package store.dworld.fit

import android.graphics.BitmapFactory
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/** Runs on a real Android system: the rules, the body tracker, and a walk through the app. */
@RunWith(AndroidJUnit4::class)
class AppTest {
    private val ins = InstrumentationRegistry.getInstrumentation(); private val c = ins.targetContext

    @Test fun coachCountsAndCatchesMistakes() = runBlocking {
        for (id in listOf("squat", "pushup", "tree", "kneeraise")) { val hold = id == "tree"; Engine.obj(c, "begin", id, 3, 0); var done = false; var caught = 0; var t = 1L; var calls = 0; val at = SystemClock.elapsedRealtime()
            while (!done && t < 90000) { val p = JSONArray(Engine.call(c, "demo", id, t)); val r = Engine.obj(c, "step", p, t)!!; if (r.getJSONArray("bad").length() > 0) caught++; done = r.getBoolean("done"); t += 60; calls++ }
            assertTrue("$id did not finish", done); assertTrue("$id caught nothing", caught > 0); assertEquals(hold, Engine.obj(c, "finish", "test-$id", "2026-12-27", t)!!.getJSONObject("set").getBoolean("hold")); println("FIT $id ok, ${(SystemClock.elapsedRealtime() - at) / calls} ms a frame") }
    }
    @Test fun trackerFindsABody() {
        val bmp = ins.context.assets.open("person.png").use { BitmapFactory.decodeStream(it) }
        PoseLandmarker.createFromOptions(c, PoseLandmarker.PoseLandmarkerOptions.builder().setBaseOptions(BaseOptions.builder().setModelAssetPath("pose_landmarker_lite.task").build()).setRunningMode(RunningMode.VIDEO).build()).use { p ->
            var n = 0; val at = SystemClock.elapsedRealtime(); for (k in 1..5L) n = Tracker.find(p, bmp, k * 40).points.size; println("FIT tracker $n values, ${(SystemClock.elapsedRealtime() - at) / 5} ms a picture"); assertEquals(99, n) }
    }
    @Test fun walkThroughTheApp() {
        val d = UiDevice.getInstance(ins); val dir = File(c.getExternalFilesDir(null), "shots").apply { mkdirs() }
    fun shot(n: String) { SystemClock.sleep(900); d.takeScreenshot(File(dir, "$n.png")) }
        fun tap(t: String) { val o = d.wait(Until.findObject(By.text(t)), 20000) ?: run { shot("missing"); fail("Could not find: $t"); return }; try { o.click() } catch (e: androidx.test.uiautomator.StaleObjectException) { SystemClock.sleep(600); d.wait(Until.findObject(By.text(t)), 5000)?.click() }; SystemClock.sleep(700) }
        fun see(b: androidx.test.uiautomator.BySelector) { if (d.wait(Until.hasObject(b), 20000) != true) { shot("missing"); fail("Not on screen: $b") } }
        d.executeShellCommand("settings put global hide_error_dialogs 1"); d.executeShellCommand("am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS"); d.findObject(By.text("Wait"))?.click()
        ins.uiAutomation.grantRuntimePermission(c.packageName, "android.permission.CAMERA")
        c.startActivity(c.packageManager.getLaunchIntentForPackage(c.packageName)!!.addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TASK or android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
        d.wait(Until.hasObject(By.text("Build my plan")), 30000); shot("1-welcome"); tap("Build my plan"); tap("Lose weight"); shot("2-goal"); tap("Continue"); val boxes = d.wait(Until.findObjects(By.clazz("android.widget.EditText")), 10000); listOf("172", "82", "29").forEachIndexed { i, t -> boxes[i].text = t }; see(By.textContains("27.7")); shot("11-body"); d.swipe(d.displayWidth / 2, d.displayHeight * 2 / 3, d.displayWidth / 2, d.displayHeight / 4, 30); shot("14-target"); tap("Continue"); for (x in listOf("Tue", "Thu", "Sat", "Sun")) tap(x); shot("3-days"); tap("Continue"); tap("Continue"); tap("Show my plan")
        see(By.text("Save as PDF")); shot("12-plan"); tap("Today"); see(By.textStartsWith("Start day")); shot("4-today"); val pdf = java.io.ByteArrayOutputStream(); runBlocking { Book(c, Engine.obj(c, "book", Store.state.toString(), "Asha", Store.today())!!).pdf(pdf) }; assertTrue("pdf ${pdf.size()}", pdf.size() > 20000); println("FIT pdf ${pdf.size()} bytes"); tap("Train"); shot("5-train"); tap("Food"); shot("6-food"); tap("Coach"); shot("7-coach"); tap("You"); shot("8-you"); tap("Rewards and challenges"); shot("9-challenges")
        tap("Today"); d.wait(Until.findObject(By.textStartsWith("Start day")), 9000).click(); SystemClock.sleep(900); shot("13-day"); tap("Open camera and start"); tap("I am ready"); SystemClock.sleep(9000); shot("10-session"); see(By.text("Finish set")); tap("Leave"); assertTrue(d.wait(Until.hasObject(By.text("Leave this session?")), 5000))
    }
}
