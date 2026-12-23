import AppIntents
import Foundation

/// Общая папка программы и виджета. AltStore и Sideloadly меняют имя группы при подписи, поэтому берём его из профиля.
enum Store {
    static let group: URL? = {
        #if targetEnvironment(simulator)
        if ProcessInfo.processInfo.environment["FAZ_NOGROUP"] != nil { return nil }
        #endif
        var names = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] ?? []
        if let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let data = try? Data(contentsOf: url),
           let a = data.range(of: Data("<?xml".utf8)), let b = data.range(of: Data("</plist>".utf8), in: a.lowerBound..<data.endIndex),
           let plist = try? PropertyListSerialization.propertyList(from: data.subdata(in: a.lowerBound..<b.upperBound), format: nil) as? [String: Any],
           let rights = plist["Entitlements"] as? [String: Any], let groups = rights["com.apple.security.application-groups"] as? [String] { names += groups }
        names.append("group.com.spotifaz.player")
        for name in names { if let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: name) { return url } }
        return nil
    }()

    /// Общая папка, а если подпись её не дала, своя: у программы своя, у виджета своя копия.
    static let folder: URL = {
        if let group { return group }
        let own = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("widget")
        try? FileManager.default.createDirectory(at: own, withIntermediateDirectories: true)
        return own
    }()

    static let port: UInt16 = 47813
    static func allowed(_ name: String) -> Bool { name == "now.json" || name.range(of: "^art-[0-9]+\\.jpg$", options: .regularExpression) != nil }

    /// Виджет без общей папки забирает свежие данные у программы. Если она спит, остаётся прошлая копия.
    static func pull(into folder: URL) async {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 3
        c.timeoutIntervalForResource = 5
        let net = URLSession(configuration: c)
        func get(_ name: String) async -> Data? {
            guard let url = URL(string: "http://127.0.0.1:\(port)/\(name)"), let (data, answer) = try? await net.data(from: url), (answer as? HTTPURLResponse)?.statusCode == 200 else { return nil }
            return data
        }
        guard let data = await get("now.json"), let s = try? JSONDecoder().decode(Snapshot.self, from: data) else { return }
        try? data.write(to: folder.appendingPathComponent("now.json"), options: .atomic)
        let names = ([s.song].compactMap { $0 } + s.recents).map { artName($0.key) }
        for name in Set(names) {
            let file = folder.appendingPathComponent(name)
            if !FileManager.default.fileExists(atPath: file.path), let art = await get(name) { try? art.write(to: file, options: .atomic) }
        }
        for old in (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? [] where old.hasPrefix("art-") && !names.contains(old) {
            try? FileManager.default.removeItem(at: folder.appendingPathComponent(old))
        }
    }

    static func loadSnapshot() -> Snapshot? {
        guard let data = try? Data(contentsOf: folder.appendingPathComponent("now.json")) else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }

    static func save(_ snapshot: Snapshot) {
        guard let data = try? JSONEncoder().encode(snapshot) else { return }
        try? data.write(to: folder.appendingPathComponent("now.json"), options: .atomic)
    }

    static func artName(_ key: String) -> String {
        var hash: UInt64 = 5381
        for byte in key.utf8 { hash = (hash &* 33) ^ UInt64(byte) }
        return "art-\(hash).jpg"
    }
    static func artURL(_ key: String) -> URL { folder.appendingPathComponent(artName(key)) }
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
