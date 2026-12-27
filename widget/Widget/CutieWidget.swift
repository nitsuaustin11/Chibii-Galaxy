import SwiftUI
import WidgetKit

struct CutieEntry: TimelineEntry { let date: Date }

struct CutieProvider: TimelineProvider {
    func placeholder(in context: Context) -> CutieEntry { .init(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (CutieEntry) -> Void) { completion(.init(date: .now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<CutieEntry>) -> Void) {
        completion(Timeline(entries: [.init(date: .now)], policy: .never))
    }
}

struct CutieWidgetView: View {
    @Environment(\.widgetFamily) private var family
    var body: some View {
        Group {
            switch family {
            case .systemMedium: HStack(spacing: 16) { CutieFace(); CutieWords().frame(maxWidth: .infinity, alignment: .leading) }
            case .systemLarge: VStack(spacing: 12) { CutieFace(); CutieWords() }
            default: CutieFace()
            }
        }
        .containerBackground(cutieBackground, for: .widget)
    }
}

@main
struct CutieWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "CutieWidget", provider: CutieProvider()) { _ in CutieWidgetView() }
            .configurationDisplayName("Cutie")
            .description("A little friend for your Home Screen.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
