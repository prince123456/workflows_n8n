import SwiftUI
import AVFoundation

final class Voice {
    private let v = AVSpeechSynthesizer(); private var last = "", at = 0.0
    init() { try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers]) }
    func say(_ t: String, _ force: Bool) {
        let n = ProcessInfo.processInfo.systemUptime; guard !t.isEmpty, J(Store.shared.state["voice"]).b else { return }
        if !force && (n - at < 2.5 || (t == last && n - at < 6)) { return }
        last = t; at = n; v.stopSpeaking(at: .immediate); let u = AVSpeechUtterance(string: t); u.voice = AVSpeechSynthesisVoice(language: "en-IN"); u.rate = 0.52; v.speak(u)
    }
    func stop() { v.stopSpeaking(at: .immediate) }
}

struct Shot { let seen: Seen, step: J; let front: Bool; let tip: String, exercise: String }

/// One training session: exercise by exercise, set by set, with the camera on.
@Observable final class Run {
    let plan: J, queue: [J]
    var i = 0, front = true, seen: Seen?, step: J?, start = J(nil), say = "Starting the camera", tone = "", count = "", rest = 0, line = "", over = false, denied = false, sets: [J] = [], replays: [J] = [], shots: [Shot] = []
    private let voice = Voice(); private var camera: Camera?; private var clock: Task<Void, Never>?; private let buzz = UIImpactFeedbackGenerator(style: .heavy); private var now = 0.0
    var item: J { queue[i] }; var next: J { queue[min(i + 1, queue.count - 1)] }; var last: Bool { i == queue.count - 1 }
    init(_ p: J) { plan = p; queue = p["queue"].list }

    func open() async {
        UIApplication.shared.isIdleTimerDisabled = true; begin()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-demo") { clock = Task { var t = 1.0; while !Task.isCancelled && !over { try? await Task.sleep(for: .milliseconds(30)); t += 90; now = t; frame(Seen(image: nil, points: J.read(Engine.shared.call("demo", item["id"].s, t)).numbers, t: t, aspect: 1.2)); if rest > 0 && rest < 28 { go() } } }; return }
        #endif
        guard await AVCaptureDevice.requestAccess(for: .video) else { denied = true; return }
        let c = Camera(out: { s in Task { @MainActor [weak self] in self?.frame(s) } }, fail: { t in Task { @MainActor [weak self] in self?.say = t; self?.tone = "bad" } }); camera = c; c.start(front: front)
    }
    func close() { UIApplication.shared.isIdleTimerDisabled = false; clock?.cancel(); camera?.stop(); camera = nil; voice.stop() }
    func flip() { front.toggle(); seen = nil; camera?.start(front: front) }
    private func time() -> Double { now > 0 ? now : CACurrentMediaTime() * 1000 }
    private func begin() { start = Engine.shared.obj("begin", item["id"].s, item["goal"].i, time()); step = nil; count = "" }
    func go() { guard !over else { return }; if last { end(); return }; i += 1; rest = 0; begin() }
    func end() { voice.stop(); rest = 0; over = true; UIApplication.shared.isIdleTimerDisabled = false; camera?.stop() }

