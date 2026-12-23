import UIKit
import WebKit

/// Экран программы: та же страница, что на компьютере и Android, плюс мост к системе.
final class WebScreen: UIViewController, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private static let home = URL(string: "https://com.spotifaz.player/")!
    private let network: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 20
        c.httpAdditionalHeaders = ["User-Agent": "spotiFAZ/1.0 (iPhone music player)"]
        return URLSession(configuration: c)
    }()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 0.126, alpha: 1) : UIColor(white: 0.953, alpha: 1) }
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "faz")
        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.allowsLinkPreview = false
        view.addSubview(web)
        Player.shared.emit = { [weak self] event in
            guard let data = try? JSONSerialization.data(withJSONObject: event), let text = String(data: data, encoding: .utf8) else { return }
            self?.run("window.__audio&&__audio(\(text))")
        }
        load()
    }

    func run(_ code: String) { web.evaluateJavaScript(code, completionHandler: nil) }

    private func load() {
        let player = Player.shared
        let boot: [String: Any] = ["library": read("library"), "keys": read("keys"), "cache": read("cache"), "queue": player.queue.map(\.raw), "index": player.index]
        guard let file = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web"), let html = try? String(contentsOf: file, encoding: .utf8),
              let data = try? JSONSerialization.data(withJSONObject: boot), let json = String(data: data, encoding: .utf8) else { return }
        web.configuration.userContentController.removeAllUserScripts()
        web.configuration.userContentController.addUserScript(WKUserScript(source: "window.__boot=\(json);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web.loadHTMLString(html, baseURL: WebScreen.home)
    }

    // MARK: Файлы

    private func path(_ name: String) -> URL? {
        guard ["library", "keys", "cache"].contains(name) else { return nil }
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return base.appendingPathComponent(name + ".json")
    }
    private func read(_ name: String) -> String { path(name).flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? "" }

    // MARK: Команды страницы

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let m = message.body as? [String: Any], let cmd = m["cmd"] as? String else { replyHandler(nil, "denied"); return }
        let player = Player.shared
        switch cmd {
        case "http": http(m, replyHandler); return
        case "download": download(m, replyHandler); return
        case "save":
            guard let url = path(m["name"] as? String ?? ""), let text = m["text"] as? String else { replyHandler(nil, "name"); return }
            do { try Data(text.utf8).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) } catch { replyHandler(nil, "save"); return }
        case "open":
            if let url = URL(string: m["url"] as? String ?? ""), url.scheme == "https" { UIApplication.shared.open(url) }
        case "queue":
            let list = (m["queue"] as? [[String: Any]] ?? []).map { s in
                Song(key: s["key"] as? String ?? "", title: s["title"] as? String ?? "", artist: s["artist"] as? String ?? "", art: s["art"] as? String, url: s["url"] as? String, duration: (s["duration"] as? NSNumber)?.doubleValue ?? 0, raw: s["raw"] as? String ?? "{}")
            }
            player.setQueue(list, index: (m["index"] as? NSNumber)?.intValue ?? 0, repeatOne: m["repeat"] as? Bool ?? false)
        case "play": player.play(at: (m["index"] as? NSNumber)?.intValue ?? 0)
        case "resume": player.resume()
        case "pause": player.pause()
        case "stop": player.stop()
        case "fade": player.fade = min(30, max(0, (m["v"] as? NSNumber)?.doubleValue ?? 15))
        case "seek": player.seek((m["t"] as? NSNumber)?.doubleValue ?? 0)
        case "sync": player.tell()
        default: replyHandler(nil, "unknown"); return
        }
        replyHandler(true, nil)
    }

    private func http(_ m: [String: Any], _ reply: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard let url = URL(string: m["url"] as? String ?? ""), url.scheme == "https" else { reply(["status": 0, "body": ""], nil); return }
        var r = URLRequest(url: url)
        r.httpMethod = m["method"] as? String ?? "GET"
        for (k, v) in m["headers"] as? [String: String] ?? [:] where k.lowercased() != "user-agent" { r.setValue(v, forHTTPHeaderField: k) }
        if let body = m["body"] as? String, !body.isEmpty { r.httpBody = Data(body.utf8) }
        network.dataTask(with: r) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0, body = (data ?? Data()).base64EncodedString()
            DispatchQueue.main.async { reply(["status": status, "body": body], nil) }
        }.resume()
    }

    private func download(_ m: [String: Any], _ reply: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard let url = URL(string: m["url"] as? String ?? ""), url.scheme == "https", let name = m["name"] as? String, !name.contains("/") else { reply(nil, "url"); return }
        var r = URLRequest(url: url)
        if let auth = m["auth"] as? String, !auth.isEmpty { r.setValue(auth, forHTTPHeaderField: "Authorization") }
        network.downloadTask(with: r) { temp, response, _ in
            var problem: String? = "Файл не скачался"
            if let temp, let code = (response as? HTTPURLResponse)?.statusCode, code < 300 {
                let target = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent(name)
                try? FileManager.default.removeItem(at: target)
                do { try FileManager.default.moveItem(at: temp, to: target); problem = nil } catch { problem = "Не удалось сохранить файл" }
            }
            DispatchQueue.main.async { if let problem { reply(nil, problem) } else { reply(true, nil) } }
        }.resume()
    }

    // MARK: Переходы

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        let main = action.targetFrame?.isMainFrame ?? true
        if !main || action.request.url == WebScreen.home || action.request.url?.scheme == "about" { decisionHandler(.allow); return }
        if let url = action.request.url, url.scheme == "https", action.navigationType == .linkActivated { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }
}
