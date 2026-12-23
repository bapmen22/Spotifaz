import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Виджет может запустить программу в фоне, поэтому плеер готов раньше окна.
        Remote.toggle = { Player.shared.toggle() }
        Remote.next = { Player.shared.next() }
        Remote.play = { Player.shared.playRecent($0) }
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = WebScreen()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        Player.shared.onScreen = true
        Player.shared.tell()
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        (window?.rootViewController as? WebScreen)?.run("window.__bg&&__bg()")
        Player.shared.onScreen = false
    }
}