    @discardableResult func keep() -> Bool {
        let r = Engine.shared.obj("finish", UUID().uuidString.lowercased(), Store.iso(), time()); guard r.ok else { line = ""; return false }
        let s = r["set"], st = Store.shared; sets.append(s); st.state["log"] = (st.state["log"] as? [Any] ?? []) + [s.dict]; st.save(sync: false); if st.me != nil { Task { try? await st.send([s]) } }
        if r["replay"].ok, !replays.contains(where: { $0["ex"].s == r["replay"]["ex"].s }) { replays.append(r["replay"]) }
        line = r["line"].s; return true
    }
    func setOver() {
        keep(); if last { end(); return }
        rest = Int(Engine.shared.call("rest", next["id"].s)) ?? 30
        voice.say("Set done. \(line) Rest. " + (next["id"].s == item["id"].s ? "Same again next." : "Next, \(next["name"].s)."), true)
        Task { while rest > 0 { try? await Task.sleep(for: .seconds(1)); if rest == 1 { go(); break }; if rest > 0 { rest -= 1 } } }
    }
    private func frame(_ f: Seen) {
        guard !over else { return }; seen = f
        if rest > 0 { if Engine.shared.call("raised", f.points, f.t) == "yes" { go() }; return }
        let r = Engine.shared.obj("step", f.points, f.t); guard r.ok else { return }; step = r
        if !r["say"].s.isEmpty { tone = r["tone"].s; let t = (tone == "bad" ? "✕ " : tone == "good" && r["phase"].s == "live" ? "✓ " : "") + r["say"].s; if t != say { say = t } }
        count = r["phase"].s == "live" ? "\(r["good"].i)" : ""
        voice.say(r["speak"].s, r["force"].b); if r["buzz"].b { buzz.impactOccurred() }
        if !r["shot"].s.isEmpty, shots.count < 6, f.image != nil { shots.append(Shot(seen: f, step: r, front: front, tip: r["shot"].s, exercise: item["name"].s)) }
        if r["done"].b { setOver() }
    }
}

private let BONES: [(Int, Int)] = [(11, 12), (11, 23), (12, 24), (23, 24), (11, 13), (13, 15), (12, 14), (14, 16), (23, 25), (25, 27), (24, 26), (26, 28), (27, 31), (28, 32)]

/// The camera picture with the body on top: green when right, red where it is wrong, a yellow arrow for where to move.
struct StageView: View {
    let seen: Seen?, step: J?; let front: Bool; var u = 1.0
    var body: some View { Canvas { g, size in
        guard let s = seen else { return }; let h = min(size.height, size.width / s.aspect), w = h * s.aspect, o = CGPoint(x: (size.width - w) / 2, y: (size.height - h) / 2)
        if let i = s.image { var k = g; if front { k.translateBy(x: size.width, y: 0); k.scaleBy(x: -1, y: 1) }; k.draw(Image(decorative: i, scale: 1), in: CGRect(origin: o, size: CGSize(width: w, height: h))) }
        let p = s.points; guard p.count >= 99, let r = step else { return }
        func f(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: o.x + (front ? s.aspect - x : x) * h, y: o.y + y * h) }
        func at(_ i: Int) -> CGPoint { f(p[i * 3], p[i * 3 + 1]) }
        func ln(_ a: CGPoint, _ b: CGPoint, _ c: Color, _ t: Double, dash: [CGFloat] = []) { var q = Path(); q.move(to: a); q.addLine(to: b); g.stroke(q, with: .color(c), style: StrokeStyle(lineWidth: t * u, lineCap: .round, dash: dash)) }
        func dot(_ a: CGPoint, _ c: Color, _ t: Double) { g.fill(Path(ellipseIn: CGRect(x: a.x - t * u, y: a.y - t * u, width: 2 * t * u, height: 2 * t * u)), with: .color(c)) }
        let ids = r["ids"].list.map(\.ints), on = r["on"].b ? Color(hex: 0x3DF08A) : .white, red = Color(hex: 0xFF2F4B)
        for pass in 0...1 { for (a, b) in BONES where p[a * 3 + 2] >= 0.5 && p[b * 3 + 2] >= 0.5 { let bad = ids.contains { $0.contains(a) && $0.contains(b) }; ln(at(a), at(b), pass == 0 ? .plum : bad ? red : on, (bad ? 10 : 5) + (pass == 0 ? 4 : 0)) } }
        for i in Set(BONES.flatMap { [$0.0, $0.1] }) where p[i * 3 + 2] >= 0.5 { let bad = ids.contains { $0.contains(i) }; dot(at(i), .plum, bad ? 13 : 7); dot(at(i), bad ? red : on, bad ? 10 : 5) }
        let beat = s.t.truncatingRemainder(dividingBy: 900) / 900
        for (n, b) in r["bad"].list.enumerated() {
            let x = b["fix"].numbers; for k in stride(from: 0, to: x.count - 3, by: 2) { ln(f(x[k], x[k + 1]), f(x[k + 2], x[k + 3]), Color(hex: 0x3DF08A), 5, dash: [10, 9]) }
            let m = b["arrow"].numbers; guard n < 2, m.count == 4 else { continue }; let a = f(m[0], m[1]), z = f(m[2], m[3]), d = hypot(z.x - a.x, z.y - a.y); guard d > 14 else { continue }
            let k = u < 1 ? 1 : 0.45 + 0.55 * beat, e = CGPoint(x: a.x + (z.x - a.x) * k, y: a.y + (z.y - a.y) * k), an = atan2(z.y - a.y, z.x - a.x), q = min(22, 12 + d * 0.08) * 1.4 * u
            for (c, t) in [(Color.plum, 15.0), (Color(hex: 0xFFE14D), 8.0)] { ln(a, e, c, t); for v in [2.36, -2.36] { ln(e, CGPoint(x: e.x + cos(an + v) * q, y: e.y + sin(an + v) * q), c, t) } }
        }
    } }
}

