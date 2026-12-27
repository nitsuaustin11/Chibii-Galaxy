import SwiftUI

/// The stand-in design. Restyle the widget here; the app and the widget both use it.
struct CutieFace: View {
    var body: some View {
        GeometryReader { g in
            let s = min(g.size.width, g.size.height)
            ZStack {
                Ellipse().fill(.black.opacity(0.12))
                    .frame(width: s * 0.72, height: s * 0.08).offset(y: s * 0.42)
                UnevenRoundedRectangle(topLeadingRadius: s * 0.42, bottomLeadingRadius: s * 0.28,
                                       bottomTrailingRadius: s * 0.28, topTrailingRadius: s * 0.42)
                    .fill(Color(red: 1, green: 0.56, blue: 0.65))
                    .frame(width: s * 0.84, height: s * 0.78)
                HStack(spacing: s * 0.27) { eye(s); eye(s) }.offset(y: s * 0.02)
                HStack(spacing: s * 0.46) { cheek(s); cheek(s) }.offset(y: s * 0.12)
                Smile().stroke(ink, style: .init(lineWidth: s * 0.028, lineCap: .round))
                    .frame(width: s * 0.13, height: s * 0.06).offset(y: s * 0.12)
            }
            .frame(width: g.size.width, height: g.size.height)
        }
    }
    private var ink: Color { Color(red: 0.25, green: 0.09, blue: 0.16) }
    private func eye(_ s: CGFloat) -> some View { Circle().fill(ink).frame(width: s * 0.085) }
    private func cheek(_ s: CGFloat) -> some View {
        Ellipse().fill(Color(red: 0.95, green: 0.38, blue: 0.5)).frame(width: s * 0.12, height: s * 0.075)
    }
}

struct Smile: Shape {
    func path(in r: CGRect) -> Path {
        Path { p in
            p.move(to: .init(x: r.minX, y: r.minY))
            p.addQuadCurve(to: .init(x: r.maxX, y: r.minY), control: .init(x: r.midX, y: r.maxY * 1.9))
        }
    }
}

struct CutieWords: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Your cutie").font(.system(.title3, design: .rounded, weight: .semibold))
            Text("Hanging out").font(.system(.subheadline, design: .rounded)).opacity(0.75)
        }
        .foregroundStyle(Color(red: 0.35, green: 0.17, blue: 0.11))
    }
}

let cutieBackground = Color(red: 1, green: 0.89, blue: 0.72)
