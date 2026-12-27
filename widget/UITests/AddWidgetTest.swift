import XCTest

/// Opens the app, then puts the widget on the simulated Home Screen the way a person would.
final class AddWidgetTest: XCTestCase {
    private var step = 0
    private func shot(_ name: String) {
        step += 1
        let url = URL(fileURLWithPath: "/tmp/cutie-shots/\(step)-\(name).png")
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: url)
    }
    private func fail(_ what: String, _ sb: XCUIApplication) {
        shot("stuck")
        try? sb.debugDescription.write(toFile: "/tmp/cutie-shots/stuck.txt", atomically: true, encoding: .utf8)
        XCTFail("Could not find: \(what)")
    }

    func testAddWidget() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch(); sleep(2); shot("app")
        let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        XCUIDevice.shared.press(.home); sleep(2)
        sb.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.68)).press(forDuration: 2.5); sleep(1)
        let edit = sb.buttons["Edit"].firstMatch
        if edit.waitForExistence(timeout: 5) { edit.tap() }
        let add = sb.buttons["Add Widget"].firstMatch
        guard add.waitForExistence(timeout: 8) else { return fail("Add Widget in the Edit menu", sb) }
        add.tap()
        let search = sb.searchFields.firstMatch
        guard search.waitForExistence(timeout: 15) else { return fail("widget search", sb) }
        search.tap(); search.typeText("Cutie"); sleep(3); shot("gallery")
        let hit = sb.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Cutie' AND NOT (elementType == %d)", XCUIElement.ElementType.icon.rawValue)).allElementsBoundByIndex.last { $0.isHittable }
        guard let hit else { return fail("Cutie in the gallery", sb) }
        hit.tap(); sleep(2)
        sb.swipeLeft(); sleep(2); shot("pick-size")
        let place = sb.buttons.matching(NSPredicate(format: "label CONTAINS 'Add Widget'")).allElementsBoundByIndex.last { $0.isHittable }
        guard let place else { return fail("the Add Widget button", sb) }
        place.tap(); sleep(3)
        XCUIDevice.shared.press(.home); sleep(4)
        shot("home-screen")
        try? sb.debugDescription.write(toFile: "/tmp/cutie-shots/home.txt", atomically: true, encoding: .utf8)
    }
}