/// Plays one recorded repetition again as a skeleton, with the wrong parts in red.
struct Replay: View {
    private struct F { let t: Double, p: [Double], bad: [Int] }
    private let fr: [F]; private let box: [Double]
    init(_ w: J) {
        fr = w["frames"].list.map { F(t: $0["t"].d, p: $0["p"].numbers, bad: $0["bad"].ints) }
        var a = 9.0, b = -9.0, c = 9.0, d = -9.0; for f in fr where f.p.count >= 99 { for i in 11...32 where f.p[i * 3 + 2] > 0.4 { a = min(a, f.p[i * 3]); b = max(b, f.p[i * 3]); c = min(c, f.p[i * 3 + 1]); d = max(d, f.p[i * 3 + 1]) } }; box = [a - 0.06, c - 0.16, b + 0.06, d + 0.05]
    }
    var body: some View { TimelineView(.animation(minimumInterval: 1 / 30)) { tl in Canvas { g, size in
        guard let end = fr.last, end.p.count >= 99 else { return }
        let t = (tl.date.timeIntervalSinceReferenceDate * 1000).truncatingRemainder(dividingBy: end.t + 700), f = fr.last { $0.t <= t } ?? fr[0], z = min(size.width / (box[2] - box[0]), size.height / (box[3] - box[1]))
        func q(_ i: Int) -> CGPoint { CGPoint(x: size.width / 2 + (f.p[i * 3] - (box[0] + box[2]) / 2) * z, y: size.height - (box[3] - f.p[i * 3 + 1]) * z) }
        for (a, b) in BONES where f.p[a * 3 + 2] > 0.4 && f.p[b * 3 + 2] > 0.4 { var l = Path(); l.move(to: q(a)); l.addLine(to: q(b)); g.stroke(l, with: .color(f.bad.contains(a) && f.bad.contains(b) ? Color(hex: 0xFF2F4B) : .white), style: StrokeStyle(lineWidth: 6, lineCap: .round)) }
        let r = z * 0.05, h = q(0); g.fill(Path(ellipseIn: CGRect(x: h.x - r, y: h.y - r, width: 2 * r, height: 2 * r)), with: .color(.white))
    } }.accessibilityLabel("Replay of your movement") }
}

