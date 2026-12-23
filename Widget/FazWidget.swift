import AppIntents
import SwiftUI
import WidgetKit

struct Entry: TimelineEntry { let date: Date; let snapshot: Snapshot? }

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), snapshot: nil) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: Date(), snapshot: Store.loadSnapshot())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let s = Store.loadSnapshot(), now = Date()
        var entries = [Entry(date: now, snapshot: s)]
        // Программу могли закрыть: после конца песни кнопка сама вернётся к «Играть».
        if var done = s, done.playing, done.duration > 0 {
            let end = done.at.addingTimeInterval(done.duration - done.position + 20)
            done.playing = false; done.position = 0
            if end > now { entries.append(Entry(date: end, snapshot: done)) } else { entries = [Entry(date: now, snapshot: done)] }
        }
        completion(Timeline(entries: entries, policy: .never))
    }
}

struct Cover: View {
    let key: String?
    var radius: CGFloat = 9
    var body: some View {
        Color.white.opacity(0.14)
            .aspectRatio(1, contentMode: .fit)
            .overlay {
                if let key, let url = Store.artURL(key), let image = UIImage(contentsOfFile: url.path) { Image(uiImage: image).resizable().scaledToFill() }
                else { Image(systemName: "music.note").font(.title3).foregroundStyle(.white.opacity(0.6)) }
            }
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
    }
}

struct PlayButton: View {
    let playing: Bool
    let size: CGFloat
    let tint: Color
    var body: some View {
        Button(intent: ToggleIntent()) {
            ZStack {
                Circle().fill(.white)
                Image(systemName: playing ? "pause.fill" : "play.fill").font(.system(size: size * 0.42, weight: .bold)).foregroundStyle(tint).offset(x: playing ? 0 : size * 0.04)
            }.frame(width: size, height: size)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(playing ? "Пауза" : "Играть")
    }
}

struct TrackBar: View {
    let s: Snapshot
    var body: some View {
        Group {
            if s.playing, s.duration > 0 {
                let start = s.at.addingTimeInterval(-s.position)
                ProgressView(timerInterval: start...start.addingTimeInterval(s.duration), countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
            } else {
                ProgressView(value: min(max(0, s.position), max(1, s.duration)), total: max(1, s.duration))
            }
        }
        .progressViewStyle(.linear)
        .tint(.white)
    }
}

struct FazView: View {
    @Environment(\.widgetFamily) private var family
    let entry: Entry

    private var tint: Color { entry.snapshot.map { Color(red: $0.red, green: $0.green, blue: $0.blue) } ?? Color(red: 0.16, green: 0.24, blue: 0.03) }

    var body: some View {
        Group {
            if let s = entry.snapshot, let song = s.song {
                if family == .systemSmall { small(s, song) } else { medium(s, song) }
            } else { empty }
        }
        .foregroundStyle(.white)
        .containerBackground(for: .widget) { LinearGradient(colors: [tint, tint.opacity(0.82)], startPoint: .top, endPoint: .bottom).background(.black) }
    }

    private func names(_ song: Snapshot.Song) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(song.title).font(.system(size: 16, weight: .bold))
            Text(song.artist).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.68))
        }.lineLimit(1)
    }

    private func medium(_ s: Snapshot, _ song: Snapshot.Song) -> some View {
        VStack(spacing: 8) {
            HStack(spacing: 11) {
                Cover(key: song.key).frame(width: 50, height: 50)
                names(song)
                Spacer(minLength: 4)
                PlayButton(playing: s.playing, size: 46, tint: tint)
                Image("Logo").resizable().scaledToFit().frame(width: 27, height: 27).frame(maxHeight: 48, alignment: .top)
            }
            .padding(.horizontal, 16)
            TrackBar(s: s)
            HStack(spacing: 12) {
                ForEach(0..<4, id: \.self) { i in
                    if i < s.recents.count {
                        Button(intent: PlayRecentIntent(key: s.recents[i].key)) { Cover(key: s.recents[i].key) }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Включить: \(s.recents[i].title)")
                    } else { RoundedRectangle(cornerRadius: 9, style: .continuous).fill(.white.opacity(0.07)).aspectRatio(1, contentMode: .fit) }
                }
            }
            .padding(.horizontal, 16)
        }
        .padding(.vertical, 12)
    }

    private func small(_ s: Snapshot, _ song: Snapshot.Song) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top) {
                Cover(key: song.key).frame(width: 60, height: 60)
                Spacer()
                PlayButton(playing: s.playing, size: 40, tint: tint)
            }
            Spacer(minLength: 0)
            names(song)
            TrackBar(s: s)
        }.padding(14)
    }

    private var empty: some View {
        VStack(spacing: 8) {
            Image("Logo").resizable().scaledToFit().frame(width: 44, height: 44)
            Text(Store.folder == nil ? "Программа подписана без общей папки, виджет не видит песни" : "Включите песню в spotiFAZ").font(.system(size: 13, weight: .semibold)).multilineTextAlignment(.center)
        }.padding(14)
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
