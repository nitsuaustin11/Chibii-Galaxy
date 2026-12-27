import SwiftUI

@main
struct CutieApp: App {
    var body: some Scene {
        WindowGroup {
            VStack(spacing: 20) {
                CutieFace().frame(width: 220, height: 220)
                CutieWords()
                Text("Touch and hold your Home Screen, tap Edit, then Add Widget, and pick Cutie.")
                    .font(.system(.body, design: .rounded)).multilineTextAlignment(.center)
                    .foregroundStyle(Color(red: 0.35, green: 0.17, blue: 0.11))
            }
            .padding(32)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(cutieBackground)
        }
    }
}