struct SessionScreen: View {
    @State private var run: Run; @State private var leave = false; let done: () -> Void; private let store = Store.shared
    init(_ p: J, done: @escaping () -> Void) { _run = State(initialValue: Run(p)); self.done = done }
    var body: some View {
        ZStack { Color(hex: 0x1B0B25).ignoresSafeArea(); if run.over { Report(run: run, done: done) } else { stage; if run.rest > 0 { rest } } }
            .task { await run.open() }.onDisappear { run.close() }.statusBarHidden(false)
            .alert("Leave this session?", isPresented: $leave) { Button("Leave", role: .destructive) { run.keep(); if run.sets.isEmpty { done() } else { run.end() } }; Button("Keep training", role: .cancel) {} } message: { Text("Finished sets are saved.") }
    }
    private var voiceOn: Bool { J(store.state["voice"]).b }
    private var stage: some View { let it = run.item, live = run.step?["phase"].s == "live", bad = run.step?["bad"].list.map { $0["id"].s } ?? [], goal = "\(it["goal"].i)"
        return VStack(spacing: 0) {
            HStack(spacing: 14) { Link2("Leave", color: .white) { leave = true }; VStack(alignment: .leading, spacing: 1) { Text(it["name"].s).font(Face.body(16, 700)); Text((it["of"].i > 1 ? "Set \(it["set"].i) of \(it["of"].i). " : "") + "\(run.i + 1) of \(run.queue.count)").font(Face.body(14)).foregroundStyle(Color(hex: 0xDCCBE6)) }.frame(maxWidth: .infinity, alignment: .leading)
                Link2(voiceOn ? "Voice on" : "Voice off", color: .white) { store.state["voice"] = !voiceOn; store.save() }; Link2("Flip", color: .white) { run.flip() } }.padding(.horizontal, 16).padding(.vertical, 6).background(Color.plum)
            ZStack(alignment: .topLeading) { StageView(seen: run.seen, step: run.step, front: run.front)
                if run.denied { VStack(spacing: 14) { Text("The coach needs your camera to check your form. Video never leaves this phone.").multilineTextAlignment(.center); Btn("Open settings", fill: .marigold, ink: .plum) { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } } }.padding(24).frame(maxWidth: .infinity, maxHeight: .infinity) }
                else { Text(run.say).font(Face.body(18, 600)).foregroundStyle(run.tone.isEmpty ? Color.plum : .white).padding(.horizontal, 18).padding(.vertical, 12).background(run.tone == "bad" ? Color.wrong : run.tone == "good" ? .good : .white, in: RoundedRectangle(cornerRadius: 18)).padding(14).accessibilityAddTraits(.updatesFrequently) } }
            VStack(alignment: .leading, spacing: 12) { Steps(names: run.start["seq"].strings, states: run.step?["steps"].strings ?? [])
                Flow { Each(run.start["checks"].list) { k in Text(k["label"].s).font(Face.body(14, 600)).padding(.horizontal, 12).padding(.vertical, 5).background(!live ? Color(hex: 0x46305A) : bad.contains(k["id"].s) ? .wrong : .good, in: Capsule()) } }
                HStack(spacing: 14) { Text(run.count.isEmpty ? goal : run.count).font(Face.show(68)).contentTransition(.numericText()); Text(it["hold"].b ? (live ? "good seconds of \(goal)" : "seconds to hold") : (live ? "good reps of \(goal)" : "clean reps to do")).foregroundStyle(Color(hex: 0xDCCBE6)).frame(maxWidth: .infinity, alignment: .leading); Thumb(id: it["id"].s, group: it["group"].s, size: 88) }
                HStack(spacing: 12) { Btn("Finish set", wide: true, fill: .marigold, ink: .plum) { run.setOver() }; Btn("Skip", alt: true, line: .white) { run.go() } } }.padding(16).background(Color.plum.ignoresSafeArea())
        }.foregroundStyle(.white).background(alignment: .top) { Color.plum.frame(height: 60).ignoresSafeArea() } }
    private var rest: some View { let n = run.next, same = n["id"].s == run.item["id"].s, of = n["of"].i
        return ZStack { Color.group(n["group"].s).ignoresSafeArea(); VStack(alignment: .leading, spacing: 14) { if !run.line.isEmpty { Text(run.line) }; Text("\(run.rest)").font(Face.show(120)).contentTransition(.numericText(countsDown: true)); H2(same ? "Set \(n["set"].i) of \(of) next" : "Next: \(n["name"].s)"); Text(same ? "\(n["text"].s) again. Shake your arms and legs loose." : "\(of) set\(of > 1 ? "s" : "") of \(n["text"].s)."); Text("Raise one hand above your head to start now.").font(Face.body(16, 700)); Figure(n["id"].s).frame(height: 230).frame(maxWidth: .infinity); Btn("Start now", wide: true, fill: .plum, ink: .white) { run.go() } }.padding(24).foregroundStyle(Color.plum) } }
}

