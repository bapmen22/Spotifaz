import SwiftUI
import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Виджет может запустить программу в фоне, поэтому плеер готов раньше окна.
        if Store.group == nil { LocalShare.shared.wake() }
        Remote.toggle = { AppDelegate.awake(); Player.shared.toggle() }
        Remote.next = { AppDelegate.awake(); Player.shared.next() }
        Remote.play = { AppDelegate.awake(); Player.shared.playRecent($0) }
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = WebScreen()
        window.makeKeyAndVisible()
        self.window = window
        #if targetEnvironment(simulator)
        SelfCheck.start(window)
        #endif
        return true
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        Player.shared.onScreen = true
        Player.shared.tell()
        AppDelegate.awake()
        Player.shared.refresh()
    }

    /// Если программа спала, адрес для виджета надо открыть снова.
    private static func awake() { if Store.group == nil { LocalShare.shared.wake() } }

    func applicationDidEnterBackground(_ application: UIApplication) {
        (window?.rootViewController as? WebScreen)?.run("window.__bg&&__bg()")
        Player.shared.onScreen = false
    }
}

#if targetEnvironment(simulator)
/// Проверка при сборке на GitHub. В программу для телефона этот код не попадает.
enum SelfCheck {
    @MainActor static func start(_ window: UIWindow) {
        guard let mode = ProcessInfo.processInfo.environment["FAZ_CHECK"], let screen = window.rootViewController as? WebScreen else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 14) { screen.run(mode == "lyrics" ? "document.getElementById('search').value='radiohead creep';document.getElementById('searchForm').requestSubmit();setTimeout(()=>document.querySelector('.tr[data-key]')?.click(),4500)" : "document.querySelector('.tr[data-key]')?.click()") }
        if mode == "lyrics" { DispatchQueue.main.asyncAfter(deadline: .now() + 20) { screen.run("document.getElementById('lyBtn').click()") } }
        if mode == "widget" {
            DispatchQueue.main.asyncAfter(deadline: .now() + 26) {
                let entry = Entry(date: Date(), snapshot: Store.loadSnapshot())
                let medium = FazView(entry: entry, forced: .systemMedium), small = FazView(entry: entry, forced: .systemSmall)
                window.rootViewController = UIHostingController(rootView: VStack(spacing: 24) {
                    medium.frame(width: 364, height: 170).background(medium.tint).clipShape(RoundedRectangle(cornerRadius: 24))
                    small.frame(width: 170, height: 170).background(small.tint).clipShape(RoundedRectangle(cornerRadius: 24))
                }.frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.gray))
            }
        }
        if ProcessInfo.processInfo.environment["FAZ_NOGROUP"] != nil {
            // Тот же путь, которым идёт виджет без общей папки: данные только через 127.0.0.1.
            DispatchQueue.main.asyncAfter(deadline: .now() + 28) {
                Task {
                    let to = FileManager.default.temporaryDirectory.appendingPathComponent("pull")
                    try? FileManager.default.removeItem(at: to)
                    try? FileManager.default.createDirectory(at: to, withIntermediateDirectories: true)
                    await Store.pull(into: to)
                    let files = (try? FileManager.default.contentsOfDirectory(atPath: to.path)) ?? []
                    let s = (try? Data(contentsOf: to.appendingPathComponent("now.json"))).flatMap { try? JSONDecoder().decode(Snapshot.self, from: $0) }
                    NSLog("FAZCHECK pull song=%@ playing=%d tiles=%d covers=%d", s?.song?.title ?? "NONE", s?.playing == true ? 1 : 0, s?.recents.count ?? 0, files.filter { $0.hasPrefix("art-") }.count)
                }
            }
        }
        if mode == "mix" {
            // Прыжок к концу: за 15 секунд до конца должна вступить следующая песня.
            DispatchQueue.main.asyncAfter(deadline: .now() + 19) { Player.shared.seek(Player.shared.duration - 22) }
            for t in stride(from: 21.0, through: 54.0, by: 1.5) {
                DispatchQueue.main.asyncAfter(deadline: .now() + t) { let p = Player.shared; NSLog("FAZCHECK mix t=%.1f song=%@ pos=%.1f dur=%.1f vol=%@", t, p.song?.title ?? "-", p.position, p.duration, p.volumes) }
            }
        }
        for t in stride(from: 5.0, through: 35.0, by: 5.0) {
            DispatchQueue.main.asyncAfter(deadline: .now() + t) {
                let p = Player.shared
                NSLog("FAZCHECK t=%.0f song=%@ pos=%.1f dur=%.1f beats=%d group=%@", t, p.song?.title ?? "-", p.position, p.duration, p.beats, Store.group == nil ? "no" : "yes")
            }
        }
    }
}
#endif
