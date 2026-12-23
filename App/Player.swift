import AVFoundation
import MediaPlayer
import UIKit
import WidgetKit

struct Song: Codable {
    var key: String
    var title: String
    var artist: String
    var art: String?
    /// Пусто, если песню может играть только страница (YouTube).
    var url: String?
    var duration: Double
    /// Исходная запись страницы, чтобы вернуть ей очередь после перезапуска.
    var raw: String
}

/// Весь звук программы. Работает и без открытого окна: с экрана блокировки и из виджета. Используется только из главного потока.
final class Player: NSObject {
    static let shared = Player()

    private struct Saved: Codable { var queue: [Song] = []; var index = 0; var recents: [Song] = [] }

    /// События для страницы.
    var emit: (([String: Any]) -> Void)?
    var onScreen = false
    private(set) var queue: [Song] = []
    private(set) var index = 0
    private var recents: [Song] = []
    private var repeatOne = false
    private var loaded: String?
    private var wantsPlay = false
    private var failures = 0
    private var cut = false
    private let player = AVPlayer()
    private var statusWatch: NSKeyValueObservation?
    private var controlWatch: NSKeyValueObservation?
    private var artwork: (key: String, item: MPMediaItemArtwork)?
    private var tint: [String: [Double]] = [:]

    private static let file: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return base.appendingPathComponent("player.json")
    }()

    var song: Song? { queue.indices.contains(index) ? queue[index] : nil }
    /// Четыре обложки виджета: последние песни, а пока их мало, следующие из очереди.
    private var tiles: [Song] {
        var used: Set<String> = [song?.key ?? ""], list: [Song] = []
        let next = Array(queue.dropFirst(index + 1))
        for s in recents + next + queue {
            if s.url != nil, list.count < 4, used.insert(s.key).inserted { list.append(s) }
        }
        return list
    }
    var position: Double { let t = player.currentTime().seconds; return loaded != nil && t.isFinite ? max(0, t) : 0 }
    var duration: Double {
        if let t = player.currentItem?.duration.seconds, t.isFinite, t > 0 { return t }
        return song?.duration ?? 0
    }

    private override init() {
        super.init()
        if let data = try? Data(contentsOf: Player.file), let saved = try? JSONDecoder().decode(Saved.self, from: data) {
            queue = saved.queue; index = saved.index; recents = saved.recents
        }
        player.automaticallyWaitsToMinimizeStalling = true
        controlWatch = player.observe(\.timeControlStatus, options: [.new]) { [weak self] _, _ in DispatchQueue.main.async { self?.changed() } }
        player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 0.5, preferredTimescale: 600), queue: .main) { [weak self] _ in self?.tell() }
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(ended(_:)), name: .AVPlayerItemDidPlayToEndTime, object: nil)
        center.addObserver(self, selector: #selector(broke(_:)), name: .AVPlayerItemFailedToPlayToEndTime, object: nil)
        center.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        commands()
    }

    // MARK: Управление

    func setQueue(_ songs: [Song], index at: Int, repeatOne one: Bool) {
        queue = songs; index = max(0, min(at, songs.count - 1)); repeatOne = one
        persist()
    }

    func play(at i: Int) {
        guard queue.indices.contains(i) else { return }
        index = i
        guard let song, let text = song.url, let url = URL(string: text) else { return }
        wantsPlay = true
        loaded = song.key
        let asset = AVURLAsset(url: url, options: [AVURLAssetOverrideMIMETypeKey: "audio/mpeg"])
        let item = AVPlayerItem(asset: asset)
        statusWatch = item.observe(\.status, options: [.new]) { [weak self] item, _ in
            DispatchQueue.main.async {
                guard let self, self.player.currentItem === item else { return }
                if item.status == .failed { self.failed() } else if item.status == .readyToPlay { self.failures = 0; self.changed() }
            }
        }
        asset.loadTracks(withMediaType: .audio) { [weak self, weak item] tracks, _ in
            DispatchQueue.main.async {
                guard let item, let track = tracks?.first else { return }
                BeatTap.attach(to: item, track: track) { self?.beat() }
            }
        }
        session()
        player.replaceCurrentItem(with: item)
        player.play()
        recents.removeAll { $0.key == song.key }
        recents.insert(song, at: 0)
        recents = Array(recents.prefix(9))
        persist()
        loadArt(song)
        fillTiles()
        changed()
    }

    private func fillTiles() { for old in tiles where !FileManager.default.fileExists(atPath: Store.artURL(old.key).path) { loadArt(old) } }

    /// Программу открыли: отдаём виджету прошлую песню, даже если ничего не включали.
    func refresh() {
        guard let song, song.url != nil else { return }
        if tint[song.key] == nil { loadArt(song) }
        fillTiles()
        lastWidget = ""
        widget()
    }

    func resume() {
        guard let song, song.url != nil else { return }
        if loaded != song.key || player.currentItem == nil || player.currentItem?.status == .failed { play(at: index); return }
        wantsPlay = true
        session()
        player.play()
        changed()
    }

    func pause() { wantsPlay = false; player.pause(); changed() }
    func toggle() { wantsPlay ? pause() : resume() }

    /// Страница включила видео: освобождаем звук.
    func stop() { wantsPlay = false; loaded = nil; player.replaceCurrentItem(with: nil); changed() }

    func seek(_ seconds: Double) {
        player.seek(to: CMTime(seconds: max(0, seconds), preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            DispatchQueue.main.async { self?.emit?(["ev": "seeked"]); self?.changed() }
        }
    }

    func next() { step(from: index + 1) }

    func previous() {
        if position > 3 { seek(0); return }
        var i = index - 1
        while i >= 0, queue[i].url == nil, !onScreen { i -= 1 }
        if i < 0 { seek(0) } else { step(from: i) }
    }

    func playRecent(_ key: String) {
        if key == song?.key, loaded == key { resume(); return }
        guard let i = recents.firstIndex(where: { $0.key == key }) else {
            if let i = queue.firstIndex(where: { $0.key == key }) { play(at: i) }
            return
        }
        queue = recents
        emit?(["ev": "queue", "queue": queue.map(\.raw), "index": i])
        play(at: i)
    }

    private func step(from start: Int) {
        guard queue.indices.contains(start) else { wantsPlay = false; changed(); return }
        if queue[start].url != nil { play(at: start); return }
        // Видео YouTube может включить только открытая страница, в фоне пропускаем его.
        if onScreen { stop(); emit?(["ev": "need", "index": start]) } else { step(from: start + 1) }
    }

    // MARK: События системы

    @objc private func ended(_ note: Notification) {
        DispatchQueue.main.async {
            guard let item = note.object as? AVPlayerItem, item === self.player.currentItem else { return }
            if self.repeatOne { self.player.seek(to: .zero); self.player.play(); self.changed() } else { self.next() }
        }
    }

    @objc private func broke(_ note: Notification) {
        DispatchQueue.main.async { if let item = note.object as? AVPlayerItem, item === self.player.currentItem { self.failed() } }
    }

    private func failed() {
        failures += 1
        wantsPlay = false
        loaded = nil
        if onScreen { emit?(["ev": "error"]) } else if failures < 4 { next() }
        changed()
    }

    @objc private func interrupted(_ note: Notification) {
        guard let value = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let type = AVAudioSession.InterruptionType(rawValue: value) else { return }
        let options = AVAudioSession.InterruptionOptions(rawValue: note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
        DispatchQueue.main.async {
            // Звонок или другая программа: после них продолжаем, если музыка играла.
            if type == .began { self.cut = self.wantsPlay; self.wantsPlay = false; self.changed() }
            else if type == .ended, self.cut { self.cut = false; if options.contains(.shouldResume) { self.resume() } }
        }
    }

    private func session() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
    }

    private func commands() {
        let c = MPRemoteCommandCenter.shared()
        c.playCommand.addTarget { [weak self] _ in self?.resume(); return .success }
        c.pauseCommand.addTarget { [weak self] _ in self?.pause(); return .success }
        c.togglePlayPauseCommand.addTarget { [weak self] _ in self?.toggle(); return .success }
        c.nextTrackCommand.addTarget { [weak self] _ in self?.next(); return .success }
        c.previousTrackCommand.addTarget { [weak self] _ in self?.previous(); return .success }
        c.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let event = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            self?.seek(event.positionTime)
            return .success
        }
    }

    // MARK: Что показываем

    private(set) var beats = 0
    private func beat() { beats += 1; if onScreen { emit?(["ev": "beat"]) } }

    func tell() {
        guard onScreen, let song else { return }
        emit?(["ev": "state", "key": song.key, "index": index, "playing": wantsPlay, "moving": player.timeControlStatus == .playing, "t": position, "d": duration, "loaded": loaded != nil])
    }

    private func changed() {
        // Наушники отключили: iOS сама ставит паузу.
        if wantsPlay, player.timeControlStatus == .paused, player.currentItem?.status == .readyToPlay, position > 0.5, position < duration - 1 { wantsPlay = false }
        tell()
        guard let song, song.url != nil else { return }
        var info: [String: Any] = [MPMediaItemPropertyTitle: song.title, MPMediaItemPropertyArtist: song.artist, MPMediaItemPropertyPlaybackDuration: duration,
                                   MPNowPlayingInfoPropertyElapsedPlaybackTime: position, MPNowPlayingInfoPropertyPlaybackRate: player.timeControlStatus == .playing ? 1.0 : 0.0]
        if let artwork, artwork.key == song.key { info[MPMediaItemPropertyArtwork] = artwork.item }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        widget()
    }

    private var lastWidget = ""
    private func widget() {
        guard let song else { return }
        var s = Snapshot()
        s.song = Snapshot.Song(key: song.key, title: song.title, artist: song.artist)
        s.playing = wantsPlay; s.position = position; s.duration = duration; s.at = Date()
        if let c = tint[song.key] { s.red = c[0]; s.green = c[1]; s.blue = c[2] }
        s.recents = tiles.map { Snapshot.Song(key: $0.key, title: $0.title, artist: $0.artist) }
        Store.save(s)
        // Просим iOS перерисовать виджет, только когда на нём правда что-то поменялось.
        let start = s.playing ? Int((s.at.timeIntervalSince1970 - s.position) / 3) : Int(s.position)
        let mark = "\(song.key)|\(s.playing)|\(start)|\(Int(s.duration))|\(s.red)|\(s.recents.map(\.key))"
        if mark != lastWidget { lastWidget = mark; hold(); WidgetCenter.shared.reloadAllTimelines() }
    }

    /// После паузы iOS быстро усыпляет программу, а виджету ещё надо успеть забрать у неё данные.
    private func hold() {
        guard Store.group == nil, !onScreen else { return }
        var id = UIBackgroundTaskIdentifier.invalid
        let end = { if id != .invalid { UIApplication.shared.endBackgroundTask(id); id = .invalid } }
        id = UIApplication.shared.beginBackgroundTask(expirationHandler: end)
        DispatchQueue.main.asyncAfter(deadline: .now() + 10, execute: end)
    }

    private func loadArt(_ song: Song) {
        guard let text = song.art, let url = URL(string: text) else { return }
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let data, let image = UIImage(data: data) else { return }
            let side = min(image.size.width, image.size.height), scale = 240 / max(1, side)
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let small = UIGraphicsImageRenderer(size: CGSize(width: 240, height: 240), format: format).image { _ in
                let w = image.size.width * scale, h = image.size.height * scale
                image.draw(in: CGRect(x: (240 - w) / 2, y: (240 - h) / 2, width: w, height: h))
            }
            try? small.jpegData(compressionQuality: 0.85)?.write(to: Store.artURL(song.key), options: .atomic)
            let color = Player.tint(of: small)
            DispatchQueue.main.async {
                guard let self else { return }
                self.tint[song.key] = color
                if song.key == self.song?.key { self.artwork = (song.key, Player.cover(image)) }
                self.lastWidget = ""
                self.changed()
                self.clean()
            }
        }.resume()
    }

    private static func cover(_ image: UIImage) -> MPMediaItemArtwork { MPMediaItemArtwork(boundsSize: image.size) { _ in image } }

    /// Насыщенный тёмный цвет обложки для фона виджета.
    private static func tint(of image: UIImage) -> [Double] {
        guard let cg = image.cgImage else { return [0.16, 0.24, 0.03] }
        var px = [UInt8](repeating: 0, count: 16 * 16 * 4)
        let ok = px.withUnsafeMutableBytes { raw -> Bool in
            guard let ctx = CGContext(data: raw.baseAddress, width: 16, height: 16, bitsPerComponent: 8, bytesPerRow: 64, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: 16, height: 16))
            return true
        }
        guard ok else { return [0.16, 0.24, 0.03] }
        var sum = [0.0, 0.0, 0.0], weight = 0.0
        for i in stride(from: 0, to: px.count, by: 4) {
            let c = [Double(px[i]) / 255, Double(px[i + 1]) / 255, Double(px[i + 2]) / 255]
            let w = c.max()! - c.min()! + 0.03
            for k in 0..<3 { sum[k] += c[k] * w }
            weight += w
        }
        let c = sum.map { $0 / weight }, light = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
        let k = light > 0.26 ? 0.26 / light : 1
        return c.map { min(1, $0 * k) }
    }

    private func clean() {
        guard let files = try? FileManager.default.contentsOfDirectory(at: Store.folder, includingPropertiesForKeys: nil) else { return }
        let keep = Set((recents + tiles + [song].compactMap { $0 }).map { Store.artName($0.key) })
        for f in files where f.lastPathComponent.hasPrefix("art-") && !keep.contains(f.lastPathComponent) { try? FileManager.default.removeItem(at: f) }
    }

    private func persist() {
        if let data = try? JSONEncoder().encode(Saved(queue: queue, index: index, recents: recents)) { try? data.write(to: Player.file, options: .atomic) }
    }
}
