import SwiftUI

private func number(_ t: String) -> Double? { Double(t.replacingOccurrences(of: ",", with: ".")) }

/// The questions behind the plan. `part` 0 shows them all (settings); 1 to 5 are the first-run pages.
struct PlanForm: View {
    @Binding var p: [String: Any]; var part = 0
    private func s(_ k: String) -> String { J(p[k]).s }
    private func pick(_ k: String, _ v: Any) { p[k] = v }
    private func choose(_ t: String, _ o: [(String, String)], _ on: @escaping (String) -> Bool, _ f: @escaping (String) -> Void) -> some View { VStack(alignment: .leading, spacing: 10) { H3(t); Flow { ForEach(o, id: \.0) { x in Chip(x.1, on(x.0)) { f(x.0) } } } } }
    private func flip(_ k: String, _ v: String) { var a = J(p[k]).strings; if let i = a.firstIndex(of: v) { a.remove(at: i) } else { a.append(v) }; p[k] = a }
    var body: some View { VStack(alignment: .leading, spacing: 24) {
        if part == 1 || part == 0 { VStack(alignment: .leading, spacing: 10) { H2("What is your goal?")
            ForEach([("fatloss", "Lose weight", "Burn more, eat enough, keep your muscle", "kneeraise", "Cardio", "lose"), ("strength", "Gain weight and muscle", "Strength training with enough food to grow", "squat", "Legs", "gain"), ("fit", "Stay fit", "A mix of strength, yoga and cardio", "jack", "Cardio", "keep"), ("yoga", "Yoga", "Flexible, steady and calm", "warrior", "Yoga", "keep")], id: \.0) { g in let on = s("goal") == g.0
                Button { p["goal"] = g.0; p["aim"] = g.5; p["target"] = nil } label: { HStack(spacing: 14) { Thumb(id: g.3, group: g.4, size: 76); VStack(alignment: .leading, spacing: 2) { H3(g.1); Soft(g.2) }.frame(maxWidth: .infinity, alignment: .leading).multilineTextAlignment(.leading) }.padding(12).background { let r = RoundedRectangle(cornerRadius: 18); r.fill(Color.card); if on { r.strokeBorder(Color.ink, lineWidth: 3) } } }.buttonStyle(Press()).accessibilityAddTraits(on ? .isSelected : []) } } }
        if part == 3 || part == 0 {
            choose("How much have you trained?", [("1", "I am new"), ("2", "Some experience"), ("3", "I train often")], { J(p["level"]).i == Int($0) }) { pick("level", Int($0) ?? 1) }
            choose("Which days can you train?", [("1", "Mon"), ("2", "Tue"), ("3", "Wed"), ("4", "Thu"), ("5", "Fri"), ("6", "Sat"), ("0", "Sun")], { J(p["days"]).ints.contains(Int($0) ?? 9) }) { x in var a = J(p["days"]).ints; let d = Int(x) ?? 0; if let i = a.firstIndex(of: d) { a.remove(at: i) } else { a.append(d) }; p["days"] = a.sorted() }
            choose("How long each time?", [("10", "10 minutes"), ("20", "20 minutes"), ("35", "35 minutes")], { J(p["minutes"]).i == Int($0) }) { pick("minutes", Int($0) ?? 20) }
            choose("What do you have?", [("", "Just my body"), ("dumbbell", "Dumbbells")], { s("gear") == $0 }) { pick("gear", $0) } }
        if part == 4 || part == 0 {
            choose("Anything to protect? We leave out exercises that load it.", [("knee", "Knees"), ("back", "Lower back"), ("shoulder", "Shoulders"), ("wrist", "Wrists")], { J(p["care"]).strings.contains($0) }) { flip("care", $0) }
            Toggle(isOn: Binding { J(p["medical"]).b } set: { p["medical"] = $0 }) { Text("I am pregnant, recently gave birth, or have a medical condition such as heart disease, diabetes or kidney disease") }.tint(.violet); Soft("If you turn this on, talk to your doctor before you start. We will not set a calorie target.") }
        if part == 5 || part == 0 {
            choose("How do you eat?", [("veg", "Vegetarian"), ("egg", "Vegetarian with eggs"), ("nonveg", "Non-vegetarian"), ("vegan", "Vegan"), ("jain", "Jain")], { s("diet") == $0 }) { pick("diet", $0) }
            choose("Leave these out", [("nuts", "Nuts"), ("milk", "Milk"), ("gluten", "Gluten"), ("soy", "Soy"), ("egg", "Eggs"), ("fish", "Fish")], { J(p["avoid"]).strings.contains($0) }) { flip("avoid", $0) } }
        if part == 2 || part == 0 { BodyForm(p: $p)
            choose("Sex", [("", "Prefer not to say"), ("f", "Female"), ("m", "Male")], { s("sex") == $0 }) { pick("sex", $0) }
            if ["fit", "yoga"].contains(s("goal")) { choose("Your weight", [("keep", "Keep it"), ("lose", "Lose slowly"), ("gain", "Gain slowly")], { s("aim") == $0 }) { pick("aim", $0); p["target"] = nil } }; BodyFacts(p: $p) }
    } }
}
private struct BodyForm: View { @Binding var p: [String: Any]; @State private var cm = ""; @State private var kg = ""; @State private var age = ""
    private func show(_ k: String) -> String { let v = J(p[k]); return v.ok ? (v.d == v.d.rounded() ? "\(v.i)" : "\(v.d)") : "" }
    private func bind(_ k: String, _ t: Binding<String>) -> Binding<String> { Binding { t.wrappedValue } set: { let x = String($0.filter { $0.isNumber || $0 == "." || $0 == "," }.prefix(5)); t.wrappedValue = x; p[k] = number(x) } }
    var body: some View { VStack(alignment: .leading, spacing: 12) { H2("Your body today"); HStack(spacing: 12) { Inp(label: "Height, cm", v: bind("cm", $cm), kind: .decimalPad); Inp(label: "Weight, kg", v: bind("kg", $kg), kind: .decimalPad) }; Inp(label: "Age", v: bind("age", $age), kind: .numberPad) }.onAppear { cm = show("cm"); kg = show("kg"); age = show("age") } } }