private struct Report: View { let run: Run; let done: () -> Void
    private var top: [(String, Int)] { var d: [String: Int] = [:]; let names = Store.shared.catalog["moves"].list; for s in run.sets { let n = names.first { $0["id"].s == s["ex"].s }?["name"].s ?? ""; for f in s["faults"].list { d["\(n): \(f[0].s.lowercased())", default: 0] += f[1].i } }; return d.sorted { $0.value > $1.value }.prefix(3).map { ($0.key, $0.value) } }
    var body: some View { let s = run.sets, avg = s.isEmpty ? 0 : s.map { $0["score"].i }.reduce(0, +) / s.count, reps = s.filter { !$0["hold"].b }.map { $0["good"].i }.reduce(0, +), held = s.filter { $0["hold"].b }.map { $0["good"].i }.reduce(0, +)
        ScrollView { VStack(alignment: .leading, spacing: 16) {
            H1(s.isEmpty ? "Session closed" : avg >= 85 ? "Clean work" : avg >= 60 ? "Good session" : "Session done"); Text([reps > 0 ? "\(reps) good reps" : nil, held > 0 ? "\(held) steady seconds" : nil, "\(s.count) set\(s.count == 1 ? "" : "s")"].compactMap { $0 }.joined(separator: ", ") + ".")
            if !s.isEmpty { Text("\(avg)%").font(Face.show(78, 50 + Double(avg))); Text("of your movement had good form."); Text("+\(s.map { $0["pts"].i }.reduce(0, +)) points").font(Face.body(16, 700))
                Panel(fill: .white) { H3(top.isEmpty ? "No mistakes this time" : "Fix these next time"); if top.isEmpty { Text("Your next session will ask for a little more.") }; ForEach(top, id: \.0) { t in HStack { Text(t.0).frame(maxWidth: .infinity, alignment: .leading); Text("\(t.1)×").font(Face.body(16, 700)) } } } }
            if !run.replays.isEmpty { Panel(fill: .white) { H3("See what you missed"); Text("Your movement is on the left. The coach shows it right on the right.").font(Face.body(14.5)); Each(run.replays.suffix(4)) { w in let g = Store.shared.catalog["moves"].list.first { $0["id"].s == w["ex"].s }?["group"].s ?? ""; HStack(spacing: 8) { Replay(w).frame(maxWidth: .infinity).aspectRatio(1, contentMode: .fit).background(Color.plum, in: RoundedRectangle(cornerRadius: 14)); Figure(w["ex"].s).frame(maxWidth: .infinity).aspectRatio(1, contentMode: .fit).background(Color.group(g), in: RoundedRectangle(cornerRadius: 14)) }; Text("\(w["name"].s), rep \(w["n"].i). \(w["text"].s)") } } }
            ForEach(run.shots.indices, id: \.self) { i in let x = run.shots[i]; HStack(spacing: 14) { StageView(seen: x.seen, step: x.step, front: x.front, u: 0.45).frame(width: 120, height: 120 / x.seen.aspect).clipShape(RoundedRectangle(cornerRadius: 14)).accessibilityLabel("Your position when this mistake happened"); VStack(alignment: .leading) { H3(x.exercise); Text(x.tip) } } }
            if !run.shots.isEmpty { Text("These pictures stay on this phone and disappear when you close this page.").font(Face.body(14.5)) }
            Btn("Done", wide: true, fill: .plum, ink: .white, act: done)
        }.padding(20).foregroundStyle(Color.plum) }.background(Color.marigold.ignoresSafeArea()) }
}
