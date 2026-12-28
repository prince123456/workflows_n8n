import Foundation
import UserNotifications

/// One quiet reminder on training days that are not finished yet. Works offline.
enum Reminder {
    static var on: Bool { get { UserDefaults.standard.bool(forKey: "remind") } set { UserDefaults.standard.set(newValue, forKey: "remind"); if !newValue { UNUserNotificationCenter.current().removeAllPendingNotificationRequests() } } }
    static func ask() async -> Bool { (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) ?? false }
    static func schedule(_ nudges: J) {
        guard on else { return }
        let c = UNUserNotificationCenter.current(); c.removeAllPendingNotificationRequests()
        let t = J(Store.shared.state["remind"]).s.split(separator: ":").compactMap { Int($0) }; let h = t.first ?? 18, m = t.count > 1 ? t[1] : 30
        for (day, v) in nudges.dict {
            let p = day.split(separator: "-").compactMap { Int($0) }; guard p.count == 3 else { continue }
            let n = J(v); let k = UNMutableNotificationContent(); k.title = n["title"].s; k.body = n["body"].s; k.sound = .default
            var d = DateComponents(); d.calendar = Calendar(identifier: .gregorian); d.year = p[0]; d.month = p[1]; d.day = p[2]; d.hour = h; d.minute = m
            guard let at = d.date, at > .now else { continue }
            c.add(UNNotificationRequest(identifier: "fit-" + day, content: k, trigger: UNCalendarNotificationTrigger(dateMatching: d, repeats: false)))
        }
    }
}
