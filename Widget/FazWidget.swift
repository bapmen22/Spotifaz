import AppIntents
import SwiftUI
import WidgetKit

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), snapshot: nil) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { load { completion(Entry(date: Date(), snapshot: $0)) } }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        load { completion(plan($0)) }
    }
    private func load(_ done: @escaping (Snapshot?) -> Void) {
        Task {
            if Store.group == nil { await Store.pull(into: Store.folder) }
            done(Store.loadSnapshot())
        }
    }
    private func plan(_ s: Snapshot?) -> Timeline<Entry> {
        let now = Date()
        var entries = [Entry(date: now, snapshot: s)]
        // Программу могли закрыть: после конца песни кнопка сама вернётся к «Играть».
        if var done = s, done.playing, done.duration > 0 {
            let end = done.at.addingTimeInterval(done.duration - done.position + 20)
            done.playing = false; done.position = 0
            if end > now { entries.append(Entry(date: end, snapshot: done)) } else { entries = [Entry(date: now, snapshot: done)] }
        }
        return Timeline(entries: entries, policy: .never)
    }
}

@main
struct FazWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FazWidget", provider: Provider()) { FazView(entry: $0) }
            .configurationDisplayName("spotiFAZ")
            .description("Что играет сейчас и последние песни.")
            .supportedFamilies([.systemSmall, .systemMedium])
            .contentMarginsDisabled()
    }
}
