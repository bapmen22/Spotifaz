import AppIntents
import Foundation

/// Общая папка программы и виджета. AltStore и Sideloadly меняют имя группы при подписи, поэтому берём его из профиля.
enum Store {
    static let folder: URL? = {
        var names = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] ?? []
        if let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let data = try? Data(contentsOf: url),
           let a = data.range(of: Data("<?xml".utf8)), let b = data.range(of: Data("</plist>".utf8), in: a.lowerBound..<data.endIndex),
           let plist = try? PropertyListSerialization.propertyList(from: data.subdata(in: a.lowerBound..<b.upperBound), format: nil) as? [String: Any],
           let rights = plist["Entitlements"] as? [String: Any], let groups = rights["com.apple.security.application-groups"] as? [String] { names += groups }
        names.append("group.com.spotifaz.player")
        for name in names { if let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: name) { return url } }
        return nil
    }()

    static func loadSnapshot() -> Snapshot? {
        guard let folder, let data = try? Data(contentsOf: folder.appendingPathComponent("now.json")) else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }

    static func save(_ snapshot: Snapshot) {
        guard let folder, let data = try? JSONEncoder().encode(snapshot) else { return }
        try? data.write(to: folder.appendingPathComponent("now.json"), options: .atomic)
    }

    static func artURL(_ key: String) -> URL? {
        var hash: UInt64 = 5381
        for byte in key.utf8 { hash = (hash &* 33) ^ UInt64(byte) }
        return folder?.appendingPathComponent("art-\(hash).jpg")
    }
}

/// То, что виджет показывает на экране.
struct Snapshot: Codable {
    struct Song: Codable { var key: String; var title: String; var artist: String }
    var song: Song?
    var playing = false
    var position = 0.0
    var duration = 0.0
    var at = Date()
    var red = 0.16
    var green = 0.24
    var blue = 0.03
    var recents: [Song] = []
}

/// Кнопки виджета выполняются внутри программы, она и заполняет эти действия при запуске.
enum Remote {
    static var toggle: (() -> Void)?
    static var next: (() -> Void)?
    static var play: ((String) -> Void)?
}

struct ToggleIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Играть или пауза"
    static var isDiscoverable: Bool = false
    init() {}
    @MainActor func perform() async throws -> some IntentResult {
        Remote.toggle?()
        try? await Task.sleep(nanoseconds: 400_000_000)
        return .result()
    }
}

struct NextIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Следующая песня"
    static var isDiscoverable: Bool = false
    init() {}
    @MainActor func perform() async throws -> some IntentResult {
        Remote.next?()
        try? await Task.sleep(nanoseconds: 400_000_000)
        return .result()
    }
}

struct PlayRecentIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Включить песню"
    static var isDiscoverable: Bool = false
    @Parameter(title: "Песня") var key: String
    init() {}
    init(key: String) { self.key = key }
    @MainActor func perform() async throws -> some IntentResult {
        Remote.play?(key)
        try? await Task.sleep(nanoseconds: 900_000_000)
        return .result()
    }
}