private struct BodyFacts: View { @Binding var p: [String: Any]
    var body: some View { let r = Engine.shared.obj("body", J.text(p)), f = r["facts"], g = r["goal"], note = r["note"].s
        if !f.ok { Soft("Add your height and weight to see your BMI and set a target. You can skip this. Then your plan has no weight or calorie numbers.") }
        else if !f["adult"].b { Soft(p["age"] == nil ? "Add your age to see what your numbers mean." : note.isEmpty ? "Weight targets are for adults." : note) }
        else { Panel { HStack(alignment: .lastTextBaseline) { Text("\(f["bmi"].d.formatted(.number.precision(.fractionLength(1))))").font(Type.show(36)); Text("BMI") }; scale(f["bmi"].d); Soft("For your height, a healthy weight is about \(f["low"].i) to \(f["high"].i) kg, using the ranges doctors in India use. BMI does not see muscle, so treat it as a guide.") }
            if g["ok"].b { let lose = g["lose"].b, a = g["min"].d, b = g["max"].d, n = { (x: Double) in x.formatted(.number.precision(.fractionLength(0...1))) }
                Panel(fill: .marigold) { H3("Your target weight"); Text("\(n(g["kg"].d)) kg").font(Type.show(36)); if b > a { Slider(value: Binding { g["kg"].d } set: { p["target"] = ($0 * 2).rounded() / 2 }, in: a...b).tint(.plum).accessibilityLabel("Target weight") }; Text("\(n(g["diff"].d)) kg \(lose ? "less" : "more") than today. At a safe pace of about \(g["weekly"].d.formatted(.number.precision(.fractionLength(0...2)))) kg a week, that takes roughly \(g["weeks"].i) weeks.").font(Type.body(14.5)) }.foregroundStyle(Color.plum) }
            else if J(p["aim"]).s != "keep" && !note.isEmpty { Panel { Text(note) } } } }
    private func scale(_ bmi: Double) -> some View { Canvas { g, z in var x = 0.0; for (w, c) in [(3.5, 0xBFE6FF), (4.5, 0x9BE3BD), (2.0, 0xFFE08A), (8.0, 0xFFB9A6)] as [(Double, UInt32)] { let k = z.width * w / 18; g.fill(Path(roundedRect: CGRect(x: x, y: 5, width: k - 3, height: 20), cornerRadius: 4), with: .color(Color(hex: c))); x += k }; let m = min(1, max(0, (bmi - 15) / 18)) * z.width; g.fill(Path(roundedRect: CGRect(x: m - 3, y: 0, width: 6, height: 30), cornerRadius: 3), with: .color(.violet)) }.frame(height: 30).accessibilityHidden(true) } }

