import XCTest

final class Walk: XCTestCase {
    private var n = 0
    private func shot(_ t: String) { Thread.sleep(forTimeInterval: 0.9); n += 1; try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(filePath: "/tmp/shots/\(String(format: "%02d", n))-\(t).png")) }
    func testWalk() {
        continueAfterFailure = false; let a = XCUIApplication(); a.launchArguments = ["-fresh", "-demo"]; a.launch()
        func tap(_ t: String) { let b = a.buttons[t].firstMatch; if !b.waitForExistence(timeout: 20) { shot("missing"); XCTFail("Could not find: \(t)"); return }; b.tap() }
        func see(_ t: String, _ s: Double = 20) { if !a.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", t)).firstMatch.waitForExistence(timeout: s) { shot("missing"); XCTFail("Not on screen: \(t)") } }
        see("AI trainer"); shot("welcome"); tap("Build my plan"); see("What is your goal"); shot("goal"); tap("Continue")
        for (k, v) in [("Height, cm", "172"), ("Weight, kg", "82"), ("Age", "29")] { let f = a.textFields[k]; XCTAssertTrue(f.waitForExistence(timeout: 10)); f.tap(); f.typeText(v) }
        a.swipeUp(); see("27.7"); shot("body"); tap("Continue"); tap("Tue"); tap("Thu"); tap("Sat"); tap("Sun"); shot("days"); tap("Continue"); tap("Continue"); shot("diet"); tap("Show my plan")
        see("Page 1 of 8"); shot("plan"); a.tabBars.buttons["Today"].tap(); see("Day 1"); shot("today"); tap("Start day 1"); see("sets of each"); shot("day"); tap("Open camera and start"); tap("I am ready")
        XCTAssertTrue(a.buttons["Finish set"].waitForExistence(timeout: 20)); Thread.sleep(forTimeInterval: 5); shot("live"); see("again. Shake", 90); shot("rest"); XCTAssertTrue(a.buttons["Finish set"].waitForExistence(timeout: 20)); Thread.sleep(forTimeInterval: 4); shot("live2")
        tap("Leave"); a.alerts.buttons["Leave"].tap(); see("of your movement had good form"); shot("report"); a.swipeUp(); shot("replay"); a.swipeUp(); tap("Done")
        for t in ["Train", "Food", "Coach", "You"] { a.tabBars.buttons[t].tap(); shot(t.lowercased()) }
        a.buttons.containing(NSPredicate(format: "label CONTAINS 'Rewards and challenges'")).firstMatch.tap(); see("points"); shot("rewards")
    }
}
