import SwiftUI
import CoreText

extension Color {
    init(hex: UInt32) { self.init(.sRGB, red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255) }
    static let plum = Color(hex: 0x2A1238), marigold = Color(hex: 0xFFB21A), good = Color(hex: 0x0E8A50), wrong = Color(hex: 0xD3152F), violet = Color(hex: 0x7B3FF2)
    static let ink = Color("ink"), soft = Color("soft"), page = Color("page"), card = Color("card"), line = Color("line"), tint = Color("tint"), btn = Color("btn"), onBtn = Color("onBtn"), bad = Color("bad")
    static func group(_ g: String) -> Color { switch g { case "Yoga": Color(hex: 0xF7A8C4); case "Core": Color(hex: 0xFF9478); case "Cardio": Color(hex: 0x6CCBFF); default: .marigold } }
}

enum Type {
    private static var files: [String: CTFontDescriptor] = [:]
    static func file(_ n: String, _ size: CGFloat, _ axes: [Int: Double] = [:]) -> CTFont {
        if files[n] == nil, let u = Bundle.main.url(forResource: n, withExtension: "ttf") { files[n] = (CTFontManagerCreateFontDescriptorsFromURL(u as CFURL) as? [CTFontDescriptor])?.first }
        guard let base = files[n] else { return UIFont.systemFont(ofSize: size) as CTFont }
        let d = axes.isEmpty ? base : CTFontDescriptorCreateCopyWithAttributes(base, [kCTFontVariationAttribute: axes] as CFDictionary)
        return CTFontCreateWithFontDescriptor(d, size, nil)
    }
    private static func fit(_ s: CGFloat) -> CGFloat { min(UIFontMetrics.default.scaledValue(for: s), s * 1.35) }
    static func body(_ s: CGFloat = 16, _ w: Double = 400) -> Font { Font(file("instrument", fit(s), [0x77676874: w])) }
    static func show(_ s: CGFloat, _ width: Double = 112) -> Font { Font(file("anybody", s, [0x77676874: 800, 0x77647468: width])) }
}

struct H1: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(Type.show(35)).lineSpacing(-4).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader) } }
struct H2: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(Type.show(22)).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader) } }
struct H3: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(Type.body(17, 600)).fixedSize(horizontal: false, vertical: true) } }
struct Soft: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(Type.body(14.5)).foregroundStyle(Color.soft).fixedSize(horizontal: false, vertical: true) } }

