import Foundation
import Network

/// Бесплатная подпись может не дать общую папку. Тогда виджет забирает песню и обложки прямо у программы,
/// по адресу 127.0.0.1: он существует только внутри телефона, снаружи его не видно.
final class LocalShare {
    static let shared = LocalShare()
    private let line = DispatchQueue(label: "faz.share")
    private var listener: NWListener?

    /// iOS закрывает соединения уснувшей программы, поэтому после пробуждения открываем заново.
    func wake() {
        line.async {
            if let old = self.listener {
                self.listener = nil
                old.stateUpdateHandler = nil
                old.cancel()
            }
            self.open(tries: 20)
        }
    }

    private func open(tries: Int) {
        guard listener == nil, tries > 0 else { return }
        let options = NWParameters.tcp
        options.allowLocalEndpointReuse = true
        options.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: Store.port)!)
        guard let fresh = try? NWListener(using: options) else { retry(tries); return }
        listener = fresh
        fresh.newConnectionHandler = { [weak self] c in
            guard let self else { return }
            c.start(queue: self.line)
            self.read(c, Data())
        }
        fresh.stateUpdateHandler = { [weak self, weak fresh] state in
            guard let self, let fresh, self.listener === fresh else { return }
            switch state {
            case .failed, .waiting:
                self.listener = nil
                fresh.cancel()
                self.retry(tries)
            default: break
            }
        }
        fresh.start(queue: line)
    }

    private func retry(_ tries: Int) { line.asyncAfter(deadline: .now() + 0.3) { self.open(tries: tries - 1) } }

    private func read(_ c: NWConnection, _ before: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 8192) { [weak self] data, _, done, error in
            guard let self else { c.cancel(); return }
            let all = before + (data ?? Data())
            if all.range(of: Data("\r\n\r\n".utf8)) != nil { self.answer(c, all) }
            else if done || error != nil || all.count > 16384 { c.cancel() }
            else { self.read(c, all) }
        }
    }

    private func answer(_ c: NWConnection, _ request: Data) {
        let words = String(decoding: request.prefix(300), as: UTF8.self).split(separator: " ")
        let name = words.count > 1 && words[0] == "GET" ? String(words[1].dropFirst()) : ""
        let body = Store.allowed(name) ? try? Data(contentsOf: Store.folder.appendingPathComponent(name)) : nil
        let head = "HTTP/1.1 \(body == nil ? "404 Not Found" : "200 OK")\r\nContent-Length: \(body?.count ?? 0)\r\nContent-Type: \(name.hasSuffix(".jpg") ? "image/jpeg" : "application/json")\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"
        c.send(content: Data(head.utf8) + (body ?? Data()), contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in c.cancel() })
    }
}
