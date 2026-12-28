import Foundation
import JavaScriptCore

/// Loose JSON, read safely. Missing values become empty ones.
struct J {
    var raw: Any?
    init(_ v: Any?) { raw = v is NSNull ? nil : v }
    static func read(_ t: String) -> J { J(try? JSONSerialization.jsonObject(with: Data(t.utf8), options: .fragmentsAllowed)) }
    subscript(_ k: String) -> J { J((raw as? [String: Any])?[k]) }
    subscript(_ i: Int) -> J { let l = list; return i >= 0 && i < l.count ? l[i] : J(nil) }
    var ok: Bool { raw != nil }
    var dict: [String: Any] { raw as? [String: Any] ?? [:] }
    var list: [J] { (raw as? [Any])?.map { J($0) } ?? [] }
    var s: String { raw as? String ?? "" }
    var d: Double { (raw as? NSNumber)?.doubleValue ?? 0 }
    var i: Int { Int(d) }
    var b: Bool { (raw as? NSNumber)?.boolValue ?? false }
    var strings: [String] { list.map(\.s) }
    var numbers: [Double] { (raw as? [Any])?.map { ($0 as? NSNumber)?.doubleValue ?? 0 } ?? [] }
    var ints: [Int] { numbers.map { Int($0) } }
    static func text(_ v: Any) -> String { (try? JSONSerialization.data(withJSONObject: v, options: .fragmentsAllowed)).flatMap { String(data: $0, encoding: .utf8) } ?? "null" }
}

/// The training rules and the live coach. The same script runs the website and the Android app.
final class Engine {
    static let shared = Engine()
    private let ctx = JSContext()!
    private let fit: JSValue?
    private init() {
        if let u = Bundle.main.url(forResource: "fit", withExtension: "js"), let t = try? String(contentsOf: u, encoding: .utf8) { ctx.evaluateScript(t) }
        fit = ctx.objectForKeyedSubscript("Fit")
    }
    func call(_ f: String, _ args: Any...) -> String {
        ctx.exception = nil
        let r = fit?.invokeMethod(f, withArguments: args)
        if ctx.exception != nil { assertionFailure("\(f): \(ctx.exception?.toString() ?? "")"); ctx.exception = nil; return "null" }
        return r?.toString() ?? "null"
    }
    func obj(_ f: String, _ args: Any...) -> J {
        ctx.exception = nil
        let r = fit?.invokeMethod(f, withArguments: args)?.toString() ?? "null"
        if ctx.exception != nil { assertionFailure("\(f): \(ctx.exception?.toString() ?? "")"); ctx.exception = nil; return J(nil) }
        return J.read(r)
    }
    struct Moves { let box: [Double]; let frames: [[Double]] }
    private var cache: [String: Moves] = [:]
    func moves(_ id: String) -> Moves {
        if let m = cache[id] { return m }
        let o = obj("frames", id); let m = Moves(box: o["box"].numbers, frames: o["frames"].list.map(\.numbers)); cache[id] = m; return m
    }
}