struct Btn: View {
    let t: String; var alt = false, small = false, on = true, wide = false; var fill = Color.btn, ink = Color.onBtn, line = Color.ink; let act: () -> Void
    init(_ t: String, alt: Bool = false, small: Bool = false, on: Bool = true, wide: Bool = false, fill: Color = .btn, ink: Color = .onBtn, line: Color = .ink, act: @escaping () -> Void) { self.t = t; self.alt = alt; self.small = small; self.on = on; self.wide = wide; self.fill = fill; self.ink = ink; self.line = line; self.act = act }
    var body: some View {
        Button(action: act) { Text(t).font(Type.body(16, 600)).multilineTextAlignment(.center).foregroundStyle(alt ? line : ink).frame(maxWidth: wide ? .infinity : nil).padding(.horizontal, small ? 18 : 24).frame(minHeight: small ? 46 : 54)
            .background { if alt { Capsule().strokeBorder(line, lineWidth: 2) } else { Capsule().fill(fill) } }.contentShape(Capsule()) }
            .buttonStyle(Press()).disabled(!on).opacity(on ? 1 : 0.45)
    }
}
struct Press: ButtonStyle { func makeBody(configuration c: Configuration) -> some View { c.label.scaleEffect(c.isPressed ? 0.97 : 1).animation(.easeOut(duration: 0.12), value: c.isPressed) } }
struct Link2: View { let t: String; var color = Color.ink; let act: () -> Void; init(_ t: String, color: Color = .ink, act: @escaping () -> Void) { self.t = t; self.color = color; self.act = act }
    var body: some View { Button(action: act) { Text(t).font(Type.body(16, 600)).foregroundStyle(color).frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(Press()) } }
struct Chip: View { let t: String; let on: Bool; let act: () -> Void; init(_ t: String, _ on: Bool, act: @escaping () -> Void) { self.t = t; self.on = on; self.act = act }
    var body: some View { Button(action: act) { Text(t).font(Type.body(15, 600)).foregroundStyle(on ? Color.onBtn : .ink).padding(.horizontal, 17).frame(minHeight: 46).background(on ? Color.btn : .tint, in: Capsule()) }.buttonStyle(Press()).accessibilityAddTraits(on ? .isSelected : []) } }
struct Panel<C: View>: View { var warn = false, fill = Color.card; @ViewBuilder let c: () -> C
    var body: some View { VStack(alignment: .leading, spacing: 12, content: c).padding(20).frame(maxWidth: .infinity, alignment: .leading).background { let r = RoundedRectangle(cornerRadius: 20); if warn { r.strokeBorder(Color.bad, lineWidth: 2) } else { r.fill(fill) } } } }
struct Meter: View { let v: Double; init(_ v: Double) { self.v = v }
    var body: some View { GeometryReader { g in ZStack(alignment: .leading) { Capsule().fill(Color.tint); Capsule().fill(Color.ink).frame(width: g.size.width * min(1, max(0, v.isFinite ? v : 0))) } }.frame(height: 11).accessibilityHidden(true) } }
struct Row2<L: View>: View {
    let title: String, sub: String; var end = "›"; var act: (() -> Void)?; let lead: L
    init(_ title: String, _ sub: String, end: String = "›", act: (() -> Void)? = nil, @ViewBuilder lead: () -> L = { EmptyView() }) { self.title = title; self.sub = sub; self.end = end; self.act = act; self.lead = lead() }
    private var inside: some View { VStack(spacing: 0) { HStack(spacing: 14) { lead; VStack(alignment: .leading, spacing: 2) { H3(title); if !sub.isEmpty { Soft(sub) } }.frame(maxWidth: .infinity, alignment: .leading).multilineTextAlignment(.leading); if !end.isEmpty { Text(end).font(Type.body(16, 700)) } }.padding(.vertical, 12).frame(minHeight: 58); Rectangle().fill(Color.line).frame(height: 1) }.contentShape(Rectangle()) }
    var body: some View { if let act { Button(action: act) { inside }.buttonStyle(Press()) } else { inside } }
}
struct Inp: View { let label: String; @Binding var v: String; var kind = UIKeyboardType.default, secret = false, content: UITextContentType?; @FocusState private var on
    var body: some View { VStack(alignment: .leading, spacing: 5) { Text(label).font(Type.body(14, 600)).foregroundStyle(Color.soft).accessibilityHidden(true)
        Group { if secret { SecureField("", text: $v) } else { TextField("", text: $v) } }.focused($on).font(Type.body(17)).keyboardType(kind).textContentType(content).autocorrectionDisabled(kind == .emailAddress).textInputAutocapitalization(kind == .emailAddress ? .never : .sentences).accessibilityLabel(label)
            .padding(.horizontal, 14).frame(minHeight: 50).background { RoundedRectangle(cornerRadius: 12).fill(Color.card); RoundedRectangle(cornerRadius: 12).strokeBorder(on ? Color.ink : .line, lineWidth: 2) } } } }

/// Lays out buttons and chips in lines, like words.
nonisolated struct Flow: Layout {
    var gap: CGFloat = 8
    private func place(_ v: Subviews, _ width: CGFloat) -> ([CGPoint], CGSize) {
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0, w: CGFloat = 0, p: [CGPoint] = []
        for s in v { let z = s.sizeThatFits(.init(width: width, height: nil)); if x > 0, x + z.width > width { x = 0; y += row + gap; row = 0 }; p.append(.init(x: x, y: y)); x += z.width + gap; row = max(row, z.height); w = max(w, x - gap) }
        return (p, CGSize(width: w, height: y + row))
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { place(subviews, proposal.width ?? .infinity).1 }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { let p = place(subviews, b.width).0; for (s, q) in zip(subviews, p) { s.place(at: .init(x: b.minX + q.x, y: b.minY + q.y), proposal: .init(width: b.width, height: nil)) } }
}
struct Each<C: View>: View { let a: [J]; @ViewBuilder let c: (J) -> C; init(_ a: [J], @ViewBuilder c: @escaping (J) -> C) { self.a = a; self.c = c }; var body: some View { ForEach(Array(a.indices), id: \.self) { i in c(a[i]) } } }

/// Two joined circles: one part of the drawn coach.
func limbPath(_ a: CGPoint, _ r: Double, _ b: CGPoint, _ s: Double) -> Path {
    let len = max(hypot(b.x - a.x, b.y - a.y), 0.0001), an = atan2(b.y - a.y, b.x - a.x), be = acos(min(1, max(-1, (r - s) / len)))
    func at(_ o: CGPoint, _ q: Double, _ g: Double) -> CGPoint { CGPoint(x: o.x + q * cos(g), y: o.y + q * sin(g)) }
    var p = Path(); p.addLines([at(a, r, an + be), at(b, s, an + be), at(b, s, an - be), at(a, r, an - be)]); p.closeSubpath(); return p
}
let SKIN: [Color] = [0xC98A5E, 0x7B3FF2, 0x2A1238, 0xFFFFFF, 0x241019, 0xA56C46, 0x5A2BC0, 0x46285A, 0xD9D2E2, 0x241019].map { Color(hex: $0) }

/// The coach doing one exercise, drawn from the shared rules.
struct Figure: View {
    let id: String; var moving = true
    @Environment(\.accessibilityReduceMotion) private var still
    init(_ id: String, moving: Bool = true) { self.id = id; self.moving = moving }
    var body: some View {
        let m = Engine.shared.moves(id); let run = moving && !still && m.frames.count > 1
        TimelineView(.animation(minimumInterval: 1 / 30, paused: !run)) { tl in
            let n = Double(m.frames.count); let x = run ? tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3.4) / 3.4 * n : n * 0.45
            Canvas { g, size in
                guard m.box.count == 4, !m.frames.isEmpty else { return }
                let b = m.box, z = min(size.width / (b[2] - b[0]), size.height / (b[3] - b[1])) * 0.96, i = Int(x) % m.frames.count, k = x - Double(Int(x)), a = m.frames[i], c = m.frames[(i + 1) % m.frames.count]
                func v(_ j: Int) -> Double { a[j] + (c[j] - a[j]) * k }
                func at(_ j: Int) -> CGPoint { CGPoint(x: size.width / 2 + (v(j) - (b[0] + b[2]) / 2) * z, y: size.height - (b[3] - v(j + 1)) * z) }
                for j in stride(from: 0, to: a.count - 6, by: 7) { let p = at(j), q = at(j + 3), r = v(j + 2) * z, s = v(j + 5) * z, col = GraphicsContext.Shading.color(SKIN[Int(a[j + 6])])
                    g.fill(limbPath(p, r, q, s), with: col); g.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)), with: col); g.fill(Path(ellipseIn: CGRect(x: q.x - s, y: q.y - s, width: 2 * s, height: 2 * s)), with: col) }
            }
        }.accessibilityHidden(true)
    }
}
struct Thumb: View { let id: String, group: String; var size: CGFloat = 64
    var body: some View { Figure(id, moving: size > 70).frame(width: size, height: size).background(Color.group(group), in: RoundedRectangle(cornerRadius: 14)) } }

/// The four moments of a movement, coloured as they happen.
struct Steps: View { let names: [String], states: [String]
    var body: some View { HStack(alignment: .top, spacing: 6) { ForEach(names.indices, id: \.self) { i in let s = i < states.count ? states[i] : "todo"
        VStack(alignment: .leading, spacing: 6) { Capsule().fill(s == "now" ? Color.marigold : s == "done" ? Color(hex: 0x3DF08A) : s == "miss" ? Color(hex: 0xFF2F4B) : Color(hex: 0x6A5080)).frame(height: 7); Text(names[i]).font(Type.body(12.5, 600)).foregroundStyle(s == "now" ? .white : s == "miss" ? Color(hex: 0xFFC3CB) : Color(hex: 0xDCCBE6)).fixedSize(horizontal: false, vertical: true) }.frame(maxWidth: .infinity, alignment: .leading) } } } }
