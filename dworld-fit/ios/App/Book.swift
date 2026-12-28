import SwiftUI
import CoreText

/// The person's plan book. The same pages are shown on screen and saved as a PDF.
struct Book {
    let pages: [J]
    init(_ j: J) { pages = j["pages"].list }
    static func mine() -> Book { Book(Engine.shared.obj("book", J.text(Store.shared.state), Store.shared.firstName, Store.iso())) }
    private func col(_ s: String) -> CGColor { let v = UInt32(s.dropFirst(), radix: 16) ?? 0; return CGColor(srgbRed: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1) }
    /// Draws one A4 page in points, top-left origin.
    func draw(_ g: CGContext, _ n: Int) {
        g.setFillColor(col(pages[n]["bg"].s)); g.fill(CGRect(x: 0, y: 0, width: 595, height: 842))
        g.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
        for o in pages[n]["ops"].list { switch o[0].s {
            case "r": let r = CGRect(x: o[1].d, y: o[2].d, width: o[3].d, height: o[4].d); let c = min(o[5].d, r.width / 2, r.height / 2); g.setFillColor(col(o[6].s)); g.addPath(CGPath(roundedRect: r, cornerWidth: c, cornerHeight: c, transform: nil)); g.fillPath()
            case "t": let l = CTLineCreateWithAttributedString(NSAttributedString(string: o[6].s, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): Face.file("pdf_" + o[3].s, o[4].d), NSAttributedString.Key(kCTForegroundColorAttributeName as String): col(o[5].s)])); g.textPosition = CGPoint(x: o[1].d, y: o[2].d); CTLineDraw(l, g)
            case "c": let a = CGPoint(x: o[1].d, y: o[2].d), b = CGPoint(x: o[4].d, y: o[5].d), r = o[3].d, s = o[6].d; g.setFillColor(col(o[7].s)); g.addPath(limbPath(a, r, b, s).cgPath); g.fillPath(); g.fillEllipse(in: CGRect(x: a.x - r, y: a.y - r, width: 2 * r, height: 2 * r)); g.fillEllipse(in: CGRect(x: b.x - s, y: b.y - s, width: 2 * s, height: 2 * s))
            default: break } }
    }
    func pdf() -> Data { UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842)).pdfData { p in for n in pages.indices { p.beginPage(); draw(p.cgContext, n) } } }
}

struct PlanBook: View {
    @State private var book: Book?; @State private var at: Int? = 0; @State private var file: URL?
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            H1("Your plan").padding(.horizontal, 20)
            if let book {
                ScrollView(.horizontal) { LazyHStack(spacing: 14) { ForEach(book.pages.indices, id: \.self) { n in
                    Canvas { g, size in g.withCGContext { c in let z = size.width / 595; c.scaleBy(x: z, y: z); book.draw(c, n) } }.aspectRatio(595 / 842, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 16)).containerRelativeFrame(.horizontal) { w, _ in w - 60 }.accessibilityElement().accessibilityLabel("Plan page \(n + 1) of \(book.pages.count)") } }.scrollTargetLayout() }
                    .contentMargins(.horizontal, 30, for: .scrollContent).scrollTargetBehavior(.viewAligned).scrollPosition(id: $at).scrollIndicators(.hidden)
                Soft("Page \((at ?? 0) + 1) of \(book.pages.count). Swipe to turn.").padding(.horizontal, 20)
                if let file { ShareLink(item: file) { Text("Save or share PDF").font(Face.body(16, 600)).foregroundStyle(Color.onBtn).frame(maxWidth: .infinity, minHeight: 54).background(Color.btn, in: Capsule()) }.padding(.horizontal, 20) }
            } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
        }.padding(.vertical, 8).frame(maxHeight: .infinity, alignment: .top).background(Color.page)
            .task { let b = Book.mine(); book = b; let u = URL.temporaryDirectory.appending(path: "Dworld-Fit-plan.pdf"); if (try? b.pdf().write(to: u)) != nil { file = u } }
    }
}
