import XCTest
import MediaPipeTasksVision
@testable import DworldFit

/// Runs on a real iOS system: the rules, the body tracker and the PDF.
final class Tests: XCTestCase {
    func testCoachCountsAndCatchesMistakes() {
        let e = Engine.shared
        for id in ["squat", "pushup", "tree", "kneeraise"] {
            XCTAssertTrue(e.obj("begin", id, 3, 0).ok); var done = false, caught = 0, t = 1.0, n = 0; let at = Date()
            while !done && t < 90000 { let r = e.obj("step", J.read(e.call("demo", id, t)).numbers, t); if !r["bad"].list.isEmpty { caught += 1 }; done = r["done"].b; t += 60; n += 1 }
            XCTAssertTrue(done, id); XCTAssertGreaterThan(caught, 0, id); XCTAssertEqual(e.obj("finish", "test", "2026-12-28", t)["set"]["hold"].b, id == "tree"); print("FIT \(id) ok, \(Int(Date().timeIntervalSince(at) * 1000) / max(1, n)) ms a frame")
        }
    }
    func testTrackerFindsABody() throws {
        let u = try XCTUnwrap(Bundle(for: Tests.self).url(forResource: "person", withExtension: "jpg")); let img = try XCTUnwrap(UIImage(contentsOfFile: u.path)); let p = try Tracker.open(); var n = 0
        for k in 1...3 { n = Tracker.points(try p.detect(videoFrame: MPImage(uiImage: img), timestampInMilliseconds: k * 40), 1).count }
        print("FIT tracker \(n) values"); XCTAssertEqual(n, 99)
    }
    func testPlanPdf() {
        let s: [String: Any] = ["log": [], "food": [:], "swaps": [:], "joins": [], "profile": ["goal": "fatloss", "aim": "lose", "level": 1, "days": [1, 3, 5], "minutes": 20, "gear": "", "care": [], "medical": false, "diet": "veg", "avoid": [], "sex": "m", "cm": 172, "kg": 82, "age": 29, "start": "2026-12-28"]]
        let b = Book(Engine.shared.obj("book", J.text(s), "Asha", "2026-12-28")); let d = b.pdf(); print("FIT pdf \(d.count) bytes, \(b.pages.count) pages"); XCTAssertEqual(b.pages.count, 8); XCTAssertGreaterThan(d.count, 20000)
        #if targetEnvironment(simulator)
        try? d.write(to: URL(filePath: "/tmp/shots/plan.pdf"))
        #endif
    }
}