struct Welcome: View { private let store = Store.shared; @State private var step = 0; @State private var p: [String: Any] = J.read(#"{"goal":"fatloss","level":1,"days":[1,3,5],"minutes":20,"gear":"","care":[],"medical":false,"diet":"veg","avoid":[],"sex":"","aim":"lose"}"#).dict
    var body: some View { Group { if step == 0 { ScrollView { VStack(alignment: .leading, spacing: 0) {
        Hero(color: .marigold, id: "squat", high: 590) { Text("Dworld Fit").font(Type.body(16, 700)); H1("Your AI trainer sees every rep"); Text("It counts, spots the exact moment your form slips, and tells you how to fix it. Everything is free for your first 3 months.").fixedSize(horizontal: false, vertical: true) } acts: { Btn("Build my plan", fill: .plum, ink: .white) { step = 1 }; Btn("Sign in", alt: true, line: .plum) { Nav.shared.account = true } }
        VStack(alignment: .leading, spacing: 16) { ForEach([("27 exercises and yoga poses", "Each one has its own form checks."), ("Food you already cook", "Dal, poha, paneer, eggs or chicken, sized to your goal."), ("Your video stays with you", "The form check runs on your phone. Video is never saved or uploaded.")], id: \.0) { x in VStack(alignment: .leading) { H3(x.0); Soft(x.1) } } }.padding(20) } }
    } else { VStack(spacing: 14) { Meter(Double(step) / 5).padding(.horizontal, 20).padding(.top, 10); ScrollView { PlanForm(p: $p, part: step).padding(20).id(step) }.scrollDismissesKeyboard(.interactively)
        HStack(spacing: 12) { Btn("Back", alt: true) { step -= 1 }; Btn(step == 5 ? "Show my plan" : "Continue", wide: true) { next() } }.padding(.horizontal, 20).padding(.bottom, 10) } } }.background(Color.page) }
    private func next() { if J(p["days"]).list.isEmpty { store.tell("Pick at least one day"); return }; if step < 5 { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil); step += 1; return }; p["start"] = Store.iso(); store.state["profile"] = p; store.save(); Nav.shared.go("plan") } }

struct Settings: View { private let store = Store.shared; @State private var p = Store.shared.profile; @State private var on = Reminder.on; @State private var at = Date.now
    var body: some View { Scroll("Plan and settings") { H2("Daily reminder"); Panel { Toggle("Remind me to train", isOn: Binding { on } set: { v in if v { Task { if await Reminder.ask() { on = true; Reminder.on = true; store.refresh(); store.tell("Reminders are on") } else { store.tell("Allow notifications for Dworld Fit in your phone's settings") } } } else { on = false; Reminder.on = false } }).tint(.violet)
        DatePicker("Time", selection: Binding { at } set: { at = $0; let c = Calendar.current.dateComponents([.hour, .minute], from: $0); store.state["remind"] = String(format: "%02d:%02d", c.hour ?? 18, c.minute ?? 30); store.save() }, displayedComponents: .hourAndMinute) }; Soft("We only remind you on training days you have not finished, and after a missed one.")
        PlanForm(p: $p); Btn("Save my plan", wide: true) { if J(p["days"]).list.isEmpty { store.tell("Pick at least one day") } else { store.state["profile"] = p; store.save(); store.tell("Plan saved"); Nav.shared.go("today") } } }
        .onAppear { let t = J(store.state["remind"]).s.split(separator: ":").compactMap { Int($0) }; if t.count == 2 { at = Calendar.current.date(bySettingHour: t[0], minute: t[1], second: 0, of: .now) ?? .now } } } }
