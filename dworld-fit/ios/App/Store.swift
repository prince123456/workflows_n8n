import SwiftUI
import Security

struct ApiError: LocalizedError { let text: String; let code: Int; var errorDescription: String? { text } }

/// The person's data, in the same shape as the website, so one account works everywhere.
@Observable final class Store {
    static let shared = Store()
    var state: [String: Any] = [:]
    var me: J?
    var day: J?
    var catalog = J(nil)
    var config = J(nil)
    var toast = ""
    private var push: Task<Void, Never>?
    private var hush: Task<Void, Never>?
    private let file = URL.applicationSupportDirectory.appending(path: "state.json")

    var hasPlan: Bool { state["profile"] is [String: Any] }
    var profile: [String: Any] { state["profile"] as? [String: Any] ?? [:] }
    var pro: Bool { me?["pro"].b ?? false }
    var hideNumbers: Bool { J(state["hide"]).b }
    var firstName: String { me?["name"].s.split(separator: " ").first.map(String.init) ?? "" }

    private init() { load() }
    private func load() {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-fresh") { try? FileManager.default.removeItem(at: file) }
        #endif
        state = (try? Data(contentsOf: file)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
        let fresh = J.read(#"{"log":[],"food":{},"swaps":{},"joins":[],"weights":[],"voice":true,"remind":"18:30","hide":false,"board":false,"stamp":0}"#).dict
        for (k, v) in fresh where state[k] == nil { state[k] = v }
    }
    static func iso(_ d: Date = .now) -> String { let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f.string(from: d) }
    static func iso(daysFromNow n: Int) -> String { iso(Calendar.current.date(byAdding: .day, value: n, to: .now) ?? .now) }
    static var tz: Int { TimeZone.current.secondsFromGMT() / 60 }

    func tell(_ t: String) { toast = t; hush?.cancel(); hush = Task { try? await Task.sleep(for: .seconds(3.5)); if !Task.isCancelled { toast = "" } } }
    func act(_ done: String = "", _ work: @escaping () async throws -> Void) { Task { do { try await work(); if !done.isEmpty { tell(done) } } catch { tell(error.localizedDescription) } } }

    func refresh() {
        let e = Engine.shared
        if !catalog.ok { catalog = e.obj("catalog") }
        day = hasPlan ? e.obj("view", J.text(state), me.map { J.text($0.dict) } ?? "null", Self.iso()) : nil
        if hasPlan { Reminder.schedule(e.obj("nudges", J.text(state), Self.iso())) }
    }
    func save(sync: Bool = true) {
        if sync { state["stamp"] = Int(Date.now.timeIntervalSince1970 * 1000) }
        try? FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
        try? JSONSerialization.data(withJSONObject: state).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        refresh()
        if sync, me != nil { push?.cancel(); push = Task { try? await Task.sleep(for: .seconds(0.9)); if !Task.isCancelled { try? await pushState() } } }
    }
    func pushState() async throws { _ = try await api("PUT", "state", ["tz": Self.tz, "state": Engine.shared.obj("cloud", J.text(state)).dict]) }

    func api(_ method: String, _ path: String, _ body: [String: Any]? = nil) async throws -> J {
        var r = URLRequest(url: URL(string: "https://fit.dworld.store/api/" + path)!); r.httpMethod = method; r.timeoutInterval = 45
        if !token.isEmpty { r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        if let body { r.httpBody = try JSONSerialization.data(withJSONObject: body); r.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        let data: Data, res: URLResponse
        do { (data, res) = try await URLSession.shared.data(for: r) } catch is CancellationError { throw CancellationError() } catch { throw ApiError(text: "You are offline. Check your connection and try again.", code: 0) }
        let j = J(try? JSONSerialization.jsonObject(with: data)); let code = (res as? HTTPURLResponse)?.statusCode ?? 0
        if code >= 400 { throw ApiError(text: j["error"].s.isEmpty ? "Something went wrong. Try again." : j["error"].s, code: code) }
        return j
    }
    /// Joins what the server sent with what is on this phone.
    func adopt(_ m: J) async {
        guard m["log"].ok else { me = m; refresh(); return }
        let r = Engine.shared.obj("merge", J.text(state), J.text(m.dict)); state = r["state"].dict
        let older = m["state"]["stamp"].d < J(state["stamp"]).d; let unsent = r["unsent"].list
        var d = m.dict; d["log"] = nil; d["state"] = nil; me = J(d); save(sync: false)
        if older { try? await pushState() }
        if !unsent.isEmpty { try? await send(unsent) }
    }
    func send(_ sets: [J]) async throws {
        let from = Self.iso(daysFromNow: -59); let list = sets.filter { $0["day"].s >= from }.map(\.dict)
        for k in stride(from: 0, to: list.count, by: 100) { me = try await api("POST", "sets", ["sets": Array(list[k..<min(k + 100, list.count)])]) }
        refresh()
    }
    func loadConfig() async { if let c = try? await api("GET", "config") { config = c } }
    func start() async {
        refresh(); await loadConfig()
        if !token.isEmpty { do { await adopt(try await api("GET", "me")) } catch let e as ApiError where e.code == 401 { token = "" } catch {} }
    }
    func signOut() async { try? await pushState(); _ = try? await api("POST", "logout", [:]); wipe() }
    func wipe() { token = ""; me = nil; try? FileManager.default.removeItem(at: file); Reminder.on = false; state = [:]; load(); refresh() }

    // The sign-in key lives in the phone's Keychain.
    private let key: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "store.dworld.fit", kSecAttrAccount as String: "token"]
    @ObservationIgnored private var held: String?
    var token: String {
        get { if let held { return held }; var q = key; q[kSecReturnData as String] = true; var o: CFTypeRef?; SecItemCopyMatching(q as CFDictionary, &o); let t = (o as? Data).flatMap { String(data: $0, encoding: .utf8) } ?? ""; held = t; return t }
        set { held = newValue; SecItemDelete(key as CFDictionary); if !newValue.isEmpty { var q = key; q[kSecValueData as String] = Data(newValue.utf8); q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly; SecItemAdd(q as CFDictionary, nil) } }
    }
}
