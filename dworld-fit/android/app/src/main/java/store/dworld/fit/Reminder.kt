package store.dworld.fit

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId

/** One quiet reminder on training days that are not finished yet. Works offline. */
class Reminder : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { if (i.action == TIME) show(c); schedule(c) }

    companion object {
        private const val TIME = "store.dworld.fit.REMIND"
        private fun prefs(c: Context) = c.getSharedPreferences("fit", Context.MODE_PRIVATE)
        fun isOn(c: Context) = prefs(c).getBoolean("remind_on", false)
        fun turn(c: Context, on: Boolean) { prefs(c).edit().putBoolean("remind_on", on).apply(); schedule(c) }
        fun allowed(c: Context) = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

        fun schedule(c: Context) {
            val am = c.getSystemService(AlarmManager::class.java)
            val pi = PendingIntent.getBroadcast(c, 1, Intent(c, Reminder::class.java).setAction(TIME), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            am.cancel(pi); if (!isOn(c)) return
            val at = runCatching { LocalTime.parse(Store.state.optString("remind", "18:30")) }.getOrElse { LocalTime.of(18, 30) }
            var next = LocalDateTime.of(LocalDate.now(), at); if (!next.isAfter(LocalDateTime.now())) next = next.plusDays(1)
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), pi)
        }
        private fun show(c: Context) {
            if (!allowed(c)) return; val today = LocalDate.now().toString()
            if (Store.state.optJSONArray("log").objects().any { it.optString("day") == today }) return
            val n = runCatching { JSONObject(prefs(c).getString("nudges", "{}")!!) }.getOrNull()?.o(today) ?: return
            val nm = c.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel("daily", "Training reminders", NotificationManager.IMPORTANCE_DEFAULT))
            val open = PendingIntent.getActivity(c, 2, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
            nm.notify(1, NotificationCompat.Builder(c, "daily").setSmallIcon(R.drawable.ic_fg).setColor(0xFF2A1238.toInt()).setContentTitle(n.getString("title")).setContentText(n.getString("body"))
                .setStyle(NotificationCompat.BigTextStyle().bigText(n.getString("body"))).setContentIntent(open).setAutoCancel(true).build())
        }
    }
}
